import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as nodeSea from 'node:sea';
import { resolveBridgeConfigDir } from './config.js';
export const SANDBOX_DIR_NAME = 'interview-study-empty-sandbox';
const SAFE_CMD_ARG_RE = /^[A-Za-z0-9_.:@\/\\=-]+$/;
const NPM_CMD_JS_RE = /["']?(?:%~dp0|%dp0%)[\\/]([^"'\r\n]+\.(?:mjs|cjs|js))["']?/gi;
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
const PROXY_CACHE_TTL_MS = 60_000;
let proxyEnvCache = null;
function normalizeProxyUrl(raw) {
    const trimmed = raw.trim();
    if (!trimmed)
        return null;
    if (/^https?:\/\//i.test(trimmed))
        return trimmed;
    if (/^socks5?:\/\//i.test(trimmed))
        return trimmed;
    if (/^[a-z0-9.-]+:\d{1,5}$/i.test(trimmed))
        return `http://${trimmed}`;
    return null;
}
/**
 * Read Windows user-level Internet Settings proxy so background/daemon launches inherit active Clash/V2Ray/system proxies.
 */
export function resolveSystemProxyEnv() {
    if (process.env.HTTPS_PROXY ||
        process.env.https_proxy ||
        process.env.HTTP_PROXY ||
        process.env.http_proxy ||
        process.env.ALL_PROXY ||
        process.env.all_proxy) {
        return {};
    }
    if (proxyEnvCache && Date.now() - proxyEnvCache.at < PROXY_CACHE_TTL_MS) {
        return proxyEnvCache.env;
    }
    const env = {};
    if (process.platform === 'win32') {
        try {
            const regOut = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 1200, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
            const enableMatch = regOut.match(/ProxyEnable\s+REG_DWORD\s+(0x[0-9a-f]+|\d+)/i);
            const enabled = enableMatch ? parseInt(enableMatch[1], enableMatch[1].startsWith('0x') ? 16 : 10) !== 0 : false;
            const serverMatch = regOut.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
            const rawServer = serverMatch?.[1]?.trim() ?? '';
            if (enabled && rawServer) {
                if (rawServer.includes('=')) {
                    for (const part of rawServer.split(';')) {
                        const [proto, val] = part.split('=').map(s => s.trim());
                        if (!proto || !val)
                            continue;
                        const url = normalizeProxyUrl(val);
                        if (!url)
                            continue;
                        if (proto.toLowerCase() === 'http')
                            env.HTTP_PROXY = url;
                        else if (proto.toLowerCase() === 'https')
                            env.HTTPS_PROXY = url;
                        else if (proto.toLowerCase() === 'socks' && !env.ALL_PROXY)
                            env.ALL_PROXY = url.replace(/^http:\/\//i, 'socks5://');
                    }
                    if (!env.HTTPS_PROXY && env.HTTP_PROXY)
                        env.HTTPS_PROXY = env.HTTP_PROXY;
                    if (!env.HTTP_PROXY && env.HTTPS_PROXY)
                        env.HTTP_PROXY = env.HTTPS_PROXY;
                }
                else {
                    const url = normalizeProxyUrl(rawServer);
                    if (url) {
                        env.HTTP_PROXY = url;
                        env.HTTPS_PROXY = url;
                    }
                }
                if (Object.keys(env).length > 0 && !process.env.NO_PROXY && !process.env.no_proxy) {
                    env.NO_PROXY = '127.0.0.1,localhost';
                }
            }
        }
        catch { }
    }
    proxyEnvCache = { at: Date.now(), env };
    return env;
}
function resolveCmdShimTarget(cmdPath) {
    try {
        const content = fs.readFileSync(cmdPath, 'utf8');
        const dir = path.dirname(cmdPath);
        const matches = [...content.matchAll(NPM_CMD_JS_RE)];
        for (const m of matches) {
            const rel = m[1];
            if (!rel)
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
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy.cmd'));
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy.exe'));
            const appData = process.env.APPDATA?.trim();
            if (appData)
                pushIfFile(path.join(appData, 'npm', 'codebuddy.cmd'));
        }
        else {
            pushIfFile(path.join(toolsDir, 'codebuddy', 'node_modules', '.bin', 'codebuddy'));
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
    // Prefer .exe on Windows, then script entrypoints (.js/.mjs/.cjs), then .cmd shims
    let picked = candidates[0];
    if (process.platform === 'win32') {
        const exe = candidates.find(c => /\.exe$/i.test(c));
        const script = candidates.find(c => /\.(?:mjs|cjs|js)$/i.test(c));
        const cmd = candidates.find(c => /\.(?:cmd|bat)$/i.test(c));
        picked = exe || script || cmd || candidates[0];
    }
    const lower = picked.toLowerCase();
    if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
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
export function spawnSafeProcess(resolved, sandboxCwd, extraEnv) {
    const sysProxy = resolveSystemProxyEnv();
    const hasSysProxy = Object.keys(sysProxy).length > 0;
    return spawn(resolved.command, resolved.args, {
        cwd: sandboxCwd,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: hasSysProxy || extraEnv ? { ...sysProxy, ...process.env, ...(extraEnv || {}) } : process.env,
    });
}
export async function probeCommandVersion(binNameOrPath, sandboxCwd, timeoutMs = 5000) {
    const resolved = resolveSafeCommand(binNameOrPath, ['--version']);
    if (!resolved)
        return null;
    return new Promise(resolve => {
        execFile(resolved.command, resolved.args, {
            cwd: sandboxCwd,
            timeout: timeoutMs,
            windowsHide: true,
            encoding: 'utf8',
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
    if (!child || child.killed)
        return;
    try {
        child.stdin.end();
    }
    catch { }
    try {
        child.kill('SIGTERM');
    }
    catch { }
    if (process.platform === 'win32' && child.pid) {
        try {
            spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
                stdio: 'ignore',
                windowsHide: true,
                timeout: 3000,
            });
        }
        catch { }
    }
}
