import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildLocalPairingUrl,
  buildMobilePairingUrl,
  BridgeRelayClient,
  createProxiedWebSocket,
  DriverProcessPool,
  ensureEmptySandboxDir,
  loadOrCreateBridgeConfig,
  proxyFetch,
  renderPairingQr,
  resolveSafeCommand,
  startBridgeServer,
} from '../dist/index.js';
import net from 'node:net';

function rawHttpRequest(port, { method = 'GET', path: reqPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: reqPath,
        headers,
      },
      res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function createMinimalWsServer() {
  const sockets = new Set();
  const receivedFrames = [];
  const server = http.createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });

  function encodeWsText(text) {
    const data = Buffer.from(text, 'utf8');
    if (data.length < 126) {
      return Buffer.concat([Buffer.from([0x81, data.length]), data]);
    }
    const hdr = Buffer.alloc(4);
    hdr[0] = 0x81;
    hdr[1] = 126;
    hdr.writeUInt16BE(data.length, 2);
    return Buffer.concat([hdr, data]);
  }

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        '',
      ].join('\r\n'),
    );
    sockets.add(socket);

    let buf = Buffer.alloc(0);
    socket.on('data', chunk => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const b0 = buf[0];
        const b1 = buf[1];
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        }
        const maskBytes = masked ? 4 : 0;
        if (buf.length < off + maskBytes + len) return;
        let payload = buf.subarray(off + maskBytes, off + maskBytes + len);
        if (masked) {
          const mask = buf.subarray(off, off + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= mask[i % 4];
          }
        }
        buf = buf.subarray(off + maskBytes + len);
        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x1) {
          const text = payload.toString('utf8');
          receivedFrames.push(text);
        }
      }
    });

    socket.on('close', () => sockets.delete(socket));
  });

  return {
    server,
    receivedFrames,
    sendText(text) {
      const frame = encodeWsText(text);
      for (const s of sockets) s.write(frame);
    },
    listen() {
      return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve(addr.port);
        });
      });
    },
    close() {
      for (const s of sockets) s.destroy();
      return new Promise(resolve => server.close(() => resolve()));
    },
  };
}

test('bridge config generation, sandbox cleanup, managed tools, and cmd shim resolution', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'brg-cfg-'));
  try {
    const first = loadOrCreateBridgeConfig({ configDir: tmpHome });
    assert.match(first.config.token, /^brg_[a-f0-9]{64}$/);
    assert.equal(fs.existsSync(first.configPath), true);

    const second = loadOrCreateBridgeConfig({ configDir: tmpHome });
    assert.equal(second.config.token, first.config.token);

    const rotated = loadOrCreateBridgeConfig({ configDir: tmpHome, resetToken: true });
    assert.notEqual(rotated.config.token, first.config.token);

    const sandbox = ensureEmptySandboxDir(tmpHome);
    fs.writeFileSync(path.join(sandbox, 'leak.txt'), 'secret');
    ensureEmptySandboxDir(tmpHome);
    assert.deepEqual(fs.readdirSync(sandbox), []);

    // Managed tool binary resolution without polluting PATH
    const managedDir = path.join(tmpHome, 'tools', 'codex');
    fs.mkdirSync(managedDir, { recursive: true });
    const fakeCodex = path.join(managedDir, process.platform === 'win32' ? 'codex.exe' : 'codex');
    fs.writeFileSync(fakeCodex, 'stub');
    const resolvedManaged = resolveSafeCommand('codex', ['app-server'], tmpHome);
    assert.ok(resolvedManaged);
    assert.equal(resolvedManaged.displayPath, fakeCodex);

    if (process.platform === 'win32') {
      const shimDir = path.join(tmpHome, 'shims');
      const entryDir = path.join(shimDir, 'node_modules', 'demo');
      fs.mkdirSync(entryDir, { recursive: true });
      const targetJs = path.join(entryDir, 'cli.js');
      fs.writeFileSync(targetJs, 'console.log("ok")');
      const cmdPath = path.join(shimDir, 'demo.cmd');
      fs.writeFileSync(cmdPath, `@ECHO off\r\n"%_prog%" "%dp0%\\node_modules\\demo\\cli.js" %*\r\n`);
      const resolved = resolveSafeCommand(cmdPath, ['app-server'], tmpHome);
      assert.ok(resolved);
      assert.equal(resolved.viaCmd, false);
      assert.equal(resolved.command, process.execPath);
      assert.deepEqual(resolved.args, [targetJs, 'app-server']);

      // npm.cmd must resolve to npm-cli.js, NEVER helper npm-prefix.js
      const fakeNpmBinDir = path.join(shimDir, 'node_modules', 'npm', 'bin');
      fs.mkdirSync(fakeNpmBinDir, { recursive: true });
      const fakePrefixJs = path.join(fakeNpmBinDir, 'npm-prefix.js');
      const fakeCliJs = path.join(fakeNpmBinDir, 'npm-cli.js');
      fs.writeFileSync(fakePrefixJs, 'console.log("prefix")');
      fs.writeFileSync(fakeCliJs, 'console.log("cli")');
      const fakeNpmCmd = path.join(shimDir, 'npm.cmd');
      fs.writeFileSync(
        fakeNpmCmd,
        '@ECHO OFF\r\nSET "NPM_PREFIX_JS=%~dp0\\node_modules\\npm\\bin\\npm-prefix.js"\r\nSET "NPM_CLI_JS=%~dp0\\node_modules\\npm\\bin\\npm-cli.js"\r\n"%NODE_EXE%" "%NPM_CLI_JS%" %*\r\n',
      );
      const resolvedNpm = resolveSafeCommand(fakeNpmCmd, ['install'], tmpHome);
      assert.ok(resolvedNpm);
      assert.equal(resolvedNpm.viaCmd, false);
      assert.equal(resolvedNpm.args[0], fakeCliJs);

      // Extensionless node-shebang shim (like @tencent-ai/codebuddy-code's bin/codebuddy)
      const cbPkgBinDir = path.join(tmpHome, 'tools', 'codebuddy', 'node_modules', '@tencent-ai', 'codebuddy-code', 'bin');
      const cbDotBinDir = path.join(tmpHome, 'tools', 'codebuddy', 'node_modules', '.bin');
      fs.mkdirSync(cbPkgBinDir, { recursive: true });
      fs.mkdirSync(cbDotBinDir, { recursive: true });
      const cbScript = path.join(cbPkgBinDir, 'codebuddy');
      fs.writeFileSync(cbScript, '#!/usr/bin/env node\nconsole.log("2.0.0")\n');
      const cbCmd = path.join(cbDotBinDir, 'codebuddy.cmd');
      fs.writeFileSync(
        cbCmd,
        '@ECHO off\r\nendLocal & "%_prog%"  "%dp0%\\..\\@tencent-ai\\codebuddy-code\\bin\\codebuddy" %*\r\n',
      );
      const resolvedCbCmd = resolveSafeCommand(cbCmd, ['--acp'], tmpHome);
      assert.ok(resolvedCbCmd);
      assert.equal(resolvedCbCmd.viaCmd, false);
      assert.equal(resolvedCbCmd.command, process.execPath);
      assert.deepEqual(resolvedCbCmd.args, [cbScript, '--acp']);

      const resolvedCbManaged = resolveSafeCommand('codebuddy', ['--version'], tmpHome);
      assert.ok(resolvedCbManaged);
      assert.equal(resolvedCbManaged.viaCmd, false);
      assert.equal(resolvedCbManaged.command, process.execPath);
      assert.deepEqual(resolvedCbManaged.args, [cbScript, '--version']);
    }
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('server security middleware enforces loopback Host, Origin allowlist, PNA preflight, Bearer token, and loopback-only management routes', async () => {
  const mockDriver = {
    id: 'antigravity',
    name: 'Mock',
    async detect() {
      return { id: 'antigravity', name: 'Mock', status: 'ready', defaultModel: 'm1', models: [{ id: 'm1', label: 'M1' }] };
    },
    async streamTurn(input) {
      input.onModel('local:antigravity/m1');
      input.onDelta('hello');
    },
    async dispose() {},
  };

  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'brg-srv-'));
  const token = 'brg_' + 'a'.repeat(64);
  const running = await startBridgeServer({
    port: 0,
    token,
    configDir: tmpHome,
    pool: new DriverProcessPool([mockDriver]),
  });

  try {
    const addr = running.server.address();
    assert.equal(addr.address, '127.0.0.1');

    // 1. Invalid Host -> 403
    const badHost = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/ping',
      headers: { Host: `evil.example:${running.port}` },
    });
    assert.equal(badHost.status, 403);

    // 2. Unauthorized Origin -> 403
    const badOrigin = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/ping',
      headers: { Host: `127.0.0.1:${running.port}`, Origin: 'https://evil.com' },
    });
    assert.equal(badOrigin.status, 403);

    // 3. PNA preflight for production site origin -> 204 + PNA header, never '*'
    const pna = await rawHttpRequest(running.port, {
      method: 'OPTIONS',
      path: '/v1/stream',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Origin: 'https://exhan.dpdns.org',
        'Access-Control-Request-Private-Network': 'true',
      },
    });
    assert.equal(pna.status, 204);
    assert.equal(pna.headers['access-control-allow-origin'], 'https://exhan.dpdns.org');
    assert.equal(pna.headers['access-control-allow-private-network'], 'true');

    // 4. Public /v1/ping -> 200 without Authorization
    const ping = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/ping',
      headers: { Host: `127.0.0.1:${running.port}`, Origin: 'https://exhan.dpdns.org' },
    });
    assert.equal(ping.status, 200);
    const pingJson = JSON.parse(ping.body);
    assert.equal(pingJson.ok, true);
    assert.equal(pingJson.name, 'interview-study-bridge');

    // 5. Protected routes require exact Bearer token
    const unauth = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/providers',
      headers: { Host: `127.0.0.1:${running.port}` },
    });
    assert.equal(unauth.status, 401);

    const wrongTok = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/providers',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: 'Bearer wrong',
      },
    });
    assert.equal(wrongTok.status, 401);

    const okProv = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/providers',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
      },
    });
    assert.equal(okProv.status, 200);
    const provJson = JSON.parse(okProv.body);
    assert.equal(provJson.providers[0].status, 'ready');

    // 6. Tunnel Host allowlist allows /v1/ping & /v1/providers, but REJECTS management routes (/v1/relay/*, /v1/tools/*)
    running.allowHost('https://demo-bridge.trycloudflare.com');
    const allowedTunnel = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/ping',
      headers: { Host: 'demo-bridge.trycloudflare.com', Origin: 'https://exhan.dpdns.org' },
    });
    assert.equal(allowedTunnel.status, 200);

    const blockedRelayMgmt = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/relay/status',
      headers: {
        Host: 'demo-bridge.trycloudflare.com',
        Authorization: `Bearer ${token}`,
      },
    });
    assert.equal(blockedRelayMgmt.status, 403);

    const blockedToolsMgmt = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/tools/login',
      headers: {
        Host: 'demo-bridge.trycloudflare.com',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ provider: 'codex' }),
    });
    assert.equal(blockedToolsMgmt.status, 403);

    // Loopback relay status -> 200
    const relaySt = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/relay/status',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
      },
    });
    assert.equal(relaySt.status, 200);
    assert.equal(JSON.parse(relaySt.body).configured, false);

    const pairUrl = buildMobilePairingUrl('https://demo-bridge.trycloudflare.com', token);
    assert.match(pairUrl, /^https:\/\/exhan\.dpdns\.org\/ai\/local-bridge#pair=/);
    const localPairUrl = buildLocalPairingUrl(running.port, token);
    assert.match(localPairUrl, /^https:\/\/exhan\.dpdns\.org\/ai\/local-bridge#pair=/);
    const qr = renderPairingQr(pairUrl);
    assert.equal(qr.length > 50, true);
  } finally {
    await running.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('BridgeRelayClient forwards providers RPC and NDJSON streams over WebSocket', async () => {
  const wsSrv = createMinimalWsServer();
  const wsPort = await wsSrv.listen();
  const pool = new DriverProcessPool([
    {
      id: 'codex',
      name: 'Mock Codex',
      async detect() {
        return { id: 'codex', name: 'Mock Codex', status: 'ready', defaultModel: 'gpt-5', models: [{ id: 'gpt-5', label: 'GPT-5' }] };
      },
      async streamTurn(input) {
        input.onModel('local:codex/gpt-5');
        input.onThink('thinking...');
        input.onDelta('answer chunk');
      },
      async dispose() {},
    },
  ]);

  const relay = new BridgeRelayClient(pool);
  try {
    relay.connect({
      relayUrl: `ws://127.0.0.1:${wsPort}/api/bridge-relay/ws`,
      relaySecret: 'rly_' + 'b'.repeat(64),
      roomKey: 'user:test',
    });

    for (let i = 0; i < 30 && !relay.getStatus().connected; i++) {
      await new Promise(r => setTimeout(r, 50));
    }
    assert.equal(relay.getStatus().connected, true);

    wsSrv.sendText(JSON.stringify({ id: 'rpc1', op: 'providers' }));
    wsSrv.sendText(
      JSON.stringify({
        id: 'st1',
        op: 'stream',
        payload: {
          provider: 'codex',
          system: 'sys',
          messages: [{ role: 'user', content: 'hi' }],
        },
      }),
    );

    for (let i = 0; i < 40 && wsSrv.receivedFrames.length < 5; i++) {
      await new Promise(r => setTimeout(r, 50));
    }

    const parsed = wsSrv.receivedFrames.map(s => JSON.parse(s));
    const rpcReply = parsed.find(f => f.id === 'rpc1' && f.t === 'result');
    assert.ok(rpcReply);
    assert.equal(rpcReply.status, 200);
    assert.equal(rpcReply.data.providers[0].id, 'codex');

    const streamEvents = parsed.filter(f => f.id === 'st1');
    assert.ok(streamEvents.some(f => f.t === 'ndjson' && f.event?.t === 'delta' && f.event?.text === 'answer chunk'));
    assert.ok(streamEvents.some(f => f.t === 'stream_end'));

    // Idempotent reconnect: calling connect() with the exact same room/secret keeps the live socket intact
    const countBefore = wsSrv.receivedFrames.length;
    relay.connect({
      relayUrl: `ws://127.0.0.1:${wsPort}/api/bridge-relay/ws`,
      relaySecret: 'rly_' + 'b'.repeat(64),
      roomKey: 'user:test',
    });
    assert.equal(relay.getStatus().connected, true);
    wsSrv.sendText(JSON.stringify({ id: 'rpc2', op: 'providers' }));
    for (let i = 0; i < 20 && wsSrv.receivedFrames.length <= countBefore; i++) {
      await new Promise(r => setTimeout(r, 30));
    }
    assert.ok(wsSrv.receivedFrames.some(s => JSON.parse(s).id === 'rpc2'));
  } finally {
    relay.disconnect();
    await pool.disposeAll();
    await wsSrv.close();
  }
});

test('proxy config and login status/input routes enforce loopback-only access and persist proxyUrl', async () => {
  const mockDriver = {
    id: 'antigravity',
    name: 'Mock AGY',
    async detect() {
      return { id: 'antigravity', name: 'Mock AGY', status: 'auth_required', models: [] };
    },
    async streamTurn() {},
    async dispose() {},
  };
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'brg-prx-'));
  const token = 'brg_' + 'c'.repeat(64);
  const running = await startBridgeServer({
    port: 0,
    token,
    configDir: tmpHome,
    pool: new DriverProcessPool([mockDriver]),
  });

  try {
    running.allowHost('https://tunnel-proxy-test.trycloudflare.com');

    // Tunnel host cannot read/modify proxy config or submit login input
    const blockedProxy = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/config/proxy',
      headers: { Host: 'tunnel-proxy-test.trycloudflare.com', Authorization: `Bearer ${token}` },
    });
    assert.equal(blockedProxy.status, 403);

    const blockedLoginInput = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/tools/login/input',
      headers: {
        Host: 'tunnel-proxy-test.trycloudflare.com',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ provider: 'antigravity', code: '123456' }),
    });
    assert.equal(blockedLoginInput.status, 403);

    // Loopback can save proxyUrl and persist it
    const saveRes = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/config/proxy',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ proxyUrl: '127.0.0.1:7897' }),
    });
    assert.equal(saveRes.status, 200);
    const savedJson = JSON.parse(saveRes.body);
    assert.equal(savedJson.ok, true);
    assert.equal(savedJson.configuredProxy, 'http://127.0.0.1:7897');
    assert.equal(savedJson.effectiveProxy, 'http://127.0.0.1:7897');
    assert.equal(savedJson.source, 'manual');

    // Invalid proxy scheme rejected
    const badProxy = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/config/proxy',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ proxyUrl: 'ftp://127.0.0.1:21' }),
    });
    assert.equal(badProxy.status, 400);

    // Clear proxy
    const clearRes = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/config/proxy',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ proxyUrl: '' }),
    });
    assert.equal(clearRes.status, 200);
    assert.equal(JSON.parse(clearRes.body).configuredProxy, '');

    // Login status & input on loopback when no session active
    const stRes = await rawHttpRequest(running.port, {
      method: 'GET',
      path: '/v1/tools/login/status?provider=antigravity',
      headers: { Host: `127.0.0.1:${running.port}`, Authorization: `Bearer ${token}` },
    });
    assert.equal(stRes.status, 200);
    assert.equal(JSON.parse(stRes.body).active, false);

    const emptyCode = await rawHttpRequest(running.port, {
      method: 'POST',
      path: '/v1/tools/login/input',
      headers: {
        Host: `127.0.0.1:${running.port}`,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ provider: 'antigravity', code: '   ' }),
    });
    assert.equal(emptyCode.status, 400);
  } finally {
    await running.close();
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('proxyFetch and createProxiedWebSocket work through an HTTP CONNECT proxy without TUN', async () => {
  // Upstream HTTP + WS target server
  const wsSrv = createMinimalWsServer();
  const wsPort = await wsSrv.listen();
  const httpTarget = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, path: req.url }));
  });
  await new Promise(resolve => httpTarget.listen(0, '127.0.0.1', resolve));
  const httpPort = httpTarget.address().port;

  // Minimal HTTP CONNECT proxy server
  let connectCount = 0;
  let plainForwardCount = 0;
  const proxyServer = http.createServer((req, res) => {
    plainForwardCount += 1;
    const u = new URL(req.url);
    const upReq = http.request(
      { host: '127.0.0.1', port: Number(u.port), path: u.pathname + u.search, method: req.method, headers: req.headers },
      upRes => {
        res.writeHead(upRes.statusCode || 200, upRes.headers);
        upRes.pipe(res);
      },
    );
    req.pipe(upReq);
  });
  proxyServer.on('connect', (req, clientSocket, head) => {
    connectCount += 1;
    const [, portStr] = String(req.url).split(':');
    const up = net.connect(Number(portStr), '127.0.0.1', () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head && head.length) up.write(head);
      up.pipe(clientSocket);
      clientSocket.pipe(up);
    });
    up.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => up.destroy());
  });
  await new Promise(resolve => proxyServer.listen(0, '127.0.0.1', resolve));
  const proxyPort = proxyServer.address().port;

  try {
    // Use non-loopback hostname so proxy isn't bypassed; our mock proxy maps it straight to 127.0.0.1
    const proxyEnv = { httpProxy: `http://127.0.0.1:${proxyPort}`, httpsProxy: `http://127.0.0.1:${proxyPort}` };

    const fetchRes = await proxyFetch(`http://mock-upstream.test:${httpPort}/hello`, {}, { proxyEnv });
    assert.equal(fetchRes.status, 200);
    const data = await fetchRes.json();
    assert.deepEqual(data, { ok: true, path: '/hello' });
    assert.equal(plainForwardCount, 1);

    const ws = createProxiedWebSocket(`ws://mock-ws.test:${wsPort}/api/bridge-relay/ws`, proxyEnv);
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('proxied ws open timeout')), 5000);
      ws.addEventListener('open', () => {
        clearTimeout(t);
        resolve();
      });
      ws.addEventListener('error', err => {
        clearTimeout(t);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });

    const receivedOnClient = [];
    ws.addEventListener('message', ev => receivedOnClient.push(ev.data));
    ws.send('hello-via-connect');
    for (let i = 0; i < 30 && wsSrv.receivedFrames.length === 0; i++) {
      await new Promise(r => setTimeout(r, 30));
    }
    assert.equal(wsSrv.receivedFrames[0], 'hello-via-connect');

    wsSrv.sendText('reply-via-connect');
    for (let i = 0; i < 30 && receivedOnClient.length === 0; i++) {
      await new Promise(r => setTimeout(r, 30));
    }
    assert.equal(receivedOnClient[0], 'reply-via-connect');
    assert.equal(connectCount >= 1, true);
    ws.close();
  } finally {
    await wsSrv.close();
    await new Promise(resolve => httpTarget.close(() => resolve()));
    await new Promise(resolve => proxyServer.close(() => resolve()));
  }
});
