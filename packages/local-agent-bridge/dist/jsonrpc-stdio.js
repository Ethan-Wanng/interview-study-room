function clearPendingTimers(p) {
    if (p.timer)
        clearTimeout(p.timer);
    if (p.idleTimer)
        clearTimeout(p.idleTimer);
    p.timer = undefined;
    p.idleTimer = undefined;
}
export class RpcTimeoutError extends Error {
    kind;
    timeoutMs;
    constructor(kind, timeoutMs, message) {
        super(message);
        this.kind = kind;
        this.timeoutMs = timeoutMs;
        this.name = 'RpcTimeoutError';
    }
}
export class JsonRpcError extends Error {
    code;
    data;
    constructor(code, message, data) {
        super(message);
        this.code = code;
        this.data = data;
        this.name = 'JsonRpcError';
    }
}
const MAX_STDERR_LINES = 100;
const MAX_NOISE_LINES = 50;
export class JsonRpcStdioClient {
    child;
    nextId = 1;
    pending = new Map();
    notificationHandlers = new Set();
    serverRequestHandler = null;
    exitHandlers = new Set();
    stdoutBuf = '';
    stderrBuf = '';
    stderrLines = [];
    noiseLines = [];
    closed = false;
    constructor(child) {
        this.child = child;
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => {
            this.stdoutBuf += chunk.replace(/\r\n/g, '\n');
            let nl;
            while ((nl = this.stdoutBuf.indexOf('\n')) >= 0) {
                const line = this.stdoutBuf.slice(0, nl);
                this.stdoutBuf = this.stdoutBuf.slice(nl + 1);
                this.handleStdoutLine(line);
            }
        });
        child.stderr.on('data', (chunk) => {
            this.stderrBuf += chunk.replace(/\r\n/g, '\n');
            let nl;
            while ((nl = this.stderrBuf.indexOf('\n')) >= 0) {
                const line = this.stderrBuf.slice(0, nl).trim();
                this.stderrBuf = this.stderrBuf.slice(nl + 1);
                if (line)
                    this.pushStderr(line);
            }
        });
        child.on('exit', (code, signal) => {
            if (this.stderrBuf.trim()) {
                this.pushStderr(this.stderrBuf.trim());
                this.stderrBuf = '';
            }
            this.closed = true;
            const err = new Error(`子进程已退出 (code=${code ?? 'null'}, signal=${signal ?? 'null'})${this.stderrSummary() ? `: ${this.stderrSummary()}` : ''}`);
            for (const p of this.pending.values()) {
                clearPendingTimers(p);
                p.reject(err);
            }
            this.pending.clear();
            for (const h of this.exitHandlers) {
                try {
                    h(code, signal);
                }
                catch { }
            }
        });
        child.on('error', err => {
            this.closed = true;
            for (const p of this.pending.values()) {
                clearPendingTimers(p);
                p.reject(err);
            }
            this.pending.clear();
        });
    }
    pushStderr(line) {
        this.stderrLines.push(line);
        if (this.stderrLines.length > MAX_STDERR_LINES) {
            this.stderrLines.shift();
        }
    }
    pushNoise(line) {
        this.noiseLines.push(line);
        if (this.noiseLines.length > MAX_NOISE_LINES) {
            this.noiseLines.shift();
        }
    }
    getStderrLines() {
        return [...this.stderrLines];
    }
    stderrSummary() {
        return this.stderrLines.slice(-6).join(' | ').slice(0, 400);
    }
    getNoiseLines() {
        return [...this.noiseLines];
    }
    isClosed() {
        return this.closed || this.child.killed || this.child.exitCode !== null;
    }
    setServerRequestHandler(handler) {
        this.serverRequestHandler = handler;
    }
    onNotification(handler) {
        this.notificationHandlers.add(handler);
        return () => {
            this.notificationHandlers.delete(handler);
        };
    }
    onExit(handler) {
        this.exitHandlers.add(handler);
        return () => {
            this.exitHandlers.delete(handler);
        };
    }
    writeJson(obj) {
        if (this.isClosed()) {
            throw new Error('JSON-RPC 通道已关闭');
        }
        this.child.stdin.write(JSON.stringify(obj) + '\n');
    }
    notify(method, params) {
        if (this.isClosed())
            return;
        try {
            this.writeJson({
                jsonrpc: '2.0',
                method,
                ...(params !== undefined ? { params } : {}),
            });
        }
        catch { }
    }
    request(method, params, timeoutMs = 45_000) {
        if (this.isClosed()) {
            return Promise.reject(new Error(`无法发送 ${method}：子进程已退出`));
        }
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const timer = timeoutMs > 0
                ? setTimeout(() => {
                    if (this.pending.has(id)) {
                        this.pending.delete(id);
                        reject(new Error(`RPC ${method} 超时 (${Math.round(timeoutMs / 1000)}s)`));
                    }
                }, timeoutMs)
                : undefined;
            this.pending.set(id, {
                resolve: value => resolve(value),
                reject,
                timer,
            });
            try {
                this.writeJson({
                    jsonrpc: '2.0',
                    id,
                    method,
                    ...(params !== undefined ? { params } : {}),
                });
            }
            catch (err) {
                if (timer)
                    clearTimeout(timer);
                this.pending.delete(id);
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        });
    }
    /**
     * Long-running request with an idle timeout (reset via touch) plus a hard total cap.
     * Either limit <= 0 disables it.
     */
    requestTracked(method, params, opts) {
        if (this.isClosed()) {
            return { promise: Promise.reject(new Error(`无法发送 ${method}：子进程已退出`)), touch: () => { } };
        }
        const id = this.nextId++;
        const idleMs = opts.idleTimeoutMs > 0 ? opts.idleTimeoutMs : 0;
        const totalMs = opts.totalTimeoutMs > 0 ? opts.totalTimeoutMs : 0;
        let entry;
        const fail = (kind, ms) => {
            const p = this.pending.get(id);
            if (!p)
                return;
            this.pending.delete(id);
            clearPendingTimers(p);
            const sec = Math.round(ms / 1000);
            p.reject(new RpcTimeoutError(kind, ms, kind === 'idle' ? `RPC ${method} 连续 ${sec}s 无输出` : `RPC ${method} 超过总时长上限 (${sec}s)`));
        };
        const promise = new Promise((resolve, reject) => {
            const p = { resolve: value => resolve(value), reject };
            if (totalMs)
                p.timer = setTimeout(() => fail('total', totalMs), totalMs);
            if (idleMs)
                p.idleTimer = setTimeout(() => fail('idle', idleMs), idleMs);
            entry = p;
            this.pending.set(id, p);
            try {
                this.writeJson({
                    jsonrpc: '2.0',
                    id,
                    method,
                    ...(params !== undefined ? { params } : {}),
                });
            }
            catch (err) {
                clearPendingTimers(p);
                this.pending.delete(id);
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        });
        const touch = () => {
            if (!idleMs || !entry || this.pending.get(id) !== entry)
                return;
            if (entry.idleTimer)
                clearTimeout(entry.idleTimer);
            entry.idleTimer = setTimeout(() => fail('idle', idleMs), idleMs);
        };
        return { promise, touch };
    }
    handleStdoutLine(rawLine) {
        const trimmed = rawLine.trim();
        if (!trimmed)
            return;
        if (!trimmed.startsWith('{')) {
            this.pushNoise(trimmed.slice(0, 300));
            return;
        }
        let msg;
        try {
            msg = JSON.parse(trimmed);
        }
        catch {
            this.pushNoise(trimmed.slice(0, 300));
            return;
        }
        // Incoming response to our request
        if (typeof msg.method !== 'string' && msg.id !== undefined) {
            const numericId = typeof msg.id === 'number' ? msg.id : Number(msg.id);
            const pending = this.pending.get(numericId);
            if (!pending)
                return;
            this.pending.delete(numericId);
            clearPendingTimers(pending);
            if (msg.error && typeof msg.error === 'object') {
                const eo = msg.error;
                pending.reject(new JsonRpcError(typeof eo.code === 'number' ? eo.code : -32000, typeof eo.message === 'string' ? eo.message : 'JSON-RPC error', eo.data));
            }
            else {
                pending.resolve(msg.result);
            }
            return;
        }
        // Incoming server-initiated request (expects a response)
        if (typeof msg.method === 'string' && msg.id !== undefined) {
            const reqId = msg.id;
            const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
            const handler = this.serverRequestHandler;
            if (!handler) {
                try {
                    this.writeJson({ jsonrpc: '2.0', id: reqId, result: { outcome: { outcome: 'cancelled' }, approved: false, decision: 'decline' } });
                }
                catch { }
                return;
            }
            Promise.resolve(handler(msg.method, params, reqId))
                .then(result => {
                try {
                    this.writeJson({ jsonrpc: '2.0', id: reqId, result: result ?? {} });
                }
                catch { }
            })
                .catch(err => {
                try {
                    this.writeJson({
                        jsonrpc: '2.0',
                        id: reqId,
                        error: { code: -32000, message: err instanceof Error ? err.message : 'Rejected' },
                    });
                }
                catch { }
            });
            return;
        }
        // Incoming notification
        if (typeof msg.method === 'string') {
            const params = msg.params && typeof msg.params === 'object' ? msg.params : {};
            for (const h of this.notificationHandlers) {
                try {
                    h(msg.method, params);
                }
                catch { }
            }
        }
    }
}
