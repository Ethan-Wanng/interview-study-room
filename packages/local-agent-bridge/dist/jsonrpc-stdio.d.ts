import type { ChildProcessWithoutNullStreams } from 'node:child_process';
export declare class RpcTimeoutError extends Error {
    readonly kind: 'idle' | 'total';
    readonly timeoutMs: number;
    constructor(kind: 'idle' | 'total', timeoutMs: number, message: string);
}
export type TrackedRequest<T> = {
    promise: Promise<T>;
    /** Reset the idle timer; call on any upstream activity tied to this request. */
    touch: () => void;
};
export type NotificationHandler = (method: string, params: Record<string, unknown>) => void;
export type ServerRequestHandler = (method: string, params: Record<string, unknown>, id: string | number) => unknown | Promise<unknown>;
export declare class JsonRpcError extends Error {
    readonly code: number;
    readonly data?: unknown | undefined;
    constructor(code: number, message: string, data?: unknown | undefined);
}
export declare class JsonRpcStdioClient {
    private readonly child;
    private nextId;
    private pending;
    private notificationHandlers;
    private serverRequestHandler;
    private exitHandlers;
    private stdoutBuf;
    private stderrBuf;
    private stderrLines;
    private noiseLines;
    private closed;
    constructor(child: ChildProcessWithoutNullStreams);
    private pushStderr;
    private pushNoise;
    getStderrLines(): string[];
    stderrSummary(): string;
    getNoiseLines(): string[];
    isClosed(): boolean;
    setServerRequestHandler(handler: ServerRequestHandler | null): void;
    onNotification(handler: NotificationHandler): () => void;
    onExit(handler: (code: number | null, signal: NodeJS.Signals | null) => void): () => void;
    private writeJson;
    notify(method: string, params?: unknown): void;
    request<T = unknown>(method: string, params?: unknown, timeoutMs?: number): Promise<T>;
    /**
     * Long-running request with an idle timeout (reset via touch) plus a hard total cap.
     * Either limit <= 0 disables it.
     */
    requestTracked<T = unknown>(method: string, params: unknown, opts: {
        idleTimeoutMs: number;
        totalTimeoutMs: number;
    }): TrackedRequest<T>;
    private handleStdoutLine;
}
