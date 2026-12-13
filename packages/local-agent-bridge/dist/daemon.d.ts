type LaunchSpec = {
    bin: string;
    baseArgs: string[];
    appDir: string;
};
export declare function writeDaemonPidFile(port: number, configDir?: string): void;
export declare function removeDaemonPidFile(configDir?: string): void;
export declare function probeLoopbackPing(port: number, timeoutMs?: number): Promise<{
    ok: boolean;
    version?: string;
}>;
export declare function openUrlInDefaultBrowser(rawUrl: string): void;
export declare function syncRuntimeToHome(configDir?: string): LaunchSpec;
export declare function stopDaemonProcess(configDir?: string): {
    stopped: boolean;
    pid?: number;
};
export declare function startDaemonProcess(port?: number, configDir?: string): Promise<{
    started: boolean;
    alreadyRunning: boolean;
    port: number;
}>;
export declare function installBridgeService(opts?: {
    port?: number;
    configDir?: string;
    openBrowser?: boolean;
    siteOrigin?: string;
}): Promise<{
    port: number;
    pairingUrl: string;
    daemonReady: boolean;
}>;
export declare function uninstallBridgeService(configDir?: string): {
    removed: boolean;
};
export declare function getDaemonStatus(port?: number, configDir?: string): Promise<{
    running: boolean;
    pid?: number;
    port: number;
    version?: string;
    configDir: string;
}>;
export {};
