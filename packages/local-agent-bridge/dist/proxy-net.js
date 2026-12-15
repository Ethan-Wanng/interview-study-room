import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';
import tls from 'node:tls';
export const WS_CONNECTING = 0;
export const WS_OPEN = 1;
export const WS_CLOSING = 2;
export const WS_CLOSED = 3;
export function isLoopbackHostname(hostname) {
    const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h.endsWith('.localhost');
}
function shouldBypassProxy(hostname, noProxyRaw) {
    if (isLoopbackHostname(hostname))
        return true;
    if (!noProxyRaw?.trim())
        return false;
    const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    for (const part of noProxyRaw.split(/[,;\s]+/)) {
        const rule = part.trim().toLowerCase();
        if (!rule)
            continue;
        if (rule === '*')
            return true;
        const clean = rule.replace(/^\*\./, '.').replace(/:\d+$/, '');
        if (clean.startsWith('.')) {
            if (host.endsWith(clean) || host === clean.slice(1))
                return true;
        }
        else if (host === clean || host.endsWith('.' + clean)) {
            return true;
        }
    }
    return false;
}
export function selectProxyForTargetUrl(targetUrl, proxyEnv) {
    let u;
    try {
        u = new URL(targetUrl);
    }
    catch {
        return null;
    }
    if (shouldBypassProxy(u.hostname, proxyEnv.noProxy))
        return null;
    const proto = u.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'wss:') {
        return proxyEnv.httpsProxy || proxyEnv.allProxy || proxyEnv.httpProxy || null;
    }
    if (proto === 'http:' || proto === 'ws:') {
        return proxyEnv.httpProxy || proxyEnv.allProxy || proxyEnv.httpsProxy || null;
    }
    return proxyEnv.allProxy || proxyEnv.httpsProxy || proxyEnv.httpProxy || null;
}
function readSocketUntil(socket, predicate, timeoutMs, label) {
    return new Promise((resolve, reject) => {
        let acc = Buffer.alloc(0);
        let settled = false;
        const done = (err, res) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            socket.off('data', onData);
            socket.off('error', onErr);
            socket.off('close', onClose);
            if (err)
                reject(err);
            else
                resolve(res);
        };
        const onData = (chunk) => {
            acc = Buffer.concat([acc, chunk]);
            if (acc.length > 64 * 1024) {
                done(new Error(`${label} 响应头过大`));
                return;
            }
            const cut = predicate(acc);
            if (cut >= 0) {
                done(null, { head: acc.subarray(0, cut), rest: acc.subarray(cut) });
            }
        };
        const onErr = (err) => done(err);
        const onClose = () => done(new Error(`${label} 连接提前关闭`));
        const timer = setTimeout(() => done(new Error(`${label} 握手超时`)), timeoutMs);
        socket.on('data', onData);
        socket.once('error', onErr);
        socket.once('close', onClose);
    });
}
function readExactBytes(socket, initial, needed, timeoutMs, label) {
    if (initial.length >= needed) {
        return Promise.resolve({ bytes: initial.subarray(0, needed), rest: initial.subarray(needed) });
    }
    return new Promise((resolve, reject) => {
        let acc = initial;
        let settled = false;
        const done = (err, res) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            socket.off('data', onData);
            socket.off('error', onErr);
            socket.off('close', onClose);
            if (err)
                reject(err);
            else
                resolve(res);
        };
        const onData = (chunk) => {
            acc = Buffer.concat([acc, chunk]);
            if (acc.length >= needed) {
                done(null, { bytes: acc.subarray(0, needed), rest: acc.subarray(needed) });
            }
        };
        const onErr = (err) => done(err);
        const onClose = () => done(new Error(`${label} 连接提前关闭`));
        const timer = setTimeout(() => done(new Error(`${label} 超时`)), timeoutMs);
        socket.on('data', onData);
        socket.once('error', onErr);
        socket.once('close', onClose);
    });
}
async function openSocks5Tunnel(proxy, targetHost, targetPort, timeoutMs) {
    const proxyHost = proxy.hostname.replace(/^\[|\]$/g, '');
    const proxyPort = Number(proxy.port) || 1080;
    const socket = await new Promise((resolve, reject) => {
        const s = net.connect({ host: proxyHost, port: proxyPort });
        const timer = setTimeout(() => {
            s.destroy();
            reject(new Error(`连接 SOCKS5 代理 ${proxyHost}:${proxyPort} 超时`));
        }, timeoutMs);
        s.once('connect', () => {
            clearTimeout(timer);
            resolve(s);
        });
        s.once('error', err => {
            clearTimeout(timer);
            reject(err);
        });
    });
    try {
        const hasAuth = Boolean(proxy.username || proxy.password);
        const methods = hasAuth ? Buffer.from([0x05, 0x02, 0x00, 0x02]) : Buffer.from([0x05, 0x01, 0x00]);
        socket.write(methods);
        let rest = Buffer.alloc(0);
        const greet = await readExactBytes(socket, rest, 2, timeoutMs, 'SOCKS5 握手');
        rest = greet.rest;
        if (greet.bytes[0] !== 0x05)
            throw new Error('SOCKS5 代理协议版本不匹配');
        const method = greet.bytes[1];
        if (method === 0xff)
            throw new Error('SOCKS5 代理拒绝认证方式');
        if (method === 0x02) {
            const userBuf = Buffer.from(decodeURIComponent(proxy.username || ''), 'utf8');
            const passBuf = Buffer.from(decodeURIComponent(proxy.password || ''), 'utf8');
            socket.write(Buffer.concat([Buffer.from([0x01, userBuf.length]), userBuf, Buffer.from([passBuf.length]), passBuf]));
            const authRes = await readExactBytes(socket, rest, 2, timeoutMs, 'SOCKS5 鉴权');
            rest = authRes.rest;
            if (authRes.bytes[1] !== 0x00)
                throw new Error('SOCKS5 代理账号或密码错误');
        }
        // Use ATYP=0x03 (domain name) so DNS resolution happens remotely on the proxy server (prevents local DNS poisoning)
        const hostBuf = Buffer.from(targetHost, 'utf8');
        const portBuf = Buffer.alloc(2);
        portBuf.writeUInt16BE(targetPort, 0);
        socket.write(Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]), hostBuf, portBuf]));
        const repHead = await readExactBytes(socket, rest, 4, timeoutMs, 'SOCKS5 CONNECT');
        rest = repHead.rest;
        if (repHead.bytes[0] !== 0x05 || repHead.bytes[1] !== 0x00) {
            throw new Error(`SOCKS5 代理转发失败 (code=${repHead.bytes[1]})`);
        }
        const atyp = repHead.bytes[3];
        let addrBytes = 4;
        if (atyp === 0x01) {
            addrBytes = 4;
        }
        else if (atyp === 0x04) {
            addrBytes = 16;
        }
        else if (atyp === 0x03) {
            const lenByte = await readExactBytes(socket, rest, 1, timeoutMs, 'SOCKS5 响应地址');
            rest = lenByte.rest;
            addrBytes = lenByte.bytes[0];
        }
        const tail = await readExactBytes(socket, rest, addrBytes + 2, timeoutMs, 'SOCKS5 响应尾');
        if (tail.rest.length > 0) {
            socket.unshift(tail.rest);
        }
        return socket;
    }
    catch (err) {
        socket.destroy();
        throw err;
    }
}
async function openHttpConnectTunnel(proxy, targetHost, targetPort, timeoutMs) {
    const proxyHost = proxy.hostname.replace(/^\[|\]$/g, '');
    const isHttpsProxy = proxy.protocol.toLowerCase() === 'https:';
    const proxyPort = Number(proxy.port) || (isHttpsProxy ? 443 : 8080);
    const socket = await new Promise((resolve, reject) => {
        const s = isHttpsProxy
            ? tls.connect({ host: proxyHost, port: proxyPort, servername: proxyHost })
            : net.connect({ host: proxyHost, port: proxyPort });
        const timer = setTimeout(() => {
            s.destroy();
            reject(new Error(`连接 HTTP 代理 ${proxyHost}:${proxyPort} 超时`));
        }, timeoutMs);
        const onReady = () => {
            clearTimeout(timer);
            resolve(s);
        };
        s.once(isHttpsProxy ? 'secureConnect' : 'connect', onReady);
        s.once('error', err => {
            clearTimeout(timer);
            reject(err);
        });
    });
    try {
        const authority = targetHost.includes(':') ? `[${targetHost}]:${targetPort}` : `${targetHost}:${targetPort}`;
        const lines = [
            `CONNECT ${authority} HTTP/1.1`,
            `Host: ${authority}`,
            'Proxy-Connection: Keep-Alive',
        ];
        if (proxy.username || proxy.password) {
            const creds = Buffer.from(`${decodeURIComponent(proxy.username || '')}:${decodeURIComponent(proxy.password || '')}`, 'utf8').toString('base64');
            lines.push(`Proxy-Authorization: Basic ${creds}`);
        }
        lines.push('', '');
        socket.write(lines.join('\r\n'));
        const { head, rest } = await readSocketUntil(socket, buf => {
            const idx = buf.indexOf('\r\n\r\n');
            return idx >= 0 ? idx + 4 : -1;
        }, timeoutMs, 'HTTP 代理 CONNECT');
        const statusLine = head.toString('latin1').split('\r\n')[0] || '';
        const m = statusLine.match(/^HTTP\/\d\.\d\s+(\d{3})/i);
        const code = m ? Number(m[1]) : 0;
        if (code < 200 || code >= 300) {
            throw new Error(`HTTP 代理拒绝 CONNECT (${statusLine.trim() || 'unknown'})`);
        }
        if (rest.length > 0) {
            socket.unshift(rest);
        }
        return socket;
    }
    catch (err) {
        socket.destroy();
        throw err;
    }
}
export async function openProxyTunnel(proxyUrl, targetHost, targetPort, timeoutMs = 15_000) {
    const proxy = new URL(proxyUrl);
    const proto = proxy.protocol.toLowerCase();
    if (proto === 'socks5:' || proto === 'socks5h:' || proto === 'socks:') {
        return openSocks5Tunnel(proxy, targetHost, targetPort, timeoutMs);
    }
    if (proto === 'http:' || proto === 'https:') {
        return openHttpConnectTunnel(proxy, targetHost, targetPort, timeoutMs);
    }
    throw new Error(`不支持的代理协议：${proto}`);
}
/**
 * Proxy-aware HTTP/HTTPS fetch supporting HTTP CONNECT and SOCKS5H proxies in Node.js (including SEA).
 */
export async function proxyFetch(rawUrl, init = {}, opts) {
    const timeoutMs = opts?.timeoutMs ?? 20_000;
    const maxRedirects = opts?.maxRedirects ?? 5;
    const proxyEnv = opts?.proxyEnv ?? {};
    let currentUrl = rawUrl;
    for (let hop = 0; hop <= maxRedirects; hop++) {
        const proxyUrl = selectProxyForTargetUrl(currentUrl, proxyEnv);
        if (!proxyUrl) {
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), timeoutMs);
            const onOuterAbort = () => ctl.abort();
            if (init.signal) {
                if (init.signal.aborted) {
                    clearTimeout(timer);
                    throw new Error('aborted');
                }
                init.signal.addEventListener('abort', onOuterAbort, { once: true });
            }
            try {
                return await fetch(currentUrl, { ...init, signal: ctl.signal });
            }
            finally {
                clearTimeout(timer);
                init.signal?.removeEventListener('abort', onOuterAbort);
            }
        }
        const target = new URL(currentUrl);
        const isHttps = target.protocol === 'https:';
        const targetPort = Number(target.port) || (isHttps ? 443 : 80);
        const proxyParsed = new URL(proxyUrl);
        const proxyProto = proxyParsed.protocol.toLowerCase();
        const isHttpProxyForPlainHttp = !isHttps && (proxyProto === 'http:' || proxyProto === 'https:');
        const res = await new Promise((resolve, reject) => {
            let settled = false;
            let req = null;
            let tunnelSock = null;
            const finish = (err, msg) => {
                if (settled)
                    return;
                settled = true;
                clearTimeout(timer);
                init.signal?.removeEventListener('abort', onAbort);
                if (err) {
                    try {
                        req?.destroy();
                    }
                    catch { }
                    try {
                        tunnelSock?.destroy();
                    }
                    catch { }
                    reject(err);
                }
                else {
                    resolve(msg);
                }
            };
            const onAbort = () => finish(new Error('aborted'));
            if (init.signal?.aborted) {
                finish(new Error('aborted'));
                return;
            }
            init.signal?.addEventListener('abort', onAbort, { once: true });
            const timer = setTimeout(() => finish(new Error('请求超时')), timeoutMs);
            const reqHeaders = {};
            if (init.headers) {
                new Headers(init.headers).forEach((val, key) => {
                    reqHeaders[key] = val;
                });
            }
            const sendRequest = (agentOrConn) => {
                const method = (init.method || 'GET').toUpperCase();
                if (isHttpProxyForPlainHttp) {
                    const proxyPort = Number(proxyParsed.port) || (proxyProto === 'https:' ? 443 : 8080);
                    if (proxyParsed.username || proxyParsed.password) {
                        const creds = Buffer.from(`${decodeURIComponent(proxyParsed.username || '')}:${decodeURIComponent(proxyParsed.password || '')}`, 'utf8').toString('base64');
                        reqHeaders['proxy-authorization'] = `Basic ${creds}`;
                    }
                    const mod = proxyProto === 'https:' ? https : http;
                    req = mod.request({
                        host: proxyParsed.hostname.replace(/^\[|\]$/g, ''),
                        port: proxyPort,
                        method,
                        path: currentUrl,
                        headers: { host: target.host, ...reqHeaders },
                    }, incoming => finish(null, incoming));
                }
                else if (isHttps) {
                    const tlsSock = tls.connect({
                        socket: agentOrConn.socket,
                        servername: target.hostname.replace(/^\[|\]$/g, ''),
                    });
                    tunnelSock = tlsSock;
                    req = https.request({
                        host: target.hostname.replace(/^\[|\]$/g, ''),
                        port: targetPort,
                        method,
                        path: target.pathname + target.search,
                        headers: { host: target.host, ...reqHeaders },
                        createConnection: () => tlsSock,
                    }, incoming => finish(null, incoming));
                }
                else {
                    req = http.request({
                        host: target.hostname.replace(/^\[|\]$/g, ''),
                        port: targetPort,
                        method,
                        path: target.pathname + target.search,
                        headers: { host: target.host, ...reqHeaders },
                        createConnection: () => agentOrConn.socket,
                    }, incoming => finish(null, incoming));
                }
                req.once('error', err => finish(err));
                if (typeof init.body === 'string' || init.body instanceof Uint8Array) {
                    req.write(init.body);
                }
                req.end();
            };
            if (isHttpProxyForPlainHttp) {
                sendRequest();
            }
            else {
                openProxyTunnel(proxyUrl, target.hostname.replace(/^\[|\]$/g, ''), targetPort, timeoutMs)
                    .then(sock => {
                    if (settled) {
                        sock.destroy();
                        return;
                    }
                    tunnelSock = sock;
                    sendRequest({ socket: sock });
                })
                    .catch(err => finish(err instanceof Error ? err : new Error(String(err))));
            }
        });
        const status = res.statusCode ?? 502;
        const loc = res.headers.location;
        if (init.redirect !== 'manual' &&
            loc &&
            (status === 301 || status === 302 || status === 303 || status === 307 || status === 308) &&
            hop < maxRedirects) {
            res.resume();
            currentUrl = new URL(loc, currentUrl).toString();
            continue;
        }
        const outHeaders = new Headers();
        for (const [k, v] of Object.entries(res.headers)) {
            if (v === undefined)
                continue;
            if (Array.isArray(v)) {
                for (const item of v)
                    outHeaders.append(k, item);
            }
            else {
                outHeaders.set(k, v);
            }
        }
        const webBody = status === 204 || status === 304
            ? null
            : Readable.toWeb(res);
        return new Response(webBody, {
            status,
            statusText: res.statusMessage || '',
            headers: outHeaders,
        });
    }
    throw new Error('代理下载重定向次数过多');
}
function encodeClientFrame(opcode, payload) {
    const mask = crypto.randomBytes(4);
    const len = payload.length;
    let header;
    if (len < 126) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = 0x80 | len;
    }
    else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
    }
    else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | (opcode & 0x0f);
        header[1] = 0x80 | 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) {
        masked[i] = payload[i] ^ mask[i & 3];
    }
    return Buffer.concat([header, mask, masked]);
}
class TunnelWebSocket {
    readyState = WS_CONNECTING;
    socket = null;
    buf = Buffer.alloc(0);
    fragOpcode = 0;
    fragChunks = [];
    closedEmitted = false;
    listeners = {
        open: new Set(),
        message: new Set(),
        close: new Set(),
        error: new Set(),
    };
    constructor(urlStr, proxyUrl, timeoutMs = 15_000) {
        void this.connectViaProxy(urlStr, proxyUrl, timeoutMs);
    }
    addEventListener(type, listener) {
        this.listeners[type].add(listener);
    }
    emitClose(code, reason) {
        if (this.closedEmitted)
            return;
        this.closedEmitted = true;
        this.readyState = WS_CLOSED;
        this.socket = null;
        for (const fn of this.listeners.close) {
            try {
                fn({ code, reason });
            }
            catch { }
        }
    }
    emitError(err) {
        for (const fn of this.listeners.error) {
            try {
                fn(err);
            }
            catch { }
        }
    }
    async connectViaProxy(urlStr, proxyUrl, timeoutMs) {
        let target;
        try {
            target = new URL(urlStr);
        }
        catch (err) {
            this.emitError(err);
            this.emitClose(1006, 'invalid_url');
            return;
        }
        const isTls = target.protocol === 'wss:';
        const host = target.hostname.replace(/^\[|\]$/g, '');
        const port = Number(target.port) || (isTls ? 443 : 80);
        let rawSock = null;
        try {
            rawSock = await openProxyTunnel(proxyUrl, host, port, timeoutMs);
            if (this.readyState >= WS_CLOSING) {
                rawSock.destroy();
                this.emitClose(1000, 'aborted');
                return;
            }
            const sock = isTls
                ? await new Promise((resolve, reject) => {
                    const ts = tls.connect({ socket: rawSock, servername: host });
                    const timer = setTimeout(() => {
                        ts.destroy();
                        reject(new Error('TLS 握手超时'));
                    }, timeoutMs);
                    ts.once('secureConnect', () => {
                        clearTimeout(timer);
                        resolve(ts);
                    });
                    ts.once('error', err => {
                        clearTimeout(timer);
                        reject(err);
                    });
                })
                : rawSock;
            this.socket = sock;
            if (this.readyState >= WS_CLOSING) {
                sock.destroy();
                this.emitClose(1000, 'aborted');
                return;
            }
            const key = crypto.randomBytes(16).toString('base64');
            const expectedAccept = crypto
                .createHash('sha1')
                .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
                .digest('base64');
            const reqLines = [
                `GET ${target.pathname + target.search} HTTP/1.1`,
                `Host: ${target.host}`,
                'Upgrade: websocket',
                'Connection: Upgrade',
                `Sec-WebSocket-Key: ${key}`,
                'Sec-WebSocket-Version: 13',
                '',
                '',
            ];
            sock.write(reqLines.join('\r\n'));
            const { head, rest } = await readSocketUntil(sock, buf => {
                const idx = buf.indexOf('\r\n\r\n');
                return idx >= 0 ? idx + 4 : -1;
            }, timeoutMs, 'WebSocket 升级');
            const headerText = head.toString('latin1');
            const lines = headerText.split('\r\n');
            const statusMatch = (lines[0] || '').match(/^HTTP\/\d\.\d\s+(\d{3})/i);
            const statusCode = statusMatch ? Number(statusMatch[1]) : 0;
            if (statusCode === 401 || statusCode === 403) {
                sock.destroy();
                this.emitClose(4401, `http_${statusCode}`);
                return;
            }
            if (statusCode !== 101) {
                throw new Error(`WebSocket 升级失败 (${lines[0] || 'unknown'})`);
            }
            const acceptLine = lines.find(l => l.toLowerCase().startsWith('sec-websocket-accept:'));
            const actualAccept = acceptLine ? acceptLine.slice(acceptLine.indexOf(':') + 1).trim() : '';
            if (actualAccept !== expectedAccept) {
                throw new Error('WebSocket Sec-WebSocket-Accept 校验失败');
            }
            sock.setKeepAlive(true, 15_000);
            sock.on('data', (chunk) => this.handleData(chunk));
            sock.on('error', err => this.emitError(err));
            sock.on('close', () => this.emitClose(1006, 'closed'));
            this.readyState = WS_OPEN;
            for (const fn of this.listeners.open) {
                try {
                    fn();
                }
                catch { }
            }
            if (rest.length > 0) {
                this.handleData(rest);
            }
        }
        catch (err) {
            try {
                rawSock?.destroy();
            }
            catch { }
            try {
                this.socket?.destroy();
            }
            catch { }
            this.emitError(err);
            this.emitClose(1006, err instanceof Error ? err.message : 'connect_error');
        }
    }
    handleData(chunk) {
        this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
        while (this.buf.length >= 2) {
            const b0 = this.buf[0];
            const b1 = this.buf[1];
            const fin = (b0 & 0x80) !== 0;
            const opcode = b0 & 0x0f;
            const masked = (b1 & 0x80) !== 0;
            let len = b1 & 0x7f;
            let off = 2;
            if (len === 126) {
                if (this.buf.length < 4)
                    return;
                len = this.buf.readUInt16BE(2);
                off = 4;
            }
            else if (len === 127) {
                if (this.buf.length < 10)
                    return;
                const big = this.buf.readBigUInt64BE(2);
                if (big > BigInt(16 * 1024 * 1024)) {
                    this.close(1009, 'frame_too_large');
                    return;
                }
                len = Number(big);
                off = 10;
            }
            const maskBytes = masked ? 4 : 0;
            if (this.buf.length < off + maskBytes + len)
                return;
            let payload = this.buf.subarray(off + maskBytes, off + maskBytes + len);
            if (masked) {
                const mask = this.buf.subarray(off, off + 4);
                const copy = Buffer.from(payload);
                for (let i = 0; i < copy.length; i++)
                    copy[i] ^= mask[i & 3];
                payload = copy;
            }
            this.buf = this.buf.subarray(off + maskBytes + len);
            if (opcode === 0x8) {
                const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
                const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
                try {
                    this.socket?.end();
                }
                catch { }
                this.emitClose(code, reason);
                return;
            }
            if (opcode === 0x9) {
                // Server ping -> reply pong
                if (this.readyState === WS_OPEN && this.socket) {
                    try {
                        this.socket.write(encodeClientFrame(0x0a, payload));
                    }
                    catch { }
                }
                continue;
            }
            if (opcode === 0x0a) {
                continue;
            }
            if (opcode === 0x1 || opcode === 0x2) {
                if (fin) {
                    if (opcode === 0x1)
                        this.dispatchText(payload.toString('utf8'));
                }
                else {
                    this.fragOpcode = opcode;
                    this.fragChunks = [Buffer.from(payload)];
                }
            }
            else if (opcode === 0x0 && this.fragOpcode) {
                this.fragChunks.push(Buffer.from(payload));
                if (fin) {
                    const full = Buffer.concat(this.fragChunks);
                    const op = this.fragOpcode;
                    this.fragOpcode = 0;
                    this.fragChunks = [];
                    if (op === 0x1)
                        this.dispatchText(full.toString('utf8'));
                }
            }
        }
    }
    dispatchText(text) {
        for (const fn of this.listeners.message) {
            try {
                fn({ data: text });
            }
            catch { }
        }
    }
    send(data) {
        if (this.readyState !== WS_OPEN || !this.socket)
            return;
        this.socket.write(encodeClientFrame(0x1, Buffer.from(data, 'utf8')));
    }
    close(code = 1000, reason = '') {
        if (this.readyState >= WS_CLOSING)
            return;
        this.readyState = WS_CLOSING;
        const sock = this.socket;
        if (sock) {
            try {
                const reasonBuf = Buffer.from(reason, 'utf8').subarray(0, 120);
                const body = Buffer.alloc(2 + reasonBuf.length);
                body.writeUInt16BE(code, 0);
                reasonBuf.copy(body, 2);
                sock.write(encodeClientFrame(0x8, body));
            }
            catch { }
            try {
                sock.end();
            }
            catch { }
            setTimeout(() => {
                try {
                    sock.destroy();
                }
                catch { }
            }, 800).unref();
        }
        this.emitClose(code, reason);
    }
}
export function createProxiedWebSocket(wsUrl, proxyEnv) {
    const proxyUrl = proxyEnv ? selectProxyForTargetUrl(wsUrl, proxyEnv) : null;
    if (!proxyUrl) {
        return new WebSocket(wsUrl);
    }
    return new TunnelWebSocket(wsUrl, proxyUrl, 15_000);
}
