import { createAntigravityDriver, createWorkBuddyDriver } from './drivers/acp-driver.js';
import { CodexAppServerDriver } from './drivers/codex-driver.js';
import { BridgeError, } from './drivers/types.js';
const IDLE_TTL_MS = 15 * 60_000;
const SWEEP_INTERVAL_MS = 60_000;
export class DriverProcessPool {
    drivers = new Map();
    lastUsedAt = new Map();
    sweepTimer = null;
    constructor(drivers, configDir) {
        const list = drivers ?? [
            createAntigravityDriver(configDir),
            new CodexAppServerDriver(configDir),
            createWorkBuddyDriver(configDir),
        ];
        for (const d of list) {
            this.drivers.set(d.id, d);
        }
        this.sweepTimer = setInterval(() => {
            void this.sweepIdle();
        }, SWEEP_INTERVAL_MS);
        this.sweepTimer.unref();
    }
    hasProvider(id) {
        return this.drivers.has(id);
    }
    touch(id) {
        this.lastUsedAt.set(id, Date.now());
    }
    async sweepIdle() {
        const now = Date.now();
        for (const [id, last] of this.lastUsedAt.entries()) {
            if (now - last >= IDLE_TTL_MS) {
                this.lastUsedAt.delete(id);
                const drv = this.drivers.get(id);
                if (drv)
                    await drv.dispose().catch(() => { });
            }
        }
    }
    async detectAll() {
        const ordered = [...this.drivers.values()];
        return Promise.all(ordered.map(async (d) => {
            this.touch(d.id);
            let timer = null;
            try {
                return await Promise.race([
                    d.detect(false),
                    new Promise(resolve => {
                        timer = setTimeout(() => {
                            resolve({
                                id: d.id,
                                name: d.name,
                                status: 'error',
                                models: [],
                                errorMessage: `${d.name} 探测超时，请点刷新重试`,
                            });
                        }, 15_000);
                    }),
                ]);
            }
            finally {
                if (timer)
                    clearTimeout(timer);
            }
        }));
    }
    async refreshProvider(id) {
        const drv = this.drivers.get(id);
        if (!drv) {
            throw new BridgeError('bad_request', `未知客户端：${id}`);
        }
        this.touch(id);
        return drv.detect(true);
    }
    async streamTurn(id, input) {
        const drv = this.drivers.get(id);
        if (!drv) {
            throw new BridgeError('bad_request', `未知客户端：${id}`);
        }
        this.touch(id);
        try {
            await drv.streamTurn(input);
        }
        finally {
            this.touch(id);
        }
    }
    async disposeAll() {
        if (this.sweepTimer) {
            clearInterval(this.sweepTimer);
            this.sweepTimer = null;
        }
        await Promise.all([...this.drivers.values()].map(d => d.dispose().catch(() => { })));
    }
}
