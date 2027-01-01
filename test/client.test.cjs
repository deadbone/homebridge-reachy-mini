const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Response } = globalThis;
const { ReachyClient } = require('../dist/client.js');

const STATUS = '/api/daemon/status';
const LOCK = '/api/daemon/robot-app-lock-status';
const RUNNING = '/api/move/running';
const ENABLE = '/api/motors/set_mode/enabled';
const WAKE = '/api/move/play/wake_up';
const SLEEP = '/api/move/play/goto_sleep';
const MOVE = '/api/move/play/recorded-move-dataset/pollen-robotics/reachy-mini-emotions-library/welcoming1';
const APP = '/api/apps/start-app/conversation/no-evict';

test('daemon failures never echo response fragments or raw transport errors', async () => {
  for (const transport of [
    async () => new Response('fakeSecret=123'),
    async () => { throw new Error('fakeSecret=123', { cause: new Error('fakeSecret=456') }); },
  ]) {
    const client = new ReachyClient('http://127.0.0.1', transport);
    await assert.rejects(client.readStatus(), error => {
      assert.match(error.message, /GET .*status failed/);
      assert.doesNotMatch(error.message, /fakeSecret/);
      return true;
    });
  }
});

function daemon(initial = {}) {
  const state = { mode: 'disabled', wireless: true, lock: 'free', moves: [], enableStatus: 200, wakeStatus: 200, wakeMoves: 0, ...initial };
  const calls = [];
  const client = new ReachyClient('http://reachy-mini.local:8000', async (url, options) => {
    calls.push(`${options.method} ${url.pathname}`);
    assert.equal(url.origin, 'http://reachy-mini.local:8000');
    assert.equal(options.redirect, 'error');
    options.signal.throwIfAborted();
    switch (url.pathname) {
      case STATUS:
        return Response.json({
          type: 'daemon_status', state: 'running', wireless_version: state.wireless,
          backend_status: { motor_control_mode: state.mode }, version: '1.12.0',
        });
      case LOCK:
        return Response.json({ state: state.lock });
      case RUNNING:
        return Response.json(state.moves);
      case ENABLE:
        if (state.enableStatus !== 200) {
          return new Response(null, { status: state.enableStatus });
        }
        state.mode = 'enabled';
        return Response.json({ status: 'motors changed to enabled mode' });
      case WAKE:
        if (state.wakeStatus !== 200) {
          return new Response(null, { status: state.wakeStatus });
        }
        // The real wake endpoint schedules a movement but does not enable the motors.
        if (state.mode === 'enabled') {
          state.wakeMoves += 1;
        }
        return Response.json({ uuid: 'wake-id' });
      case SLEEP:
        if (!state.delayedSleep) {
          state.mode = 'disabled';
        }
        return Response.json({ uuid: 'sleep-id' });
      case MOVE:
        return Response.json({ uuid: 'move-id' });
      case APP:
        return Response.json({ state: 'starting' });
      default:
        return new Response(null, { status: 404 });
    }
  });
  return { client, calls, state };
}

test('reads awake state and hardware model for Wireless and Lite', async () => {
  const wireless = daemon();
  assert.deepEqual(await wireless.client.readStatus(), { awake: false, model: 'Reachy Mini Wireless', version: '1.12.0' });
  const lite = daemon({ wireless: false, mode: 'gravity_compensation' });
  assert.deepEqual(await lite.client.readStatus(), { awake: true, model: 'Reachy Mini Lite', version: '1.12.0' });
});

test('enables the motors before waking, then uses the sleep move to release them', async () => {
  const { client, calls, state } = daemon();
  await client.setAwake(false);
  assert.deepEqual(calls, [`GET ${STATUS}`]);
  await client.setAwake(true);
  assert.equal((await client.readStatus()).awake, true);
  assert.equal(state.wakeMoves, 1);
  await client.setAwake(true);
  await client.setAwake(false);
  assert.equal((await client.readStatus()).awake, false);
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${ENABLE}`, `POST ${WAKE}`, `POST ${SLEEP}`]);
});

test('reports Off until an accepted sleep movement finishes, then follows physical wake-ups again', async () => {
  const { client, calls, state } = daemon({ mode: 'enabled', delayedSleep: true });
  await client.setAwake(false);
  assert.equal((await client.readStatus()).awake, false);
  await client.setAwake(false);
  await assert.rejects(client.setAwake(true), /finish going to sleep/);
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${SLEEP}`]);
  state.mode = 'disabled';
  assert.equal((await client.readStatus()).awake, false);
  state.mode = 'enabled';
  assert.equal((await client.readStatus()).awake, true);
});

test('returns to the daemon state when an accepted sleep movement remains unconfirmed', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000 });
  const { client } = daemon({ mode: 'enabled', delayedSleep: true });
  await client.setAwake(false);
  assert.equal((await client.readStatus()).sleepConfirmation, 'pending');
  t.mock.timers.tick(10_000);
  const status = await client.readStatus();
  assert.equal(status.awake, true);
  assert.equal(status.sleepConfirmation, 'unconfirmed');
  assert.equal((await client.readStatus()).sleepConfirmation, undefined);
});

test('does not request a wake movement when motor activation fails', async () => {
  const { client, calls, state } = daemon({ enableStatus: 409 });
  await assert.rejects(client.setAwake(true), /HTTP 409/);
  assert.equal(state.mode, 'disabled');
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${ENABLE}`]);
});

test('can retry a failed wake movement after the motors were activated', async () => {
  const { client, calls, state } = daemon({ wakeStatus: 503 });
  await assert.rejects(client.setAwake(true), /HTTP 503/);
  assert.equal(state.mode, 'enabled');
  state.wakeStatus = 200;
  await client.setAwake(true);
  assert.equal(state.wakeMoves, 1);
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${ENABLE}`, `POST ${WAKE}`, `POST ${WAKE}`]);
});

test('keeps ongoing apps, remote sessions and trajectories in control', async () => {
  for (const condition of [{ lock: 'remote_session' }, { lock: 'local_app' }, { moves: [{ uuid: 'other' }] }]) {
    const { client, calls } = daemon(condition);
    await assert.rejects(client.setAwake(true), /busy|moving/);
    assert.ok(calls.every(call => call.startsWith('GET')));
  }
});

test('requires an awake robot for animation and uses the no-evict app route', async () => {
  const { client, calls, state } = daemon();
  const shortcut = { kind: 'move', label: 'Say hello', library: 'emotions', move: 'welcoming1' };
  await assert.rejects(client.runShortcut(shortcut), /Wake the robot/);
  state.mode = 'enabled';
  await client.runShortcut(shortcut);
  await client.runShortcut({ kind: 'app', label: 'Talk', app: 'conversation' });
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${MOVE}`, `POST ${APP}`]);
});

test('a rejected write is not retried and releases the command lock', async () => {
  const calls = [];
  const client = new ReachyClient('http://127.0.0.1:8000', async (url, options) => {
    calls.push(`${options.method} ${url.pathname}`);
    if (url.pathname === LOCK) {
      return Response.json({ state: 'free' });
    }
    if (url.pathname === RUNNING) {
      return Response.json([]);
    }
    return new Response(null, { status: 400 });
  });
  const shortcut = { kind: 'app', label: 'Talk', app: 'conversation' };
  const first = client.runShortcut(shortcut);
  await assert.rejects(client.runShortcut(shortcut), /already in progress/);
  await assert.rejects(first, /HTTP 400/);
  await assert.rejects(client.runShortcut(shortcut), /HTTP 400/);
  assert.deepEqual(calls.filter(call => call.startsWith('POST')), [`POST ${APP}`, `POST ${APP}`]);
});

test('reports hardware and API failures without mistaking them for sleep', async () => {
  const { client } = daemon({ mode: 'unsupported' });
  await assert.rejects(client.readStatus(), /valid motor state/);
  const broken = new ReachyClient('http://localhost:8000', async () => new Response('unavailable', { status: 503 }));
  await assert.rejects(broken.readStatus(), /HTTP 503/);
  client.close();
  await assert.rejects(client.readStatus(), /abort/i);
});
