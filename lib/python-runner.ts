'use client';
import type { PlaygroundRunResult } from './playground-runner';

export class PyodideUnavailableError extends Error {}

const PYODIDE_CDNS = [
 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/',
 'https://fastly.jsdelivr.net/pyodide/v0.27.5/full/',
];

const PYTHON_WORKER_SOURCE = `
let __pyodidePromise = null;

async function __initRuntime() {
 if (!__pyodidePromise) {
  __pyodidePromise = (async () => {
   const cdns = ${JSON.stringify(PYODIDE_CDNS)};
   let lastErr = null;
   for (const base of cdns) {
    try {
     importScripts(base + 'pyodide.js');
     const py = await loadPyodide({ indexURL: base });
     await py.runPythonAsync(\`
import ast, io, sys, traceback

async def __isr_run_python(user_code):
    buf_out = io.StringIO()
    buf_err = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = buf_out, buf_err
    exit_code = 0
    missing_mod = False
    ns = {"__name__": "__main__"}
    try:
        tree = compile(user_code, "main.py", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        coro = eval(tree, ns, ns)
        if coro is not None and hasattr(coro, "__await__"):
            await coro
    except SystemExit as se:
        code_val = se.code
        if code_val is None:
            exit_code = 0
        elif isinstance(code_val, int):
            exit_code = code_val
        else:
            exit_code = 1
            print(str(code_val), file=buf_err)
    except ModuleNotFoundError as mne:
        missing_mod = True
        exit_code = 1
        traceback.print_exception(type(mne), mne, mne.__traceback__, file=buf_err)
    except BaseException as exc:
        exit_code = 1
        tb = exc.__traceback__
        while tb is not None and tb.tb_frame.f_code.co_filename != "main.py":
            tb = tb.tb_next
        traceback.print_exception(type(exc), exc, tb, file=buf_err)
    finally:
        sys.stdout, sys.stderr = old_out, old_err
    return {
        "stdout": buf_out.getvalue(),
        "stderr": buf_err.getvalue(),
        "exitCode": exit_code,
        "missingModule": missing_mod,
    }
\`);
     self.postMessage({ type: 'ready' });
     return py;
    } catch (err) {
     lastErr = err;
    }
   }
   throw lastErr || new Error('Pyodide runtime unavailable');
  })();
 }
 return __pyodidePromise;
}

self.onmessage = async (ev) => {
 const { id, code } = ev.data || {};
 try {
  const py = await __initRuntime();
  py.globals.set('__isr_user_code', String(code || ''));
  const proxy = await py.runPythonAsync('await __isr_run_python(__isr_user_code)');
  const res = proxy.toJs({ dict_converter: Object.fromEntries });
  if (typeof proxy.destroy === 'function') proxy.destroy();
  self.postMessage({
   type: 'done',
   id,
   ok: res.exitCode === 0 && !res.missingModule,
   stdout: res.stdout || '',
   stderr: res.stderr || '',
   exitCode: Number(res.exitCode ?? 0),
   missingModule: Boolean(res.missingModule),
  });
 } catch (err) {
  const msg = err && err.message ? String(err.message) : 'Python WASM unavailable';
  if (!__pyodidePromise) {
   self.postMessage({ type: 'unavailable', id, message: msg });
   return;
  }
  __pyodidePromise.then(
   () => self.postMessage({ type: 'done', id, ok: false, stdout: '', stderr: msg, exitCode: 1, missingModule: false }),
   () => self.postMessage({ type: 'unavailable', id, message: msg }),
  );
 }
};
`;

let sharedWorker: Worker | null = null;
let sharedBlobUrl: string | null = null;
let workerReady = false;
let workerBusy = false;
let runSeq = 0;

function resetSharedWorker(): void {
 if (sharedWorker) {
  try {
   sharedWorker.terminate();
  } catch {}
  sharedWorker = null;
 }
 if (sharedBlobUrl) {
  try {
   URL.revokeObjectURL(sharedBlobUrl);
  } catch {}
  sharedBlobUrl = null;
 }
 workerReady = false;
 workerBusy = false;
}

function getOrCreateWorker(): Worker {
 if (sharedWorker) return sharedWorker;
 const blob = new Blob([PYTHON_WORKER_SOURCE], { type: 'application/javascript' });
 sharedBlobUrl = URL.createObjectURL(blob);
 sharedWorker = new Worker(sharedBlobUrl);
 workerReady = false;
 return sharedWorker;
}

export function runPythonInWorker(
 code: string,
 opts: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<PlaygroundRunResult> {
 if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
  return Promise.reject(new PyodideUnavailableError('Web Worker unavailable'));
 }

 // If a previous worker is still busy, recycle cleanly to preserve isolation.
 if (workerBusy) {
  resetSharedWorker();
 }

 const timeoutMs = opts.timeoutMs ?? 10_000;
 const started = performance.now();
 const runId = ++runSeq;
 const coldGraceMs = workerReady ? 0 : 12_000;
 const worker = getOrCreateWorker();
 workerBusy = true;

 return new Promise((resolve, reject) => {
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const detach = () => {
   if (timer !== null) {
    clearTimeout(timer);
    timer = null;
   }
   opts.signal?.removeEventListener('abort', onAbort);
   worker.onmessage = null;
   worker.onerror = null;
  };

  const armTimer = (ms: number) => {
   if (timer !== null) clearTimeout(timer);
   timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    detach();
    resetSharedWorker();
    resolve({
     ok: false,
     stdout: '',
     stderr: `执行超时（超过 ${Math.round(timeoutMs / 1000)} 秒），沙盒已自动中止。`,
     compileErrors: '',
     exitCode: 124,
     durationMs: Math.round(performance.now() - started),
     runner: 'Browser Python Sandbox (Pyodide WASM)',
    });
   }, ms);
  };

  const onAbort = () => {
   if (settled) return;
   settled = true;
   detach();
   resetSharedWorker();
   resolve({
    ok: false,
    stdout: '',
    stderr: '',
    compileErrors: '',
    exitCode: 130,
    durationMs: Math.round(performance.now() - started),
    runner: 'Browser Python Sandbox (Pyodide WASM)',
   });
  };

  if (opts.signal?.aborted) {
   onAbort();
   return;
  }
  opts.signal?.addEventListener('abort', onAbort, { once: true });

  armTimer(timeoutMs + coldGraceMs);

  worker.onmessage = (ev: MessageEvent) => {
   const d = ev.data as {
    type?: string;
    id?: number;
    ok?: boolean;
    stdout?: string;
    stderr?: string;
    exitCode?: number;
    missingModule?: boolean;
    message?: string;
   };
   if (d.type === 'ready') {
    workerReady = true;
    armTimer(timeoutMs);
    return;
   }
   if (d.type === 'unavailable') {
    if (settled) return;
    settled = true;
    detach();
    resetSharedWorker();
    reject(new PyodideUnavailableError(d.message || 'Pyodide WASM unavailable'));
    return;
   }
   if (d.type === 'done' && d.id === runId) {
    if (settled) return;
    settled = true;
    detach();
    workerBusy = false;
    if (d.missingModule) {
     reject(new PyodideUnavailableError(d.stderr || 'Missing Python module in WASM'));
     return;
    }
    resolve({
     ok: Boolean(d.ok),
     stdout: d.stdout || '',
     stderr: d.stderr || '',
     compileErrors: '',
     exitCode: typeof d.exitCode === 'number' ? d.exitCode : d.ok ? 0 : 1,
     durationMs: Math.round(performance.now() - started),
     runner: 'Browser Python Sandbox (Pyodide WASM)',
    });
   }
  };

  worker.onerror = (ev) => {
   if (settled) return;
   settled = true;
   detach();
   resetSharedWorker();
   reject(new PyodideUnavailableError(ev.message || 'Pyodide worker failed'));
  };

  worker.postMessage({ id: runId, code });
 });
}
