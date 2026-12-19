import { type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process';
export declare const SANDBOX_DIR_NAME = "interview-study-empty-sandbox";
export type ResolvedCommand = {
    command: string;
    args: string[];
    displayPath: string;
    viaCmd: boolean;
};
export declare function isSeaRuntime(): boolean;
export declare function getManagedToolsDir(configDir?: string): string;
export declare function ensureEmptySandboxDir(baseTmpDir?: string, scope?: string): string;
export type EffectiveProxyInfo = {
    source: 'manual' | 'env' | 'system' | 'direct';
    configuredProxy?: string;
    httpProxy?: string;
    httpsProxy?: string;
    allProxy?: string;
    noProxy: string;
    displayUrl?: string;
    fingerprint: string;
    env: Record<string, string>;
};
export declare function invalidateProxyCache(): void;
/**
 * Resolve effective proxy in priority order:
 * 1) User-configured bridge proxy (config.json proxyUrl)
 * 2) Process environment variables (HTTPS_PROXY / HTTP_PROXY / ALL_PROXY)
 * 3) OS system proxy (Windows Internet Settings / macOS scutil)
 */
export declare function resolveEffectiveProxy(configDir?: string): EffectiveProxyInfo;
/**
 * Backward-compatible helper returning proxy env vars to merge into child processes.
 */
export declare function resolveSystemProxyEnv(configDir?: string): Record<string, string>;
export declare function buildChildProcessEnv(configDir?: string, extraEnv?: Record<string, string>): NodeJS.ProcessEnv;
export declare function resolveNodeExecutable(configDir?: string): string | null;
export declare function resolveSafeCommand(binNameOrPath: string, args: string[], configDir?: string): ResolvedCommand | null;
export declare function spawnSafeProcess(resolved: ResolvedCommand, sandboxCwd: string, extraEnv?: Record<string, string>, configDir?: string): ChildProcessWithoutNullStreams;
export declare function probeCommandVersion(binNameOrPath: string, sandboxCwd: string, timeoutMs?: number, configDir?: string): Promise<{
    binaryPath: string;
    version?: string;
} | null>;
export declare function killChildProcess(child: ChildProcess | null | undefined): void;
