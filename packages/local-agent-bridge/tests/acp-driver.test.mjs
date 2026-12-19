import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
 createAntigravityDriver,
 createWorkBuddyDriver,
 DriverProcessPool,
 ensureEmptySandboxDir,
 startBridgeServer,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOCK_ACP = path.join(__dirname, 'fixtures', 'mock-acp-server.mjs');

test('ACP driver handles Antigravity models, permission denial, images, jsonMode, NDJSON stream, and abort cancel', async () => {
 const prevAgy = process.env.ANTIGRAVITY_BIN;
 const prevWb = process.env.WORKBUDDY_BIN;
 const prevMode = process.env.MOCK_ACP_MODE;
 process.env.ANTIGRAVITY_BIN = MOCK_ACP;
 process.env.WORKBUDDY_BIN = MOCK_ACP;
 process.env.MOCK_ACP_MODE = 'antigravity';

 const token = 'brg_' + 'b'.repeat(64);
 const agy = createAntigravityDriver();
 const wb = createWorkBuddyDriver();
 const pool = new DriverProcessPool([agy, wb]);
 const running = await startBridgeServer({ port: 0, token, pool });

 try {
  const sandbox = ensureEmptySandboxDir(undefined, 'antigravity');

  // Detect providers
  const provRes = await fetch(`${running.url}/v1/providers`, {
   headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(provRes.status, 200);
  const provData = await provRes.json();
  const agyInfo = provData.providers.find(p => p.id === 'antigravity');
  assert.equal(agyInfo.status, 'ready');
  assert.equal(agyInfo.defaultModel, 'gemini-4-hydrogen');
  assert.equal(agyInfo.models.length, 2);

  // Stream with image + jsonMode
  const streamRes = await fetch(`${running.url}/v1/stream`, {
   method: 'POST',
   headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
   },
   body: JSON.stringify({
    provider: 'antigravity',
    model: 'gemini-3.8-flash',
    system: 'Sys prompt',
    jsonMode: true,
    messages: [
     {
      role: 'user',
      content: 'Hi',
      images: ['data:image/png;base64,iVBORw0KGgo='],
     },
    ],
   }),
  });
  assert.equal(streamRes.status, 200);
  const ndjson = await streamRes.text();
  const events = ndjson
   .trim()
   .split('\n')
   .map(l => JSON.parse(l));

  assert.equal(events[0].t, 'start');
  assert.equal(events.find(e => e.t === 'model')?.model, 'local:antigravity/gemini-3.8-flash');
  assert.equal(events.find(e => e.t === 'think')?.text, '推理一步');
  const deltaText = events
   .filter(e => e.t === 'delta')
   .map(e => e.text)
   .join('');
  const payload = JSON.parse(deltaText);
  assert.equal(payload.capsCount, 0);
  assert.equal(payload.cwd, sandbox);
  assert.equal(payload.hasConstraint, true);
  assert.equal(payload.hasImage, true);
  assert.equal(events[events.length - 1].t, 'done');

  // Permission request must be automatically rejected
  let permOut = '';
  const permCtl = new AbortController();
  await agy.streamTurn({
   system: 'test',
   messages: [{ role: 'user', content: '[TRIGGER_PERMISSION]' }],
   signal: permCtl.signal,
   onModel: () => {},
   onThink: () => {},
   onDelta: d => {
    permOut += d;
   },
  });
  assert.equal(permOut, 'perm=cancelled');

  // Abort must send session/cancel cleanly
  const abortCtl = new AbortController();
  let sawThink = false;
  const abortTurn = agy.streamTurn({
   system: 'test',
   messages: [{ role: 'user', content: '[TRIGGER_ABORT]' }],
   signal: abortCtl.signal,
   onModel: () => {},
   onThink: () => {
    sawThink = true;
    abortCtl.abort();
   },
   onDelta: () => {},
  });
  await assert.rejects(abortTurn, err => err.code === 'aborted');
  assert.equal(sawThink, true);
 } finally {
  await running.close();
  if (prevAgy === undefined) delete process.env.ANTIGRAVITY_BIN;
  else process.env.ANTIGRAVITY_BIN = prevAgy;
  if (prevWb === undefined) delete process.env.WORKBUDDY_BIN;
  else process.env.WORKBUDDY_BIN = prevWb;
  if (prevMode === undefined) delete process.env.MOCK_ACP_MODE;
  else process.env.MOCK_ACP_MODE = prevMode;
 }
});

test('ACP driver uses an activity-based idle timeout and recycles the worker on stall', async () => {
 const prevAgy = process.env.ANTIGRAVITY_BIN;
 const prevMode = process.env.MOCK_ACP_MODE;
 const prevIdle = process.env.ACP_PROMPT_IDLE_TIMEOUT_MS;
 const prevTotal = process.env.ACP_PROMPT_TOTAL_TIMEOUT_MS;
 process.env.ANTIGRAVITY_BIN = MOCK_ACP;
 process.env.MOCK_ACP_MODE = 'antigravity';
 process.env.ACP_PROMPT_IDLE_TIMEOUT_MS = '200';
 process.env.ACP_PROMPT_TOTAL_TIMEOUT_MS = '10000';

 const agy = createAntigravityDriver();
 const turn = (content, onDelta = () => {}) =>
  agy.streamTurn({
   system: 'test',
   messages: [{ role: 'user', content }],
   signal: new AbortController().signal,
   onModel: () => {},
   onThink: () => {},
   onDelta,
  });
 try {
  // 8 chunks x 60ms = ~480ms total, longer than the 200ms idle window
  let out = '';
  await turn('[TRIGGER_SLOW_STREAM]', d => {
   out += d;
  });
  assert.equal(out, 'xxxxxxxx');

  await assert.rejects(turn('[TRIGGER_STALL]'), err => err.code === 'upstream_error' && /无输出/.test(err.message));

  // Worker recycled: the next turn must still succeed
  let after = '';
  await turn('Hi', d => {
   after += d;
  });
  assert.equal(JSON.parse(after).ok, true);
 } finally {
  await agy.dispose();
  for (const [k, v] of [
   ['ANTIGRAVITY_BIN', prevAgy],
   ['MOCK_ACP_MODE', prevMode],
   ['ACP_PROMPT_IDLE_TIMEOUT_MS', prevIdle],
   ['ACP_PROMPT_TOTAL_TIMEOUT_MS', prevTotal],
  ]) {
   if (v === undefined) delete process.env[k];
   else process.env[k] = v;
  }
 }
});

test('ACP driver supports WorkBuddy configOptions, fallback default model, and auth_required detection', async () => {
 const prevWb = process.env.WORKBUDDY_BIN;
 const prevMode = process.env.MOCK_ACP_MODE;
 process.env.WORKBUDDY_BIN = MOCK_ACP;

 const wb = createWorkBuddyDriver();
 try {
  process.env.MOCK_ACP_MODE = 'workbuddy_config';
  const cfgDet = await wb.detect(true);
  assert.equal(cfgDet.status, 'ready');
  assert.equal(cfgDet.defaultModel, 'glm-5-code');
  assert.equal(cfgDet.models[0].id, 'glm-5-code');
  assert.deepEqual(cfgDet.models[0].thinkingLevels, ['low', 'medium', 'high', 'xhigh']);
  assert.equal(cfgDet.models[0].defaultThinkingLevel, 'high');
  assert.equal(cfgDet.models[1].id, 'deepseek-v4');
  assert.deepEqual(cfgDet.models[1].thinkingLevels, ['low', 'medium', 'high']);
  assert.equal(cfgDet.models[1].defaultThinkingLevel, 'medium');
  assert.equal(cfgDet.models[2].id, 'fast-no-think');
  assert.deepEqual(cfgDet.models[2].thinkingLevels, []);
  assert.equal(cfgDet.models[2].defaultThinkingLevel, undefined);

  process.env.MOCK_ACP_MODE = 'workbuddy_empty';
  const emptyDet = await wb.detect(true);
  assert.equal(emptyDet.status, 'ready');
  assert.equal(emptyDet.models[0].id, 'default');

  process.env.MOCK_ACP_MODE = 'auth_error';
  const authDet = await wb.detect(true);
  assert.equal(authDet.status, 'auth_required');
  assert.equal(authDet.loginHint, 'codebuddy (/login)');
 } finally {
  await wb.dispose();
  if (prevWb === undefined) delete process.env.WORKBUDDY_BIN;
  else process.env.WORKBUDDY_BIN = prevWb;
  if (prevMode === undefined) delete process.env.MOCK_ACP_MODE;
  else process.env.MOCK_ACP_MODE = prevMode;
 }
});

test('WorkBuddy login uses ACP authenticate (internal WeChat & external Google/GitHub) and emits authUrl', async () => {
 const prevWb = process.env.WORKBUDDY_BIN;
 const prevMode = process.env.MOCK_ACP_MODE;
 process.env.WORKBUDDY_BIN = MOCK_ACP;
 process.env.MOCK_ACP_MODE = 'workbuddy_config';

 const token = 'brg_' + 'd'.repeat(64);
 const wb = createWorkBuddyDriver();
 const pool = new DriverProcessPool([wb]);
 const running = await startBridgeServer({ port: 0, token, pool });

 try {
  // Default (internal / WeChat)
  const resInternal = await fetch(`${running.url}/v1/tools/login`, {
   method: 'POST',
   headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
   body: JSON.stringify({ provider: 'workbuddy', openBrowser: false }),
  });
  assert.equal(resInternal.status, 200);
  const dataInternal = await resInternal.json();
  assert.equal(dataInternal.ok, true);
  assert.equal(dataInternal.authUrl, 'https://copilot.tencent.com/login?platform=CLI&state=mock-internal');
  assert.equal(dataInternal.needsCode, false);
  assert.equal(dataInternal.acceptsCode, false);

  // Wait for mock authenticate completion
  let stJson = null;
  for (let i = 0; i < 20; i++) {
   const stRes = await fetch(`${running.url}/v1/tools/login/status?provider=workbuddy`, {
    headers: { Authorization: `Bearer ${token}` },
   });
   stJson = await stRes.json();
   if (stJson.status === 'succeeded') break;
   await new Promise(r => setTimeout(r, 40));
  }
  assert.equal(stJson?.status, 'succeeded');
  assert.equal(stJson?.active, false);

  // Explicit external (Google / GitHub)
  const resExternal = await fetch(`${running.url}/v1/tools/login`, {
   method: 'POST',
   headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
   body: JSON.stringify({ provider: 'workbuddy', method: 'external', openBrowser: false }),
  });
  assert.equal(resExternal.status, 200);
  const dataExternal = await resExternal.json();
  assert.equal(dataExternal.ok, true);
  assert.equal(dataExternal.authUrl, 'https://www.codebuddy.ai/login?platform=CLI&state=mock-external');
 } finally {
  await running.close();
  if (prevWb === undefined) delete process.env.WORKBUDDY_BIN;
  else process.env.WORKBUDDY_BIN = prevWb;
  if (prevMode === undefined) delete process.env.MOCK_ACP_MODE;
  else process.env.MOCK_ACP_MODE = prevMode;
 }
});
