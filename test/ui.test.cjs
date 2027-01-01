const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { test } = require('node:test');

test('the Homebridge UI test wakes the selected robot through the idle-checked command', async t => {
  const child = spawn(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    const modes = new Map();
    const woken = new Set();
    globalThis.fetch = async (url, options) => {
      if (url.hostname === 'offline.local') {
        throw new TypeError('fetch failed', { cause: Object.assign(new Error('DNS failed'), { code: 'ENOTFOUND' }) });
      }
      assert.equal(url.port, url.hostname === '127.0.0.1' ? '8100' : '8000');
      const mode = modes.get(url.origin) ?? 'disabled';
      switch (url.pathname) {
        case '/api/daemon/status':
          assert.equal(options.method, 'GET');
          if (mode === 'enabled') assert.ok(woken.has(url.origin));
          return Response.json({
            type: 'daemon_status', state: 'running', version: '1.16.0', wireless_version: url.hostname !== '127.0.0.1',
            backend_status: { motor_control_mode: mode },
          });
        case '/api/daemon/robot-app-lock-status':
          assert.equal(options.method, 'GET');
          return Response.json({ state: url.hostname === 'busy.local' ? 'local_app' : 'free' });
        case '/api/move/running':
          assert.equal(options.method, 'GET');
          return Response.json([]);
        case '/api/motors/set_mode/enabled':
          assert.equal(options.method, 'POST');
          assert.equal(mode, 'disabled');
          modes.set(url.origin, 'enabled');
          return Response.json({});
        case '/api/move/play/wake_up':
          assert.equal(options.method, 'POST');
          assert.equal(mode, 'enabled');
          assert.ok(!woken.has(url.origin));
          woken.add(url.origin);
          return Response.json({ uuid: 'wake-id' });
        default:
          throw new Error('Unexpected route ' + url.pathname);
      }
    };
    require('./homebridge-ui/server.js');
  `], { cwd: resolve(__dirname, '..'), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  t.after(() => child.kill());
  const readMessage = async () => (await once(child, 'message', { signal: AbortSignal.timeout(5_000) }))[0];
  assert.equal((await readMessage()).action, 'ready');

  let requestId = 0;
  const request = async body => {
    const result = readMessage();
    child.send({ action: 'request', path: '/test-and-wake', requestId: ++requestId, body });
    const message = await result;
    assert.equal(message.payload.requestId, requestId);
    return message.payload;
  };
  const wireless = await request({ host: 'reachy-mini.local' });
  assert.equal(wireless.success, true);
  assert.deepEqual(wireless.data, { model: 'Reachy Mini Wireless', version: '1.16.0', awake: true });
  assert.equal((await request({ host: 'reachy-mini.local' })).success, true);
  const lite = await request({ host: '127.0.0.1', port: 8100 });
  assert.equal(lite.success, true);
  assert.equal(lite.data.model, 'Reachy Mini Lite');
  assert.equal(lite.data.awake, true);
  const busy = await request({ host: 'busy.local' });
  assert.equal(busy.success, false);
  assert.match(busy.data.message, /busy/);
  const invalid = await request({ host: 'https://reachy-mini.local/path' });
  assert.equal(invalid.success, false);
  assert.equal(invalid.data.error.status, 400);
  const unavailable = await request({ host: 'offline.local' });
  assert.equal(unavailable.success, false);
  assert.match(unavailable.data.message, /ENOTFOUND offline\.local/);
});
