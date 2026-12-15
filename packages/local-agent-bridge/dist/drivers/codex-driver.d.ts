import { type LocalAgentDriver, type LocalProviderId, type ProviderDetection, type StreamTurnInput } from './types.js';
export declare class CodexAppServerDriver implements LocalAgentDriver {
    private readonly configDir?;
    readonly id: LocalProviderId;
    readonly name = "OpenAI Codex";
    private child;
    private rpc;
    private connectingPromise;
    private discovery;
    private lastKnownDiscovery;
    private sandboxDir;
    private binaryPath;
    private cachedVersion;
    private activeProxyFingerprint;
    private turnListeners;
    private turnLock;
    constructor(configDir?: string | undefined);
    private resolveBin;
    private fallbackDiscovery;
    private ensureConnected;
    detect(forceRefresh?: boolean): Promise<ProviderDetection>;
    private startThreadWithCompat;
    streamTurn(input: StreamTurnInput): Promise<void>;
    dispose(): Promise<void>;
}
