import http from 'node:http';
import { DriverProcessPool } from './process-pool.js';
import { BridgeRelayClient } from './relay-client.js';
export type BridgeServerOptions = {
    port: number;
    token: string;
    allowOrigins?: string[];
    allowHosts?: string[];
    pool?: DriverProcessPool;
    relayClient?: BridgeRelayClient;
    configDir?: string;
};
export declare function startBridgeServer(opts: BridgeServerOptions): Promise<{
    server: http.Server;
    port: number;
    url: string;
    pool: DriverProcessPool;
    relayClient: BridgeRelayClient;
    allowHost: (hostOrUrl: string) => void;
    close: () => Promise<void>;
}>;
