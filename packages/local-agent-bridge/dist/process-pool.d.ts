import { type LocalAgentDriver, type LocalProviderId, type ProviderDetection, type StreamTurnInput } from './drivers/types.js';
export declare class DriverProcessPool {
    private drivers;
    private lastUsedAt;
    private sweepTimer;
    constructor(drivers?: LocalAgentDriver[], configDir?: string);
    hasProvider(id: string): id is LocalProviderId;
    private touch;
    private sweepIdle;
    detectAll(): Promise<ProviderDetection[]>;
    refreshProvider(id: LocalProviderId): Promise<ProviderDetection>;
    streamTurn(id: LocalProviderId, input: StreamTurnInput): Promise<void>;
    disposeAll(): Promise<void>;
}
