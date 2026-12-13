export declare function ensureCloudflaredBinary(configDir?: string): Promise<string>;
export declare function startQuickTunnel(localUrl: string, opts?: {
    configDir?: string;
    timeoutMs?: number;
}): Promise<{
    url: string;
    close: () => void;
}>;
export declare function renderPairingQr(pairingUrl: string): string;
