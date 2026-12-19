import { execFile, spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRIDGE_VERSION } from './config.js';
import { openUrlInDefaultBrowser } from './daemon.js';
import { BridgeError, type LocalProviderId } from './drivers/types.js';
import { JsonRpcStdioClient } from './jsonrpc-stdio.js';
import { proxyFetch } from './proxy-net.js';
import {
  buildChildProcessEnv,
  ensureEmptySandboxDir,
  getManagedToolsDir,
  killChildProcess,
  probeCommandVersion,
  resolveEffectiveProxy,
  resolveNodeExecutable,
  resolveSafeCommand,
} from './sandbox.js';

export type InstallProgressEvent = {
  stage: string;
  pct: number;
};

const inFlightInstalls = new Map<LocalProviderId, Promise<{ binaryPath: string; version?: string }>>();
const DEFAULT_SITE_ORIGIN = 'https://exhan.dpdns.org';
const PORTABLE_NODE_VER = 'v22.14.0';

function getAgyPlatformKey(): string {
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  if (process.platform === 'win32') return `windows_${arch}`;
  if (process.platform === 'darwin') return `darwin_${arch}`;
  if (process.platform === 'linux') return `linux_${arch}`;
  throw new BridgeError('bad_request', `不支持的操作系统：${process.platform}`);
}

function getCodexOsKey(): { osKey: string; assetName: string; isArchive: boolean } {
  const arm = process.arch === 'arm64';
  if (process.platform === 'win32') {
    return arm
      ? { osKey: 'win-arm64', assetName: 'codex-aarch64-pc-windows-msvc.exe', isArchive: false }
      : { osKey: 'win-x64', assetName: 'codex-x86_64-pc-windows-msvc.exe', isArchive: false };
  }
  if (process.platform === 'darwin') {
    return arm
      ? { osKey: 'darwin-arm64', assetName: 'codex-aarch64-apple-darwin.tar.gz', isArchive: true }
      : { osKey: 'darwin-x64', assetName: 'codex-x86_64-apple-darwin.tar.gz', isArchive: true };
  }
  if (process.platform === 'linux') {
    return arm
      ? { osKey: 'linux-arm64', assetName: 'codex-aarch64-unknown-linux-musl.tar.gz', isArchive: true }
      : { osKey: 'linux-x64', assetName: 'codex-x86_64-unknown-linux-musl.tar.gz', isArchive: true };
  }
  throw new BridgeError('bad_request', `不支持的操作系统：${process.platform}`);
}

function getPortableNodeUrl(): { url: string; folderName: string } {
  const arm = process.arch === 'arm64';
  if (process.platform === 'win32') {
    const suffix = arm ? 'win-arm64' : 'win-x64';
    return {
      url: `https://npmmirror.com/mirrors/node/${PORTABLE_NODE_VER}/node-${PORTABLE_NODE_VER}-${suffix}.zip`,
      folderName: `node-${PORTABLE_NODE_VER}-${suffix}`,
    };
  }
  if (process.platform === 'darwin') {
    const suffix = arm ? 'darwin-arm64' : 'darwin-x64';
    return {
      url: `https://npmmirror.com/mirrors/node/${PORTABLE_NODE_VER}/node-${PORTABLE_NODE_VER}-${suffix}.tar.gz`,
      folderName: `node-${PORTABLE_NODE_VER}-${suffix}`,
    };
  }
  const suffix = arm ? 'linux-arm64' : 'linux-x64';
  return {
    url: `https://npmmirror.com/mirrors/node/${PORTABLE_NODE_VER}/node-${PORTABLE_NODE_VER}-${suffix}.tar.gz`,
    folderName: `node-${PORTABLE_NODE_VER}-${suffix}`,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
  configDir?: string,
): Promise<Response> {
  const proxyInfo = resolveEffectiveProxy(configDir);
  return proxyFetch(url, init, {
    proxyEnv: proxyInfo,
    timeoutMs,
  });
}

async function downloadToFile(
  url: string,
  destPath: string,
  stage: string,
  pctStart: number,
  pctSpan: number,
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { signal?: AbortSignal; expectedSha512?: string; configDir?: string },
): Promise<{ headers: Headers }> {
  const res = await fetchWithTimeout(url, { redirect: 'follow', signal: opts?.signal }, 30_000, opts?.configDir);
  if (!res.ok || !res.body) {
    throw new Error(`下载失败 (${res.status})`);
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tmpPath = `${destPath}.tmp-${process.pid}`;
  const out = fs.createWriteStream(tmpPath);
  const hasher = opts?.expectedSha512 ? crypto.createHash('sha512') : null;
  const total = Number(res.headers.get('content-length') || '0');
  let received = 0;
  let lastPct = -1;

  try {
    const reader = res.body.getReader();
    for (;;) {
      if (opts?.signal?.aborted) throw new Error('安装已取消');
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (hasher) hasher.update(value);
      await new Promise<void>((resolve, reject) => {
        if (out.write(value)) {
          resolve();
        } else {
          out.once('drain', resolve);
          out.once('error', reject);
        }
      });
      const ratio = total > 0 ? Math.min(1, received / total) : Math.min(0.9, received / (60 * 1024 * 1024));
      const pct = Math.min(99, Math.round(pctStart + ratio * pctSpan));
      if (pct !== lastPct) {
        lastPct = pct;
        onProgress({ stage, pct });
      }
    }
    await new Promise<void>((resolve, reject) => {
      out.end(() => resolve());
      out.once('error', reject);
    });

    const headerSha = opts?.expectedSha512 || res.headers.get('x-asset-sha512') || '';
    if (hasher && headerSha) {
      const actual = hasher.digest('hex').toLowerCase();
      if (actual !== headerSha.trim().toLowerCase()) {
        throw new Error('安装包 SHA-512 校验失败');
      }
    } else if (headerSha) {
      const actual = await new Promise<string>((resolve, reject) => {
        const h = crypto.createHash('sha512');
        const rs = fs.createReadStream(tmpPath);
        rs.on('data', chunk => h.update(chunk));
        rs.on('end', () => resolve(h.digest('hex').toLowerCase()));
        rs.on('error', reject);
      });
      if (actual !== headerSha.trim().toLowerCase()) {
        throw new Error('安装包 SHA-512 校验失败');
      }
    }

    fs.renameSync(tmpPath, destPath);
    if (process.platform !== 'win32') {
      fs.chmodSync(destPath, 0o755);
    }
    return { headers: res.headers };
  } catch (err) {
    try {
      out.destroy();
    } catch {}
    try {
      if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
    } catch {}
    throw err;
  }
}

function runExec(
  cmd: string,
  args: string[],
  cwd: string,
  timeoutMs = 120_000,
  env?: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { cwd, timeout: timeoutMs, windowsHide: true, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...(env ? { env } : {}) },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error((stderr || stdout || err.message).trim().slice(0, 400)));
          return;
        }
        resolve({ stdout, stderr });
      },
    );
  });
}

function findFileRecursive(dir: string, predicate: (name: string) => boolean): string | null {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && predicate(entry.name)) return full;
    if (entry.isDirectory()) {
      const found = findFileRecursive(full, predicate);
      if (found) return found;
    }
  }
  return null;
}

async function installAntigravity(
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { configDir?: string; signal?: AbortSignal; siteOrigin?: string },
): Promise<{ binaryPath: string; version?: string }> {
  const plat = getAgyPlatformKey();
  const toolsDir = getManagedToolsDir(opts?.configDir);
  const dest = path.join(toolsDir, 'agy', process.platform === 'win32' ? 'agy.exe' : 'agy');
  const siteOrigin = (opts?.siteOrigin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');

  onProgress({ stage: 'downloading', pct: 3 });

  let downloaded = false;
  try {
    const mfRes = await fetchWithTimeout(
      `https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/${plat}.json`,
      { signal: opts?.signal },
      10_000,
      opts?.configDir,
    );
    if (mfRes.ok) {
      const mf = (await mfRes.json()) as { url?: string; sha512?: string };
      if (typeof mf.url === 'string' && mf.url.startsWith('https://')) {
        await downloadToFile(mf.url, dest, 'downloading', 5, 88, onProgress, {
          signal: opts?.signal,
          expectedSha512: mf.sha512,
          configDir: opts?.configDir,
        });
        downloaded = true;
      }
    }
  } catch {
    if (opts?.signal?.aborted) throw new Error('安装已取消');
  }

  if (!downloaded) {
    const proxyUrl = `${siteOrigin}/api/bridge-download?tool=agy&os=${encodeURIComponent(plat)}`;
    await downloadToFile(proxyUrl, dest, 'downloading', 5, 88, onProgress, {
      signal: opts?.signal,
      configDir: opts?.configDir,
    });
  }

  onProgress({ stage: 'verifying', pct: 96 });
  const ver = await probeCommandVersion('agy', ensureEmptySandboxDir(), 6000, opts?.configDir);
  if (!ver) {
    throw new BridgeError('upstream_error', 'Antigravity 安装校验失败');
  }
  onProgress({ stage: 'done', pct: 100 });
  return ver;
}

async function installCodex(
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { configDir?: string; signal?: AbortSignal; siteOrigin?: string },
): Promise<{ binaryPath: string; version?: string }> {
  const { osKey, assetName, isArchive } = getCodexOsKey();
  const toolsDir = getManagedToolsDir(opts?.configDir);
  const codexDir = path.join(toolsDir, 'codex');
  const dest = path.join(codexDir, process.platform === 'win32' ? 'codex.exe' : 'codex');
  const siteOrigin = (opts?.siteOrigin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');

  onProgress({ stage: 'downloading', pct: 3 });

  const downloadTarget = isArchive ? path.join(codexDir, assetName) : dest;
  let downloaded = false;

  try {
    const relRes = await fetchWithTimeout(
      'https://api.github.com/repos/openai/codex/releases/latest',
      {
        headers: { 'User-Agent': 'interview-study-bridge', Accept: 'application/vnd.github+json' },
        signal: opts?.signal,
      },
      10_000,
      opts?.configDir,
    );
    if (relRes.ok) {
      const rel = (await relRes.json()) as {
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const asset = rel.assets?.find(a => a.name === assetName);
      if (asset?.browser_download_url?.startsWith('https://')) {
        await downloadToFile(asset.browser_download_url, downloadTarget, 'downloading', 5, isArchive ? 80 : 88, onProgress, {
          signal: opts?.signal,
          configDir: opts?.configDir,
        });
        downloaded = true;
      }
    }
  } catch {
    if (opts?.signal?.aborted) throw new Error('安装已取消');
  }

  if (!downloaded) {
    const proxyUrl = `${siteOrigin}/api/bridge-download?tool=codex&os=${encodeURIComponent(osKey)}`;
    await downloadToFile(proxyUrl, downloadTarget, 'downloading', 5, isArchive ? 80 : 88, onProgress, {
      signal: opts?.signal,
      configDir: opts?.configDir,
    });
  }

  if (isArchive) {
    onProgress({ stage: 'extracting', pct: 88 });
    const unpackDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-unpack-'));
    try {
      await runExec('tar', ['-xzf', downloadTarget, '-C', unpackDir], os.tmpdir(), 60_000);
      const binFile = findFileRecursive(unpackDir, name => name === 'codex' || name.startsWith('codex-'));
      if (!binFile) {
        throw new Error('压缩包内未找到 codex 可执行文件');
      }
      fs.mkdirSync(codexDir, { recursive: true });
      fs.copyFileSync(binFile, dest);
      fs.chmodSync(dest, 0o755);
    } finally {
      fs.rmSync(unpackDir, { recursive: true, force: true });
      fs.rmSync(downloadTarget, { force: true });
    }
  }

  onProgress({ stage: 'verifying', pct: 96 });
  const ver = await probeCommandVersion('codex', ensureEmptySandboxDir(), 6000, opts?.configDir);
  if (!ver) {
    throw new BridgeError('upstream_error', 'Codex 安装校验失败');
  }
  onProgress({ stage: 'done', pct: 100 });
  return ver;
}

async function ensureNpmRuntime(
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { configDir?: string; signal?: AbortSignal },
): Promise<{ cmd: string; preArgs: string[] }> {
  // 1. Prefer system npm if available (via node + npm-cli.js or cmd.exe on Windows)
  const sysNpm = resolveSafeCommand('npm', [], opts?.configDir);
  if (sysNpm) {
    if (sysNpm.viaCmd) {
      return { cmd: sysNpm.command, preArgs: sysNpm.args };
    }
    return { cmd: sysNpm.command, preArgs: sysNpm.args };
  }

  // 2. Check existing portable node runtime under tools/node
  const toolsDir = getManagedToolsDir(opts?.configDir);
  const portableDir = path.join(toolsDir, 'node');
  const portableNode = resolveNodeExecutable(opts?.configDir);
  const portableNpmCli = process.platform === 'win32'
    ? path.join(portableDir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
    : path.join(portableDir, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (portableNode && fs.existsSync(portableNpmCli)) {
    return { cmd: portableNode, preArgs: [portableNpmCli] };
  }

  // 3. Download portable Node 22 from npmmirror (no PowerShell, uses native tar)
  const { url, folderName } = getPortableNodeUrl();
  const archiveName = path.basename(new URL(url).pathname);
  const archivePath = path.join(toolsDir, archiveName);
  const unpackDir = fs.mkdtempSync(path.join(os.tmpdir(), 'node-unpack-'));

  try {
    await downloadToFile(url, archivePath, 'downloading', 5, 45, onProgress, {
      signal: opts?.signal,
      configDir: opts?.configDir,
    });
    onProgress({ stage: 'extracting', pct: 52 });
    const tarBin = process.platform === 'win32'
      ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar';
    await runExec(tarBin, ['-xf', archivePath, '-C', unpackDir], os.tmpdir(), 90_000);
    const extractedRoot = path.join(unpackDir, folderName);
    if (!fs.existsSync(extractedRoot)) {
      throw new Error('便携 Node 解压失败');
    }
    if (fs.existsSync(portableDir)) {
      fs.rmSync(portableDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.dirname(portableDir), { recursive: true });
    fs.cpSync(extractedRoot, portableDir, { recursive: true });
  } finally {
    fs.rmSync(unpackDir, { recursive: true, force: true });
    if (fs.existsSync(archivePath)) fs.rmSync(archivePath, { force: true });
  }

  const nextNode = resolveNodeExecutable(opts?.configDir);
  if (!nextNode || !fs.existsSync(portableNpmCli)) {
    throw new Error('便携 Node / npm 初始化失败');
  }
  return { cmd: nextNode, preArgs: [portableNpmCli] };
}

async function installWorkBuddy(
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { configDir?: string; signal?: AbortSignal },
): Promise<{ binaryPath: string; version?: string }> {
  const toolsDir = getManagedToolsDir(opts?.configDir);
  const prefixDir = path.join(toolsDir, 'codebuddy');
  fs.mkdirSync(prefixDir, { recursive: true });

  onProgress({ stage: 'downloading', pct: 3 });
  const npmRunner = await ensureNpmRuntime(onProgress, opts);
  onProgress({ stage: 'installing', pct: 60 });

  const installEnv = buildChildProcessEnv(opts?.configDir);
  const nodeDir = path.dirname(npmRunner.cmd);
  if (nodeDir) {
    const existingKeys = Object.keys(installEnv).filter(k => k.toLowerCase() === 'path');
    const curPath = existingKeys.map(k => installEnv[k] || '').filter(Boolean).join(path.delimiter);
    for (const k of existingKeys) delete installEnv[k];
    installEnv.PATH = curPath ? `${nodeDir}${path.delimiter}${curPath}` : nodeDir;
  }

  const registries = ['https://registry.npmmirror.com', 'https://registry.npmjs.org'];
  let lastInstallErr: unknown;
  let installed = false;
  for (let i = 0; i < registries.length; i++) {
    if (opts?.signal?.aborted) throw new Error('安装已取消');
    try {
      await runExec(
        npmRunner.cmd,
        [
          ...npmRunner.preArgs,
          'install',
          '--prefix',
          prefixDir,
          '--no-audit',
          '--no-fund',
          '--omit=optional',
          '@tencent-ai/codebuddy-code',
          `--registry=${registries[i]}`,
        ],
        ensureEmptySandboxDir(),
        180_000,
        installEnv,
      );
      installed = true;
      break;
    } catch (err) {
      lastInstallErr = err;
    }
  }
  if (!installed) {
    const detail = lastInstallErr instanceof Error ? lastInstallErr.message : String(lastInstallErr || '');
    throw new BridgeError('upstream_error', `WorkBuddy / CodeBuddy 安装失败${detail ? `：${detail}` : ''}`);
  }

  onProgress({ stage: 'verifying', pct: 96 });
  const ver = await probeCommandVersion('codebuddy', ensureEmptySandboxDir(), 10_000, opts?.configDir);
  if (!ver) {
    const binDir = path.join(prefixDir, 'node_modules', '.bin');
    const hasBin = fs.existsSync(binDir) ? fs.readdirSync(binDir).slice(0, 8).join(',') : 'missing';
    throw new BridgeError(
      'upstream_error',
      `WorkBuddy / CodeBuddy 安装校验失败（prefix=${prefixDir}, .bin=${hasBin}, runner=${path.basename(npmRunner.preArgs[0] || npmRunner.cmd)}）`,
    );
  }
  onProgress({ stage: 'done', pct: 100 });
  return ver;
}

export async function installProviderTool(
  provider: LocalProviderId,
  onProgress: (ev: InstallProgressEvent) => void,
  opts?: { configDir?: string; signal?: AbortSignal; siteOrigin?: string },
): Promise<{ binaryPath: string; version?: string }> {
  const existing = inFlightInstalls.get(provider);
  if (existing) return existing;

  const task = (async () => {
    if (provider === 'antigravity') return installAntigravity(onProgress, opts);
    if (provider === 'codex') return installCodex(onProgress, opts);
    if (provider === 'workbuddy') return installWorkBuddy(onProgress, opts);
    throw new BridgeError('bad_request', `不支持的客户端：${provider}`);
  })();

  inFlightInstalls.set(provider, task);
  try {
    return await task;
  } finally {
    inFlightInstalls.delete(provider);
  }
}

export type ProviderLoginStatus = {
  active: boolean;
  status: 'idle' | 'starting' | 'waiting_browser' | 'needs_code' | 'submitting' | 'succeeded' | 'failed';
  authUrl?: string;
  browserOpened?: boolean;
  userCode?: string;
  needsCode: boolean;
  acceptsCode: boolean;
  promptHint?: string;
  error?: string;
  errorMessage?: string;
};

type ActiveLoginSession = {
  provider: LocalProviderId;
  child: ChildProcess;
  authUrl?: string;
  browserOpened?: boolean;
  userCode?: string;
  needsCode: boolean;
  acceptsCode: boolean;
  promptHint?: string;
  output: string;
  status: ProviderLoginStatus['status'];
  error?: string;
  exited: boolean;
  exitCode: number | null;
  killTimer: ReturnType<typeof setTimeout>;
  exitWaiters: Array<(code: number | null) => void>;
};

const activeLoginSessions = new Map<LocalProviderId, ActiveLoginSession>();
const ANSI_ESCAPE_RE = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;
const CODE_PROMPT_RE = /(?:enter|paste|input|type)\s+(?:the\s+)?(?:verification|auth(?:orization)?|one[- ]time|login)?\s*(?:code|token|url|callback)|authorization\s+code|verification\s+code|输入.*(?:授权码|验证码|登录码|回调)|粘贴.*(?:授权码|验证码|码|链接)/i;
const DEVICE_USER_CODE_RE = /(?:enter\s+code|one[- ]time\s+code|user\s+code|验证码|设备码)[^\r\nA-Z0-9]{0,24}([A-Z0-9]{4,5}-[A-Z0-9]{4,5})/i;

function stripAnsi(s: string): string {
  return s.replace(ANSI_ESCAPE_RE, '');
}

function summarizeLoginTail(raw: string): string {
  const lines = stripAnsi(raw)
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !/^https?:\/\//i.test(l));
  return lines.slice(-2).join(' ').slice(0, 220);
}

function cleanupLoginSession(provider: LocalProviderId): void {
  const prev = activeLoginSessions.get(provider);
  if (!prev) return;
  activeLoginSessions.delete(provider);
  clearTimeout(prev.killTimer);
  if (!prev.exited && !prev.child.killed) {
    killChildProcess(prev.child);
  }
}

export function cleanupAllLoginSessions(): void {
  for (const provider of [...activeLoginSessions.keys()]) {
    cleanupLoginSession(provider);
  }
}

function toPublicLoginStatus(s: ActiveLoginSession | undefined): ProviderLoginStatus {
  if (!s) {
    return { active: false, status: 'idle', needsCode: false, acceptsCode: false };
  }
  const alive = !s.exited;
  return {
    active: alive,
    status: s.status,
    ...(alive && s.authUrl ? { authUrl: s.authUrl } : {}),
    ...(alive && s.browserOpened ? { browserOpened: true } : {}),
    ...(alive && s.userCode ? { userCode: s.userCode } : {}),
    needsCode: alive && s.needsCode,
    acceptsCode: alive && (s.acceptsCode || s.needsCode),
    ...(s.promptHint ? { promptHint: s.promptHint } : {}),
    ...(s.error ? { error: s.error, errorMessage: s.error } : {}),
  };
}

export function getProviderLoginStatus(provider: LocalProviderId): ProviderLoginStatus {
  return toPublicLoginStatus(activeLoginSessions.get(provider));
}

export async function submitProviderLoginCode(
  provider: LocalProviderId,
  rawCode: string,
): Promise<ProviderLoginStatus> {
  const session = activeLoginSessions.get(provider);
  if (!session || session.exited || !session.child.stdin || session.child.stdin.destroyed) {
    throw new BridgeError('bad_request', '当前没有等待输入的登录会话，请先点击登录');
  }
  let code = rawCode.trim();
  if (!code) {
    throw new BridgeError('bad_request', '请输入授权码');
  }
  // If the user pasted a full OAuth callback URL while CLI asks for a code (not URL), extract ?code=...
  if (/^https?:\/\//i.test(code) && !/url|callback|链接/i.test(session.promptHint || '')) {
    try {
      const u = new URL(code);
      const qCode = u.searchParams.get('code')?.trim();
      if (qCode) code = qCode;
    } catch {}
  }

  session.status = 'submitting';
  session.error = undefined;
  try {
    session.child.stdin.write(code + '\n', 'utf8');
  } catch (err) {
    session.status = 'failed';
    session.error = err instanceof Error ? err.message : '写入授权码失败';
    throw new BridgeError('upstream_error', session.error);
  }

  // Wait up to 8s for the CLI to validate the code and finish login
  await new Promise<void>(resolve => {
    if (session.exited) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      const idx = session.exitWaiters.indexOf(onExit);
      if (idx >= 0) session.exitWaiters.splice(idx, 1);
      resolve();
    }, 8000);
    const onExit = () => {
      clearTimeout(timer);
      resolve();
    };
    session.exitWaiters.push(onExit);
  });

  return toPublicLoginStatus(session);
}

function resolveProviderLoginBin(provider: LocalProviderId): string {
  if (provider === 'antigravity') return process.env.ANTIGRAVITY_BIN?.trim() || 'agy';
  if (provider === 'codex') return process.env.CODEX_BIN?.trim() || 'codex';
  return process.env.WORKBUDDY_BIN?.trim() || process.env.CODEBUDDY_BIN?.trim() || 'codebuddy';
}

async function launchWorkBuddyAcpLogin(opts?: {
  configDir?: string;
  authMethod?: string;
  openBrowser?: boolean;
}): Promise<{
  started: true;
  authUrl?: string;
  browserOpened?: boolean;
  needsCode: boolean;
  acceptsCode: boolean;
  promptHint?: string;
}> {
  cleanupLoginSession('workbuddy');

  const bin = resolveProviderLoginBin('workbuddy');
  const resolved = resolveSafeCommand(bin, ['--acp'], opts?.configDir);
  if (!resolved) {
    throw new BridgeError('missing_binary', '请先安装 WorkBuddy');
  }

  const sandboxDir = ensureEmptySandboxDir(undefined, 'workbuddy-login');
  // Suppress CodeBuddy's own OS browser spawn so the bridge controls a single clean browser open
  // (and tests can disable browser launching via openBrowser: false). CodeBuddy still emits
  // `_codebuddy.ai/authUrl` and continues polling until the user completes sign-in.
  const spawnEnv = buildChildProcessEnv(opts?.configDir, {
    TERM: 'dumb',
    NO_COLOR: '1',
    BROWSER: '__interview_bridge_handled__',
  });
  const child = spawn(resolved.command, resolved.args, {
    cwd: sandboxDir,
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: spawnEnv,
  }) as ChildProcessWithoutNullStreams;

  const killTimer = setTimeout(() => {
    cleanupLoginSession('workbuddy');
  }, 6 * 60_000);
  if (typeof (killTimer as { unref?: () => void }).unref === 'function') {
    (killTimer as { unref: () => void }).unref();
  }

  const session: ActiveLoginSession = {
    provider: 'workbuddy',
    child,
    needsCode: false,
    acceptsCode: false,
    output: '',
    status: 'starting',
    exited: false,
    exitCode: null,
    killTimer,
    exitWaiters: [],
  };
  activeLoginSessions.set('workbuddy', session);

  const isCurrent = () => activeLoginSessions.get('workbuddy') === session;
  const rpc = new JsonRpcStdioClient(child);
  rpc.setServerRequestHandler(() => ({ outcome: { outcome: 'cancelled' }, approved: false }));

  let settleInitial: (() => void) | null = null;
  const initialReady = new Promise<void>(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    settleInitial = finish;
    const timer = setTimeout(finish, 12_000);
  });

  const finishSession = (succeeded: boolean, code: number | null, errMsg?: string) => {
    if (session.exited) return;
    clearTimeout(killTimer);
    session.exited = true;
    session.exitCode = code;
    if (succeeded) {
      session.status = 'succeeded';
      session.error = undefined;
    } else {
      session.status = 'failed';
      session.error = (errMsg || rpc.stderrSummary() || 'WorkBuddy 登录失败，请重试').slice(0, 260);
    }
    killChildProcess(child);
    const waiters = session.exitWaiters.splice(0);
    for (const w of waiters) w(code);
    settleInitial?.();
  };

  rpc.onNotification((method, params) => {
    if (!isCurrent()) return;
    const rawUrl =
      typeof params.authUrl === 'string'
        ? params.authUrl.trim()
        : method.toLowerCase().includes('auth') && typeof params.url === 'string'
          ? params.url.trim()
          : '';
    if (rawUrl && /^https:\/\//i.test(rawUrl) && !session.authUrl) {
      session.authUrl = rawUrl;
      if (session.status === 'starting') session.status = 'waiting_browser';
      if (opts?.openBrowser !== false && !session.browserOpened) {
        openUrlInDefaultBrowser(rawUrl);
        session.browserOpened = true;
      }
      settleInitial?.();
    }
  });

  child.once('exit', code => {
    if (session.exited || session.status === 'succeeded' || session.status === 'failed') return;
    finishSession(false, code, rpc.stderrSummary() || `WorkBuddy 登录进程退出 (code=${code ?? 'null'})`);
  });

  child.once('error', err => {
    if (session.exited || session.status === 'succeeded' || session.status === 'failed') return;
    finishSession(false, 1, err.message || '启动 WorkBuddy 登录进程失败');
  });

  void (async () => {
    try {
      const initRes = (await rpc.request(
        'initialize',
        {
          protocolVersion: 1,
          clientInfo: { name: 'interview-study-bridge', version: BRIDGE_VERSION },
          capabilities: {},
        },
        20_000,
      )) as Record<string, unknown>;
      if (!isCurrent() || session.exited) return;

      const requestedRaw = (opts?.authMethod || '').trim();
      const requested =
        requestedRaw === 'external' || requestedRaw === 'internal' || requestedRaw === 'iOA' || requestedRaw === 'selfhosted'
          ? requestedRaw
          : 'internal';
      const availableIds = Array.isArray(initRes?.authMethods)
        ? initRes.authMethods
            .map(m =>
              m && typeof m === 'object' && typeof (m as Record<string, unknown>).id === 'string'
                ? String((m as Record<string, unknown>).id).trim()
                : '',
            )
            .filter(Boolean)
        : [];
      const methodId =
        availableIds.length === 0
          ? requested
          : availableIds.includes(requested)
            ? requested
            : availableIds.includes('internal')
              ? 'internal'
              : availableIds.includes('external')
                ? 'external'
                : availableIds[0];

      await rpc.request('authenticate', { methodId }, 5 * 60_000);
      if (!isCurrent()) return;
      finishSession(true, 0);
    } catch (err) {
      if (!isCurrent()) return;
      const msg = err instanceof Error ? err.message : String(err || '');
      finishSession(false, 1, msg || rpc.stderrSummary() || 'WorkBuddy 登录失败，请重试');
    }
  })();

  await initialReady;

  if (session.status === 'failed') {
    throw new BridgeError('upstream_error', session.error || 'WorkBuddy 启动登录失败');
  }

  return {
    started: true,
    ...(session.authUrl ? { authUrl: session.authUrl } : {}),
    ...(session.browserOpened ? { browserOpened: true } : {}),
    needsCode: false,
    acceptsCode: false,
    ...(session.promptHint ? { promptHint: session.promptHint } : {}),
  };
}

export async function launchProviderLogin(
  provider: LocalProviderId,
  opts?: { configDir?: string; authMethod?: string; openBrowser?: boolean },
): Promise<{
  started: true;
  authUrl?: string;
  browserOpened?: boolean;
  userCode?: string;
  needsCode?: boolean;
  acceptsCode?: boolean;
  promptHint?: string;
}> {
  if (provider === 'workbuddy') {
    return launchWorkBuddyAcpLogin(opts);
  }

  const spec: Record<Exclude<LocalProviderId, 'workbuddy'>, { bin: string; args: string[]; label: string; acceptsCode: boolean }> = {
    antigravity: { bin: resolveProviderLoginBin('antigravity'), args: ['acp', '--login'], label: 'Antigravity', acceptsCode: true },
    codex: { bin: resolveProviderLoginBin('codex'), args: ['login'], label: 'Codex', acceptsCode: false },
  };
  const cfg = spec[provider];
  if (!cfg) {
    throw new BridgeError('bad_request', `不支持的客户端：${provider}`);
  }

  cleanupLoginSession(provider);

  const sandboxDir = ensureEmptySandboxDir(undefined, `${provider}-login`);
  const spawnEnv = buildChildProcessEnv(opts?.configDir, { TERM: 'dumb', NO_COLOR: '1' });

  const attemptLogin = async (args: string[], waitMs: number) => {
    const resolved = resolveSafeCommand(cfg.bin, args, opts?.configDir);
    if (!resolved) {
      throw new BridgeError('missing_binary', `请先安装 ${cfg.label}`);
    }
    const child = spawn(resolved.command, resolved.args, {
      cwd: sandboxDir,
      shell: false,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: spawnEnv,
    });
    const killTimer = setTimeout(() => {
      cleanupLoginSession(provider);
    }, 6 * 60_000);
    if (typeof (killTimer as { unref?: () => void }).unref === 'function') {
      (killTimer as { unref: () => void }).unref();
    }

    const session: ActiveLoginSession = {
      provider,
      child,
      needsCode: false,
      acceptsCode: cfg.acceptsCode,
      output: '',
      status: 'starting',
      exited: false,
      exitCode: null,
      killTimer,
      exitWaiters: [],
    };
    activeLoginSessions.set(provider, session);

    return new Promise<{ session: ActiveLoginSession; exitedEarly: boolean; exitCode: number | null }>(resolve => {
      let settled = false;
      const finish = (exitedEarly: boolean, exitCode: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ session, exitedEarly, exitCode });
      };

      const inspect = (chunk: Buffer) => {
        const clean = stripAnsi(chunk.toString('utf8'));
        session.output = (session.output + clean).slice(-12_000);
        const urlMatch = session.output.match(/https:\/\/[^\s"'<>]+/i);
        if (urlMatch?.[0] && !session.authUrl) {
          session.authUrl = urlMatch[0].replace(/[),.;]+$/, '');
          if (session.status === 'starting') session.status = 'waiting_browser';
        }
        const ucMatch = session.output.match(DEVICE_USER_CODE_RE);
        if (ucMatch?.[1]) {
          session.userCode = ucMatch[1].trim();
        }
        if (CODE_PROMPT_RE.test(session.output)) {
          session.needsCode = true;
          session.acceptsCode = true;
          session.status = 'needs_code';
        }
        const tail = summarizeLoginTail(session.output);
        if (tail) session.promptHint = tail;

        // Wait briefly after finding authUrl so any follow-up code prompt line also arrives
        if (session.authUrl && (session.needsCode || !cfg.acceptsCode)) {
          finish(false, null);
        }
      };

      child.stdout?.on('data', inspect);
      child.stderr?.on('data', inspect);
      child.once('exit', code => {
        clearTimeout(killTimer);
        session.exited = true;
        session.exitCode = code;
        if (code === 0) {
          session.status = 'succeeded';
          session.error = undefined;
        } else {
          session.status = 'failed';
          session.error = summarizeLoginTail(session.output) || `${cfg.label} 登录进程退出 (code=${code ?? 'null'})`;
        }
        const waiters = session.exitWaiters.splice(0);
        for (const w of waiters) w(code);
        finish(true, code);
      });
      child.once('error', err => {
        clearTimeout(killTimer);
        session.exited = true;
        session.exitCode = 1;
        session.status = 'failed';
        session.error = err.message || '启动登录进程失败';
        const waiters = session.exitWaiters.splice(0);
        for (const w of waiters) w(1);
        finish(true, 1);
      });
      const timer = setTimeout(() => finish(false, null), waitMs);
    });
  };

  let res = await attemptLogin(cfg.args, 4000);
  if (provider === 'codex' && res.exitedEarly && (res.exitCode ?? 1) !== 0 && !res.session.authUrl) {
    cleanupLoginSession(provider);
    res = await attemptLogin(['login', '--device-auth'], 4000);
  }

  const s = res.session;
  if (s.status === 'failed') {
    throw new BridgeError('upstream_error', s.error || `${cfg.label} 启动登录失败`);
  }
  return {
    started: true,
    ...(s.authUrl ? { authUrl: s.authUrl } : {}),
    ...(s.userCode ? { userCode: s.userCode } : {}),
    needsCode: s.needsCode,
    acceptsCode: !s.exited && (s.acceptsCode || s.needsCode),
    ...(s.promptHint ? { promptHint: s.promptHint } : {}),
  };
}
