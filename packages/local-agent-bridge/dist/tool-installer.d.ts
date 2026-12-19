import { type LocalProviderId } from './drivers/types.js';
export type InstallProgressEvent = {
    stage: string;
    pct: number;
};
export declare function installProviderTool(provider: LocalProviderId, onProgress: (ev: InstallProgressEvent) => void, opts?: {
    configDir?: string;
    signal?: AbortSignal;
    siteOrigin?: string;
}): Promise<{
    binaryPath: string;
    version?: string;
}>;
export type ProviderLoginStatus = {
    active: boolean;
    status: 'idle' | 'starting' | 'waiting_browser' | 'needs_code' | 'submitting' | 'succeeded' | 'failed';
    authUrl?: string;
    browserOpened?: boolean;
    userCode?: string;
    needsCode: boolean;
    acceptsCode: boolean;
    promptHint?: string;
    error?: string;
    errorMessage?: string;
};
export declare function cleanupAllLoginSessions(): void;
export declare function getProviderLoginStatus(provider: LocalProviderId): ProviderLoginStatus;
export declare function submitProviderLoginCode(provider: LocalProviderId, rawCode: string): Promise<ProviderLoginStatus>;
export declare function launchProviderLogin(provider: LocalProviderId, opts?: {
    configDir?: string;
    authMethod?: string;
    openBrowser?: boolean;
}): Promise<{
    started: true;
    authUrl?: string;
    browserOpened?: boolean;
    userCode?: string;
    needsCode?: boolean;
    acceptsCode?: boolean;
    promptHint?: string;
}>;
