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
export declare function launchProviderLogin(provider: LocalProviderId, opts?: {
    configDir?: string;
}): Promise<{
    started: true;
    authUrl?: string;
}>;
