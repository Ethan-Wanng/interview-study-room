import { type ChildProcessWithoutNullStreams } from 'node:child_process';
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
/**
 * Read Windows user-level Internet Settings proxy so background/daemon launches inherit active Clash/V2Ray/system proxies.
 */
export declare function resolveSystemProxyEnv(): Record<string, string>;
export declare function resolveNodeExecutable(configDir?: string): string | null;
export declare function resolveSafeCommand(binNameOrPath: string, args: string[], configDir?: string): ResolvedCommand | null;
export declare function spawnSafeProcess(resolved: ResolvedCommand, sandboxCwd: string, extraEnv?: Record<string, string>): ChildProcessWithoutNullStreams;
export declare function probeCommandVersion(binNameOrPath: string, sandboxCwd: string, timeoutMs?: number): Promise<{
    binaryPath: string;
    version?: string;
} | null>;
export declare function killChildProcess(child: ChildProcessWithoutNullStreams | null | undefined): void;
