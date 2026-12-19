import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as nodeSea from 'node:sea';
import { readStoredBridgeProxyUrl, resolveBridgeConfigDir } from './config.js';
export const SANDBOX_DIR_NAME = 'interview-study-empty-sandbox';
const SAFE_CMD_ARG_RE = /^[A-Za-z0-9_.:@\/\\=-]+$/;
const NPM_CMD_JS_RE = /["']?(?:%~dp0|%dp0%)[\\/]([^"'\r\n]+\.(?:mjs|cjs|js))["']?/gi;
const NPM_CMD_EXEC_RE = /["']?(?:%_prog%|node(?:\.exe)?)["']?\s+["']?(?:%~dp0|%dp0%)[\\/]([^"'\r\n]+)["']?/gi;
const NODE_SHEBANG_RE = /^#!.*\bnode(?:\.exe)?\b/i;
function isNodeScriptFile(filePath) {
    try {
        const fd = fs.openSync(filePath, 'r');
        try {
            const buf = Buffer.alloc(160);
            const read = fs.readSync(fd, buf, 0, buf.length, 0);
            if (read <= 0)
                return false;
            const firstLine = buf.subarray(0, read).toString('utf8').split(/\r?\n/, 1)[0] || '';
            return NODE_SHEBANG_RE.test(firstLine);
        }
        finally {
            fs.closeSync(fd);
        }
    }
    catch {
        return false;
    }
}
export function isSeaRuntime() {
    try {
        return typeof nodeSea.isSea === 'function' && nodeSea.isSea();
    }
    catch {
        return false;
    }
}
export function getManagedToolsDir(configDir) {
    return path.join(resolveBridgeConfigDir(configDir), 'tools');
}
export function ensureEmptySandboxDir(baseTmpDir, scope) {
    const root = path.join(baseTmpDir || os.tmpdir(), SANDBOX_DIR_NAME);
    const cleanScope = scope ? scope.replace(/[^a-z0-9_-]/gi, '') : '';
    const dir = cleanScope ? path.join(root, cleanScope) : root;
    fs.mkdirSync(dir, { recursive: true });
    try {
        for (const entry of fs.readdirSync(dir)) {
            if (!cleanScope && (entry === 'codex' || entry === 'antigravity' || entry === 'workbuddy')) {
                continue;
            }
            fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
        }
    }
    catch { }
    return dir;
}
const PROXY_CACHE_TTL_MS = 5_000;
const BASE_NO_PROXY = '127.0.0.1,localhost,::1,*.local';
let proxyCache = new Map();
export function invalidateProxyCache() {
    proxyCache.clear();
}
function normalizeProxyUrl(raw, preferSocks5h = false) {
    const trimmed = raw.trim();
    if (!trimmed)
        return null;
    if (/^https?:\/\//i.test(trimmed))
        return trimmed.replace(/\/+$/, '');
    if (/^socks5h?:\/\//i.test(trimmed)) {
        const clean = trimmed.replace(/\/+$/, '');
        return preferSocks5h ? clean.replace(/^socks5:\/\//i, 'socks5h://') : clean;
    }
    if (/^socks:\/\//i.test(trimmed)) {
        const clean = trimmed.replace(/\/+$/, '');
        return clean.replace(/^socks:\/\//i, preferSocks5h ? 'socks5h://' : 'socks5://');
    }
    if (/^[a-z0-9._-]+:\d{1,5}$/i.test(trimmed)) {
        return `${preferSocks5h ? 'socks5h' : 'http'}://${trimmed}`;
    }
    return null;
}
function mergeNoProxy(extra) {
    const parts = new Set(BASE_NO_PROXY.split(','));
    for (const raw of [process.env.NO_PROXY, process.env.no_proxy, extra]) {
        if (!raw)
            continue;
        for (const seg of raw.split(/[,;\s]+/)) {
            const s = seg.trim();
            if (!s || s === '<local>')
                continue;
            parts.add(s);
        }
    }
    return [...parts].join(',');
}
function buildProxyEnvRecord(opts) {
    const env = {};
    const httpUrl = opts.httpProxy || opts.httpsProxy || opts.allProxy;
    const httpsUrl = opts.httpsProxy || opts.httpProxy || opts.allProxy;
    const allUrl = opts.allProxy || opts.httpsProxy || opts.httpProxy;
    if (httpUrl) {
        env.HTTP_PROXY = httpUrl;
        env.http_proxy = httpUrl;
    }
    if (httpsUrl) {
        env.HTTPS_PROXY = httpsUrl;
        env.https_proxy = httpsUrl;
        // Go/gRPC clients (including Google Antigravity CLI) check grpc_proxy / HTTPS_PROXY
        env.GRPC_PROXY = httpsUrl;
        env.grpc_proxy = httpsUrl;
    }
    if (allUrl) {
        env.ALL_PROXY = allUrl;
        env.all_proxy = allUrl;
    }
    if (Object.keys(env).length > 0) {
        env.NO_PROXY = opts.noProxy;
        env.no_proxy = opts.noProxy;
    }
    return env;
}
function readOsSystemProxy() {
    if (process.platform === 'win32') {
        try {
            const regOut = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 1200, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
            const enableMatch = regOut.match(/ProxyEnable\s+REG_DWORD\s+(0x[0-9a-f]+|\d+)/i);
            const enabled = enableMatch ? parseInt(enableMatch[1], enableMatch[1].startsWith('0x') ? 16 : 10) !== 0 : false;
            const serverMatch = regOut.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
            const overrideMatch = regOut.match(/ProxyOverride\s+REG_SZ\s+([^\r\n]+)/i);
            const rawServer = serverMatch?.[1]?.trim() ?? '';
            const override = overrideMatch?.[1]?.trim();
            if (enabled && rawServer) {
                let httpProxy;
                let httpsProxy;
                let allProxy;
                if (rawServer.includes('=')) {
                    for (const part of rawServer.split(';')) {
                        const eqIdx = part.indexOf('=');
                        if (eqIdx <= 0)
                            continue;
                        const proto = part.slice(0, eqIdx).trim().toLowerCase();
                        const val = part.slice(eqIdx + 1).trim();
                        if (!val)
                            continue;
                        if (proto === 'http') {
                            httpProxy = normalizeProxyUrl(val, false) ?? httpProxy;
                        }
                        else if (proto === 'https') {
                            httpsProxy = normalizeProxyUrl(val, false) ?? httpsProxy;
                        }
                        else if (proto === 'socks') {
                            allProxy = normalizeProxyUrl(val, true) ?? allProxy;
                        }
                    }
                    if (!httpsProxy && httpProxy)
                        httpsProxy = httpProxy;
                    if (!httpProxy && httpsProxy)
                        httpProxy = httpsProxy;
                }
                else {
                    const url = normalizeProxyUrl(rawServer, false);
                    if (url) {
                        httpProxy = url;
                        httpsProxy = url;
                    }
                }
                return { httpProxy, httpsProxy, allProxy, override };
            }
            // Fallback: local file:// PAC script extraction (e.g. Clash/v2rayN PAC mode)
            const pacMatch = regOut.match(/AutoConfigURL\s+REG_SZ\s+([^\r\n]+)/i);
            const pacUrl = pacMatch?.[1]?.trim() ?? '';
            if (pacUrl.startsWith('file://')) {
                try {
                    const pacPath = decodeURIComponent(new URL(pacUrl).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
                    if (fs.existsSync(pacPath)) {
                        const text = fs.readFileSync(pacPath, 'utf8').slice(0, 64 * 1024);
                        const mProxy = text.match(/\bPROXY\s+([a-z0-9._-]+:\d{1,5})/i);
                        const mSocks = text.match(/\bSOCKS5?\s+([a-z0-9._-]+:\d{1,5})/i);
                        if (mProxy?.[1]) {
                            const u = normalizeProxyUrl(mProxy[1], false);
                            if (u)
                                return { httpProxy: u, httpsProxy: u, override };
                        }
                        if (mSocks?.[1]) {
                            const u = normalizeProxyUrl(mSocks[1], true);
                            if (u)
                                return { allProxy: u, override };
                        }
                    }
                }
                catch { }
            }
        }
        catch { }
        return {};
    }
    if (process.platform === 'darwin') {
        try {
            const out = execFileSync('scutil', ['--proxy'], {
                encoding: 'utf8',
                timeout: 1200,
                stdio: ['ignore', 'pipe', 'ignore'],
            });
            const getVal = (key) => {
                const m = out.match(new RegExp(`^\\s*${key}\\s*:\\s*([^\\r\\n]+)$`, 'm'));
                return m?.[1]?.trim() ?? '';
            };
            let httpProxy;
            let httpsProxy;
            let allProxy;
            if (getVal('HTTPEnable') === '1' && getVal('HTTPProxy') && getVal('HTTPPort')) {
                httpProxy = `http://${getVal('HTTPProxy')}:${getVal('HTTPPort')}`;
            }
            if (getVal('HTTPSEnable') === '1' && getVal('HTTPSProxy') && getVal('HTTPSPort')) {
                httpsProxy = `http://${getVal('HTTPSProxy')}:${getVal('HTTPSPort')}`;
            }
            if (getVal('SOCKSEnable') === '1' && getVal('SOCKSProxy') && getVal('SOCKSPort')) {
                allProxy = `socks5h://${getVal('SOCKSProxy')}:${getVal('SOCKSPort')}`;
            }
            return { httpProxy, httpsProxy, allProxy };
        }
        catch { }
        return {};
    }
    return {};
}
/**
 * Resolve effective proxy in priority order:
 * 1) User-configured bridge proxy (config.json proxyUrl)
 * 2) Process environment variables (HTTPS_PROXY / HTTP_PROXY / ALL_PROXY)
 * 3) OS system proxy (Windows Internet Settings / macOS scutil)
 */
export function resolveEffectiveProxy(configDir) {
    const cacheKey = configDir || '__default__';
    const hit = proxyCache.get(cacheKey);
    if (hit && Date.now() - hit.at < PROXY_CACHE_TTL_MS) {
        return hit.info;
    }
    const configuredProxy = readStoredBridgeProxyUrl(configDir);
    let info;
    if (configuredProxy) {
        const isSocks = /^socks/i.test(configuredProxy);
        const normalized = normalizeProxyUrl(configuredProxy, isSocks) || configuredProxy;
        const noProxy = mergeNoProxy();
        const httpProxy = isSocks ? undefined : normalized;
        const httpsProxy = isSocks ? undefined : normalized;
        const allProxy = isSocks ? normalized : undefined;
        const env = buildProxyEnvRecord({ httpProxy, httpsProxy, allProxy, noProxy });
        info = {
            source: 'manual',
            configuredProxy,
            httpProxy,
            httpsProxy,
            allProxy,
            noProxy,
            displayUrl: normalized,
            fingerprint: `manual|${normalized}`,
            env,
        };
    }
    else {
        const envHttp = normalizeProxyUrl(process.env.HTTP_PROXY || process.env.http_proxy || '', false) || undefined;
        const envHttps = normalizeProxyUrl(process.env.HTTPS_PROXY || process.env.https_proxy || '', false) || undefined;
        const envAll = normalizeProxyUrl(process.env.ALL_PROXY || process.env.all_proxy || '', true) || undefined;
        if (envHttp || envHttps || envAll) {
            const noProxy = mergeNoProxy();
            const env = buildProxyEnvRecord({ httpProxy: envHttp, httpsProxy: envHttps, allProxy: envAll, noProxy });
            const displayUrl = envHttps || envHttp || envAll;
            info = {
                source: 'env',
                httpProxy: envHttp,
                httpsProxy: envHttps,
                allProxy: envAll,
                noProxy,
                displayUrl,
                fingerprint: `env|${envHttp || ''}|${envHttps || ''}|${envAll || ''}`,
                env,
            };
        }
        else {
            const sys = readOsSystemProxy();
            if (sys.httpProxy || sys.httpsProxy || sys.allProxy) {
                const noProxy = mergeNoProxy(sys.override);
                const env = buildProxyEnvRecord({
                    httpProxy: sys.httpProxy,
                    httpsProxy: sys.httpsProxy,
                    allProxy: sys.allProxy,
                    noProxy,
                });
                const displayUrl = sys.httpsProxy || sys.httpProxy || sys.allProxy;
                info = {
                    source: 'system',
                    httpProxy: sys.httpProxy,
                    httpsProxy: sys.httpsProxy,
                    allProxy: sys.allProxy,
                    noProxy,
                    displayUrl,
                    fingerprint: `system|${sys.httpProxy || ''}|${sys.httpsProxy || ''}|${sys.allProxy || ''}`,
                    env,
                };
            }
            else {
                info = {
                    source: 'direct',
                    noProxy: mergeNoProxy(),
                    fingerprint: 'direct',
                    env: {},
                };
            }
        }
    }
    proxyCache.set(cacheKey, { at: Date.now(), info });
    return info;
}
/**
 * Backward-compatible helper returning proxy env vars to merge into child processes.
 */
export function resolveSystemProxyEnv(configDir) {
    return resolveEffectiveProxy(configDir).env;
}
export function buildChildProcessEnv(configDir, extraEnv) {
    const effective = resolveEffectiveProxy(configDir);
    const base = { ...process.env };
    // If user configured a manual proxy, override any stale inherited proxy env vars
    if (effective.source === 'manual') {
        for (const k of ['HTTP_PROXY', 'http_proxy', 'HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy', 'GRPC_PROXY', 'grpc_proxy']) {
            delete base[k];
        }
    }
    return {
        ...base,
        ...effective.env,
        ...(extraEnv || {}),
    };
}
function resolveCmdShimTarget(cmdPath) {
    try {
        const dir = path.dirname(cmdPath);
        const base = path.basename(cmdPath).toLowerCase();
        // npm.cmd/npx.cmd declare helper scripts (e.g. npm-prefix.js) before npm-cli.js/npx-cli.js.
        if (base === 'npm.cmd' || base === 'npm.bat') {
            const npmCli = path.resolve(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js');
            if (fs.existsSync(npmCli) && fs.statSync(npmCli).isFile())
                return npmCli;
        }
        else if (base === 'npx.cmd' || base === 'npx.bat') {
            const npxCli = path.resolve(dir, 'node_modules', 'npm', 'bin', 'npx-cli.js');
            if (fs.existsSync(npxCli) && fs.statSync(npxCli).isFile())
                return npxCli;
        }
        const content = fs.readFileSync(cmdPath, 'utf8');
        // Prefer the actual invocation line (supports extensionless Node scripts like bin/codebuddy).
        const execMatches = [...content.matchAll(NPM_CMD_EXEC_RE)];
        for (let i = execMatches.length - 1; i >= 0; i--) {
            const rel = execMatches[i]?.[1]?.trim();
            if (!rel)
                continue;
            const full = path.resolve(dir, rel);
            if (!fs.existsSync(full) || !fs.statSync(full).isFile())
                continue;
            if (/\.(?:mjs|cjs|js)$/i.test(full) || isNodeScriptFile(full)) {
                return full;
            }
        }
        // Fallback: match .js/.mjs/.cjs references from bottom up and skip helper scripts like npm-prefix.js.
        const matches = [...content.matchAll(NPM_CMD_JS_RE)];
        for (let i = matches.length - 1; i >= 0; i--) {
            const rel = matches[i]?.[1]?.trim();
            if (!rel || /(?:^|[\\/])npm-prefix\.js$/i.test(rel))
                continue;
            const full = path.resolve(dir, rel);
            if (fs.existsSync(full) && fs.statSync(full).isFile()) {
                return full;
            }
        }
    }
    catch { }
    return null;
}
function getManagedAndVendorCandidates(binName, configDir) {
    const lower = binName.trim().toLowerCase();
    const toolsDir = getManagedToolsDir(configDir);
    const out = [];
    const pushIfFile = (p) => {
        if (!p)
            return;
        try {
            if (fs.existsSync(p) && fs.statSync(p).isFile())
                out.push(p);
        }
        catch { }
    };
    if (lower === 'agy') {
        if (process.platform === 'win32') {
            pushIfFile(path.join(toolsDir, 'agy', 'agy.exe'));
            const localApp = process.env.LOCALAPPDATA?.trim();
            if (localApp)
                pushIfFile(path.join(localApp, 'agy', 'bin', 'agy.exe'));
        }
        else {
            pushIfFile(path.join(toolsDir, 'agy', 'agy'));
            pushIfFile(path.join(os.homedir(), '.local', 'bin', 'agy'));
            pushIfFile('/opt/homebrew/bin/agy');
            pushIfFile('/usr/local/bin/agy');
        }
    }
    else if (lower === 'codex') {
        if (process.platform === 'win32') {
            pushIfFile(path.join(toolsDir, 'codex', 'codex.exe'));
            const appData = process.env.APPDATA?.trim();
            const localApp = process.env.LOCALAPPDATA?.trim();
            const nvmSym = process.env.NVM_SYMLINK?.trim();
            if (appData) {
                pushIfFile(path.join(appData, 'npm', 'codex.cmd'));
                pushIfFile(path.join(appData, 'npm', 'node_modules', '@openai', 'codex', 'bin', 'codex.js'));
            }
            if (localApp) {
                pushIfFile(path.join(localApp, 'Programs', 'codex', 'codex.exe'));
                pushIfFile(path.join(localApp, 'Microsoft', 'WinGet', 'Links', 'codex.exe'));
                pushIfFile(path.join(localApp, 'Volta', 'bin', 'codex.exe'));
            }
            if (nvmSym)
                pushIfFile(path.join(nvmSym, 'codex.cmd'));
            pushIfFile(path.join(os.homedir(), '.cargo', 'bin', 'codex.exe'));
        }
        else {
            pushIfFile(path.join(toolsDir, 'codex', 'codex'));
            pushIfFile(path.join(os.homedir(), '.npm-global', 'bin', 'codex'));
            pushIfFile(path.join(os.homedir(), '.local', 'bin', 'codex'));
            pushIfFile(path.join(os.homedir(), '.cargo', 'bin', 'codex'));
            pushIfFile(path.join(os.homedir(), '.volta', 'bin', 'codex'));
            pushIfFile('/opt/homebrew/bin/codex');
            pushIfFile('/usr/local/bin/codex');
        }
    }
    else if (lower === 'codebuddy') {
        if (process.platform === 'win32') {
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '@tencent-ai', 'codebuddy-code', 'bin', 'codebuddy'));
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy.cmd'));
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy.exe'));
            pushIfFile(path.join(toolsDir, 'codebuddy', 'codebuddy.cmd'));
            const appData = process.env.APPDATA?.trim();
            if (appData) {
                pushIfFile(path.join(appData, 'npm', 'node_modules', '@tencent-ai', 'codebuddy-code', 'bin', 'codebuddy'));
                pushIfFile(path.join(appData, 'npm', 'codebuddy.cmd'));
            }
        }
        else {
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy'));
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '@tencent-ai', 'codebuddy-code', 'bin', 'codebuddy'));
            pushIfFile(path.join(os.homedir(), '.npm-global', 'bin', 'codebuddy'));
            pushIfFile('/opt/homebrew/bin/codebuddy');
            pushIfFile('/usr/local/bin/codebuddy');
        }
    }
    else if (lower === 'node') {
        if (process.platform === 'win32') {
            pushIfFile(path.join(toolsDir, 'node', 'node.exe'));
        }
        else {
            pushIfFile(path.join(toolsDir, 'node', 'bin', 'node'));
        }
    }
    return out;
}
function findSystemExecutables(trimmed) {
    try {
        if (process.platform === 'win32') {
            const out = execFileSync('where.exe', [trimmed], {
                encoding: 'utf8',
                timeout: 4000,
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'ignore'],
            });
            return out
                .split(/\r?\n/)
                .map(s => s.trim())
                .filter(p => p && fs.existsSync(p));
        }
        const out = execFileSync('which', ['-a', trimmed], {
            encoding: 'utf8',
            timeout: 4000,
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        return out
            .split(/\r?\n/)
            .map(s => s.trim())
            .filter(p => p && fs.existsSync(p));
    }
    catch {
        return [];
    }
}
export function resolveNodeExecutable(configDir) {
    if (!isSeaRuntime()) {
        return process.execPath;
    }
    const managed = getManagedAndVendorCandidates('node', configDir);
    if (managed.length)
        return managed[0];
    const sys = findSystemExecutables('node');
    if (sys.length)
        return sys[0];
    return null;
}
function findExecutableCandidates(binNameOrPath, configDir) {
    const trimmed = binNameOrPath.trim();
    if (!trimmed)
        return [];
    if (trimmed.includes('/') || trimmed.includes('\\')) {
        const abs = path.resolve(trimmed);
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            return [abs];
        }
        if (process.platform === 'win32' && !path.extname(abs)) {
            for (const ext of ['.exe', '.cmd', '.bat', '.mjs', '.js']) {
                if (fs.existsSync(abs + ext) && fs.statSync(abs + ext).isFile()) {
                    return [abs + ext];
                }
            }
        }
        return [];
    }
    const managed = getManagedAndVendorCandidates(trimmed, configDir);
    const sys = findSystemExecutables(trimmed);
    return [...new Set([...managed, ...sys])];
}
export function resolveSafeCommand(binNameOrPath, args, configDir) {
    const candidates = findExecutableCandidates(binNameOrPath, configDir);
    if (!candidates.length)
        return null;
    // Prefer .exe on Windows, then script entrypoints (.js/.mjs/.cjs or node-shebang), then .cmd shims
    let picked = candidates[0];
    if (process.platform === 'win32') {
        const exe = candidates.find(c => /\.exe$/i.test(c));
        const script = candidates.find(c => /\.(?:mjs|cjs|js)$/i.test(c) || (!path.extname(c) && isNodeScriptFile(c)));
        const cmd = candidates.find(c => /\.(?:cmd|bat)$/i.test(c));
        picked = exe || script || cmd || candidates[0];
    }
    const lower = picked.toLowerCase();
    if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs') || (!path.extname(picked) && isNodeScriptFile(picked))) {
        const nodeExe = resolveNodeExecutable(configDir);
        if (!nodeExe)
            return null;
        return {
            command: nodeExe,
            args: [picked, ...args],
            displayPath: picked,
            viaCmd: false,
        };
    }
    if (process.platform === 'win32' && (lower.endsWith('.cmd') || lower.endsWith('.bat'))) {
        const jsTarget = resolveCmdShimTarget(picked);
        const nodeExe = jsTarget ? resolveNodeExecutable(configDir) : null;
        if (jsTarget && nodeExe) {
            return {
                command: nodeExe,
                args: [jsTarget, ...args],
                displayPath: picked,
                viaCmd: false,
            };
        }
        if (!args.every(a => SAFE_CMD_ARG_RE.test(a))) {
            return null;
        }
        return {
            command: process.env.ComSpec || 'cmd.exe',
            args: ['/d', '/s', '/c', picked, ...args],
            displayPath: picked,
            viaCmd: true,
        };
    }
    return {
        command: picked,
        args: [...args],
        displayPath: picked,
        viaCmd: false,
    };
}
export function spawnSafeProcess(resolved, sandboxCwd, extraEnv, configDir) {
    return spawn(resolved.command, resolved.args, {
        cwd: sandboxCwd,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: buildChildProcessEnv(configDir, extraEnv),
    });
}
export async function probeCommandVersion(binNameOrPath, sandboxCwd, timeoutMs = 5000, configDir) {
    const resolved = resolveSafeCommand(binNameOrPath, ['--version'], configDir);
    if (!resolved)
        return null;
    const childEnv = buildChildProcessEnv(configDir);
    const cmdDir = path.dirname(resolved.command);
    if (cmdDir) {
        const pathKey = Object.keys(childEnv).find(k => k.toLowerCase() === 'path') || 'PATH';
        const curPath = childEnv[pathKey] || '';
        if (!curPath.toLowerCase().includes(cmdDir.toLowerCase())) {
            childEnv[pathKey] = curPath ? `${cmdDir}${path.delimiter}${curPath}` : cmdDir;
        }
    }
    return new Promise(resolve => {
        execFile(resolved.command, resolved.args, {
            cwd: sandboxCwd,
            timeout: timeoutMs,
            windowsHide: true,
            encoding: 'utf8',
            env: childEnv,
        }, (err, stdout, stderr) => {
            if (err && !stdout && !stderr) {
                resolve({ binaryPath: resolved.displayPath });
                return;
            }
            const firstLine = (stdout || stderr || '')
                .split(/\r?\n/)
                .map(s => s.trim())
                .find(Boolean);
            resolve({
                binaryPath: resolved.displayPath,
                version: firstLine ? firstLine.slice(0, 80) : undefined,
            });
        });
    });
}
export function killChildProcess(child) {
    if (!child)
        return;
    try {
        child.stdin?.end();
    }
    catch { }
    if (process.platform === 'win32' && child.pid && child.exitCode === null) {
        try {
            // Kill the full process tree BEFORE killing the parent handle,
            // otherwise Windows cannot walk children of an already-terminated shim/wrapper PID.
            spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
                stdio: 'ignore',
                windowsHide: true,
                timeout: 3000,
            });
        }
        catch { }
    }
    if (!child.killed && child.exitCode === null) {
        try {
            child.kill('SIGTERM');
        }
        catch { }
    }
}
