import { type StreamTurnMessage } from './drivers/types.js';
import type { DriverProcessPool } from './process-pool.js';
export declare function parseStreamMessages(raw: unknown): StreamTurnMessage[] | null;
export type RelayStatus = {
    configured: boolean;
    connected: boolean;
    relayUrl?: string;
    roomKey?: string;
    lastError?: string;
};
export type RelayConnectOpts = {
    relayUrl: string;
    relaySecret: string;
    roomKey?: string;
};
export declare class BridgeRelayClient {
    private readonly pool;
    private ws;
    private cfg;
    private stopped;
    private connected;
    private lastError;
    private backoffMs;
    private reconnectTimer;
    private heartbeatTimer;
    private activeStreams;
    constructor(pool: DriverProcessPool);
    getStatus(): RelayStatus;
    connect(opts: RelayConnectOpts): void;
    disconnect(): void;
    private abortAllStreams;
    private stopHeartbeat;
    private startHeartbeat;
    private scheduleReconnect;
    private openSocket;
    private sendJson;
    private handleCommand;
}
