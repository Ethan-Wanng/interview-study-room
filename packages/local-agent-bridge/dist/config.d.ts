export declare const BRIDGE_NAME = "interview-study-bridge";
export declare const BRIDGE_VERSION = "1.0.9";
export declare const DEFAULT_BRIDGE_PORT = 43180;
export declare const DEFAULT_ALLOWED_ORIGINS: string[];
export type StoredBridgeConfig = {
    token: string;
    allowedOrigins: string[];
    proxyUrl?: string;
    relayUrl?: string;
    relaySecret?: string;
    relayRoomKey?: string;
    createdAt: number;
    updatedAt: number;
};
export declare function normalizeConfiguredProxyUrl(raw: unknown): string | undefined;
export declare function resolveBridgeConfigDir(overrideDir?: string): string;
export declare function generatePairingToken(): string;
export declare function normalizeOriginList(origins: string[]): string[];
export declare function normalizeRelayWsUrl(rawUrl: unknown): string | undefined;
export declare function loadOrCreateBridgeConfig(opts?: {
    configDir?: string;
    resetToken?: boolean;
    extraAllowedOrigins?: string[];
}): {
    configPath: string;
    config: StoredBridgeConfig;
};
export declare function updateBridgeRelayConfig(patch: {
    relayUrl?: string;
    relaySecret?: string;
    relayRoomKey?: string;
} | null, opts?: {
    configDir?: string;
}): {
    configPath: string;
    config: StoredBridgeConfig;
};
export declare function readStoredBridgeProxyUrl(configDir?: string): string | undefined;
export declare function updateBridgeProxyConfig(rawProxyUrl: string | null, opts?: {
    configDir?: string;
}): {
    configPath: string;
    config: StoredBridgeConfig;
};
export declare function normalizeAllowedHost(hostOrUrl: string): string | null;
export declare function buildMobilePairingUrl(publicUrl: string, token: string, siteOrigin?: string): string;
export declare function buildLocalPairingUrl(port: number, token: string, siteOrigin?: string): string;
export declare function isLoopbackHostHeader(hostHeader: string | undefined, port: number): boolean;
export declare function isAllowedHostHeader(hostHeader: string | undefined, port: number, extraHosts?: ReadonlySet<string>): boolean;
export declare function isAllowedOrigin(origin: string, extraAllowed?: string[]): boolean;
export declare function verifyBearerToken(authHeader: string | undefined, expectedToken: string): boolean;
