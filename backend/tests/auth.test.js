import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { PluginRegistry } from '../core/pluginRegistry.js';
import { CostService } from '../core/costService.js';
import { SseEmitter } from '../core/sseEmitter.js';
import { createLearningService } from '../core/learningCenter.js';

const TEST_PASSWORD = 'cloudpulse-test-password';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function cookieFrom(response) {
  const cookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  const header = cookies[0] || response.headers.get('set-cookie') || '';
  return header.split(';')[0];
}

async function withApp(run) {
  const previous = process.env.CLOUDPULSE_PASSWORD;
  process.env.CLOUDPULSE_PASSWORD = TEST_PASSWORD;
  const sseEmitter = new SseEmitter({ heartbeatMs: 60_000 });
  const app = await createApp({
    initialDemoMode: true,
    pluginRegistry: new PluginRegistry(),
    costService: new CostService({ ttlSeconds: 3600 }),
    sseEmitter,
    learningService: createLearningService({ env: {} }),
    credentialDetector: async () => ({ detected: false, accountId: null, source: 'test' }),
  });
  const started = await startTestServer(app);
  try {
    await run(started);
  } finally {
    sseEmitter.stopHeartbeat();
    started.server.close();
    if (previous === undefined) delete process.env.CLOUDPULSE_PASSWORD;
    else process.env.CLOUDPULSE_PASSWORD = previous;
  }
}

test('public auth and health routes stay reachable without a session', async () => {
  await withApp(async ({ baseUrl }) => {
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.demoMode, true);

    const session = await fetch(`${baseUrl}/api/session`);
    assert.equal(session.status, 200);
    const sessionBody = await session.json();
    assert.equal(sessionBody.authenticated, false);
    assert.equal(sessionBody.loginConfigured, true);

    const logout = await fetch(`${baseUrl}/api/logout`, { method: 'POST' });
    assert.equal(logout.status, 200);
  });
});

test('unauthenticated dashboard and mutating routes are rejected', async () => {
  await withApp(async ({ baseUrl }) => {
    const dashboard = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(dashboard.status, 401);

    const action = await fetch(`${baseUrl}/api/resources/ec2/i-0a84f3c219b7d401e/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop', region: 'us-east-1' }),
    });
    assert.equal(action.status, 401);

    const mode = await fetch(`${baseUrl}/api/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoMode: true }),
    });
    assert.equal(mode.status, 401);
  });
});

test('valid password creates a session that can read the dashboard', async () => {
  await withApp(async ({ baseUrl }) => {
    const denied = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-password' }),
    });
    assert.equal(denied.status, 401);

    const login = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: TEST_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const cookie = cookieFrom(login);
    assert.match(cookie, /^cloudpulse_session=/);

    const session = await fetch(`${baseUrl}/api/session`, { headers: { cookie } });
    const sessionBody = await session.json();
    assert.equal(sessionBody.authenticated, true);

    const dashboard = await fetch(`${baseUrl}/api/dashboard`, { headers: { cookie } });
    assert.equal(dashboard.status, 200);
    const dashboardBody = await dashboard.json();
    assert.equal(dashboardBody.demoMode, true);
  });
});

test('missing CLOUDPULSE_PASSWORD fails closed', async () => {
  const previous = process.env.CLOUDPULSE_PASSWORD;
  delete process.env.CLOUDPULSE_PASSWORD;
  const sseEmitter = new SseEmitter({ heartbeatMs: 60_000 });
  const app = await createApp({
    initialDemoMode: true,
    pluginRegistry: new PluginRegistry(),
    costService: new CostService({ ttlSeconds: 3600 }),
    sseEmitter,
    learningService: createLearningService({ env: {} }),
    credentialDetector: async () => ({ detected: false, accountId: null, source: 'test' }),
  });
  const started = await startTestServer(app);
  try {
    const health = await fetch(`${started.baseUrl}/api/health`);
    assert.equal(health.status, 200);

    const session = await fetch(`${started.baseUrl}/api/session`);
    const sessionBody = await session.json();
    assert.equal(sessionBody.authenticated, false);
    assert.equal(sessionBody.loginConfigured, false);

    const login = await fetch(`${started.baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'anything' }),
    });
    assert.equal(login.status, 503);

    const dashboard = await fetch(`${started.baseUrl}/api/dashboard`);
    assert.equal(dashboard.status, 401);
  } finally {
    sseEmitter.stopHeartbeat();
    started.server.close();
    if (previous === undefined) delete process.env.CLOUDPULSE_PASSWORD;
    else process.env.CLOUDPULSE_PASSWORD = previous;
  }
});
