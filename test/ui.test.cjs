const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { test } = require('node:test');

test('the Homebridge UI can test Wireless and Lite hosts without writing to the robot', async t => {
  const child = spawn(process.execPath, ['-e', `
    const assert = require('node:assert/strict');
    globalThis.fetch = async (url, options) => {
      assert.equal(options.method, 'GET');
      assert.equal(url.pathname, '/api/daemon/status');
      if (url.hostname === 'offline.local') {
        throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND offline.local') });
      }
      const wireless = url.hostname === 'reachy-mini.local';
      assert.equal(url.origin, wireless ? 'http://reachy-mini.local:8000' : 'http://127.0.0.1:8100');
      return Response.json({
        type: 'daemon_status', state: 'running', version: '1.16.0', wireless_version: wireless,
        backend_status: { motor_control_mode: 'disabled' },
      });
    };
    require('./homebridge-ui/server.js');
  `], { cwd: resolve(__dirname, '..'), stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  t.after(() => child.kill());
  const readMessage = async () => (await once(child, 'message', { signal: AbortSignal.timeout(5_000) }))[0];
  assert.equal((await readMessage()).action, 'ready');

  let requestId = 0;
  const request = async body => {
    const result = readMessage();
    child.send({ action: 'request', path: '/test-connection', requestId: ++requestId, body });
    const message = await result;
    assert.equal(message.payload.requestId, requestId);
    return message.payload;
  };
  const wireless = await request({ host: 'reachy-mini.local' });
  assert.equal(wireless.success, true);
  assert.deepEqual(wireless.data, { model: 'Reachy Mini Wireless', version: '1.16.0', awake: false });
  const lite = await request({ host: '127.0.0.1', port: 8100 });
  assert.equal(lite.success, true);
  assert.equal(lite.data.model, 'Reachy Mini Lite');
  const invalid = await request({ host: 'https://reachy-mini.local/path' });
  assert.equal(invalid.success, false);
  assert.equal(invalid.data.error.status, 400);
  const unavailable = await request({ host: 'offline.local' });
  assert.equal(unavailable.success, false);
  assert.match(unavailable.data.message, /ENOTFOUND offline\.local/);
});
