import net from 'node:net';
export type WsCloseEvent = {
    code: number;
    reason: string;
};
export type WsMessageEvent = {
    data: string;
};
export interface BridgeWebSocketLike {
    readonly readyState: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
    addEventListener(type: 'open', listener: () => void): void;
    addEventListener(type: 'message', listener: (ev: WsMessageEvent) => void): void;
    addEventListener(type: 'close', listener: (ev: WsCloseEvent) => void): void;
    addEventListener(type: 'error', listener: (ev: unknown) => void): void;
}
export declare const WS_CONNECTING = 0;
export declare const WS_OPEN = 1;
export declare const WS_CLOSING = 2;
export declare const WS_CLOSED = 3;
export declare function isLoopbackHostname(hostname: string): boolean;
export declare function selectProxyForTargetUrl(targetUrl: string, proxyEnv: {
    httpProxy?: string;
    httpsProxy?: string;
    allProxy?: string;
    noProxy?: string;
}): string | null;
export declare function openProxyTunnel(proxyUrl: string, targetHost: string, targetPort: number, timeoutMs?: number): Promise<net.Socket>;
/**
 * Proxy-aware HTTP/HTTPS fetch supporting HTTP CONNECT and SOCKS5H proxies in Node.js (including SEA).
 */
export declare function proxyFetch(rawUrl: string, init?: RequestInit, opts?: {
    proxyEnv?: {
        httpProxy?: string;
        httpsProxy?: string;
        allProxy?: string;
        noProxy?: string;
    };
    timeoutMs?: number;
    maxRedirects?: number;
}): Promise<Response>;
export declare function createProxiedWebSocket(wsUrl: string, proxyEnv?: {
    httpProxy?: string;
    httpsProxy?: string;
    allProxy?: string;
    noProxy?: string;
}): BridgeWebSocketLike;
