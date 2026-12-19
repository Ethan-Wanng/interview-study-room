import { type LocalAgentDriver, type LocalProviderId, type ProviderDetection, type StreamTurnInput } from './types.js';
type AcpDriverConfig = {
    id: Extract<LocalProviderId, 'antigravity' | 'workbuddy'>;
    name: string;
    binEnvKeys: string[];
    defaultBin: string;
    spawnArgs: string[];
    installHint: string;
    loginHint: string;
    fallbackModelLabel: string;
    configDir?: string;
};
export declare class AcpStdioDriver implements LocalAgentDriver {
    private readonly cfg;
    readonly id: LocalProviderId;
    readonly name: string;
    private child;
    private rpc;
    private connectingPromise;
    private discovery;
    private sandboxDir;
    private binaryPath;
    private cachedVersion;
    private activeProxyFingerprint;
    private connectEpoch;
    private sessionListeners;
    private webSearchSessions;
    private sessionActivity;
    private turnLock;
    constructor(cfg: AcpDriverConfig);
    private resolveBin;
    private ensureConnected;
    detect(forceRefresh?: boolean): Promise<ProviderDetection>;
    streamTurn(input: StreamTurnInput): Promise<void>;
    dispose(): Promise<void>;
}
export declare function createAntigravityDriver(configDir?: string): LocalAgentDriver;
export declare function createWorkBuddyDriver(configDir?: string): LocalAgentDriver;
export {};
