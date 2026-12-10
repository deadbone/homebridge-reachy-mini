const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { Response } = globalThis;
const register = require('../dist/index.js');
const { ReachyMiniPlatform } = require('../dist/platform.js');
const { ReachyCamera } = require('../dist/camera.js');

const wireless = { id: 'desk', name: 'Desk Reachy', host: 'reachy-mini.local' };
const lite = { id: 'studio', name: 'Studio Reachy', host: '127.0.0.1' };

async function mockHomebridge() {
  const hap = await import('@homebridge/hap-nodejs');
  const api = new EventEmitter();
  const accessories = new Map();
  const external = new Map();
  const log = { info() {}, warn() {}, error() {} };
  Object.assign(api, {
    hap,
    platformAccessory: class extends hap.Accessory { context = {}; },
    registerPlatformAccessories(packageName, alias, items) {
      assert.equal(packageName, 'homebridge-reachy-mini');
      assert.equal(alias, 'ReachyMini');
      for (const item of items) {
        accessories.set(item.UUID, item);
      }
    },
    unregisterPlatformAccessories(packageName, alias, items) {
      assert.equal(packageName, 'homebridge-reachy-mini');
      assert.equal(alias, 'ReachyMini');
      for (const item of items) {
        accessories.delete(item.UUID);
      }
    },
    updatePlatformAccessories(items) {
      for (const item of items) {
        assert.equal(accessories.get(item.UUID), item);
      }
    },
    publishExternalAccessories(packageName, items) {
      assert.equal(packageName, 'homebridge-reachy-mini');
      for (const item of items) external.set(item.UUID, item);
    },
  });
  return { api, hap, log, accessories, external };
}

test('registers a dynamic platform and makes no requests when unconfigured', async t => {
  const { api, accessories, log } = await mockHomebridge();
  api.registerPlatform = t.mock.fn();
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unconfigured'); });
  register(api);
  assert.deepEqual(api.registerPlatform.mock.calls[0].arguments, ['homebridge-reachy-mini', 'ReachyMini', ReachyMiniPlatform]);
  new ReachyMiniPlatform(log, { platform: 'ReachyMini' }, api);
  api.emit('didFinishLaunching');
  api.emit('shutdown');
  assert.equal(accessories.size, 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test('two robots are independent and cached accessories retain their UUID when renamed', async t => {
  const { api, hap, accessories, log } = await mockHomebridge();
  t.after(() => api.emit('shutdown'));
  const state = new Map([['reachy-mini.local', 'disabled'], ['127.0.0.1', 'disabled']]);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push(`${url.hostname} ${options.method} ${url.pathname}`);
    switch (url.pathname) {
      case '/api/daemon/status':
        return Response.json({
          type: 'daemon_status', state: 'running', wireless_version: url.hostname === 'reachy-mini.local',
          backend_status: { motor_control_mode: state.get(url.hostname) },
        });
      case '/api/daemon/robot-app-lock-status':
        return Response.json({ state: 'free' });
      case '/api/move/running':
        return Response.json([]);
      case '/api/motors/set_mode/enabled':
        state.set(url.hostname, 'enabled');
        return Response.json({ status: 'motors changed to enabled mode' });
      case '/api/move/play/wake_up':
        assert.equal(state.get(url.hostname), 'enabled');
        return Response.json({ uuid: 'wake-id' });
      default:
        return new Response(null, { status: 404 });
    }
  });
  new ReachyMiniPlatform(log, { robots: [wireless, lite] }, api);
  api.emit('didFinishLaunching');
  assert.equal(accessories.size, 2);
  const [desk, studio] = accessories.values();
  const deskOn = desk.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  const studioOn = studio.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  assert.equal(await deskOn.handleGetRequest(), false);
  await studioOn.handleSetRequest(true);
  assert.equal(await studioOn.handleGetRequest(), true);
  assert.equal(await deskOn.handleGetRequest(), false);
  assert.deepEqual(requests.filter(request => request.includes('POST')), [
    '127.0.0.1 POST /api/motors/set_mode/enabled',
    '127.0.0.1 POST /api/move/play/wake_up',
  ]);
  api.emit('shutdown');
  api.removeAllListeners();

  const renamed = new ReachyMiniPlatform(log, { robots: [{ ...lite, name: 'Renamed Studio Reachy' }] }, api);
  for (const accessory of accessories.values()) {
    renamed.configureAccessory(accessory);
  }
  api.emit('didFinishLaunching');
  assert.deepEqual([...accessories.keys()], [studio.UUID]);
  assert.equal(accessories.get(studio.UUID).displayName, 'Renamed Studio Reachy');
});

test('shortcuts reset after dispatch and HomeKit reads recover when the daemon reconnects', async t => {
  const { api, hap, accessories, log } = await mockHomebridge();
  t.after(() => api.emit('shutdown'));
  const { setTimeout: delay } = require('node:timers/promises');
  const writes = [];
  let online = true;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!online) {
      throw new Error('Simulated disconnect');
    }
    if (options.method === 'POST') {
      writes.push(url.pathname);
      return Response.json({ uuid: 'move-id' });
    }
    if (url.pathname === '/api/daemon/robot-app-lock-status') {
      return Response.json({ state: 'free' });
    }
    if (url.pathname === '/api/move/running') {
      return Response.json([]);
    }
    return Response.json({ type: 'daemon_status', state: 'running', backend_status: { motor_control_mode: 'enabled' } });
  });
  const config = { robots: [{ ...wireless, moves: [{ name: 'Say hello', move: 'welcoming1' }] }] };
  new ReachyMiniPlatform(log, config, api);
  api.emit('didFinishLaunching');
  const [robot, shortcut] = accessories.values();
  const awake = robot.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  const action = shortcut.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  assert.equal(await awake.handleGetRequest(), true);
  assert.equal(await action.handleGetRequest(), false);
  await action.handleSetRequest(true);
  await action.handleSetRequest(true);
  assert.deepEqual(writes, ['/api/move/play/recorded-move-dataset/pollen-robotics/reachy-mini-emotions-library/welcoming1']);
  await delay(800);
  assert.equal(action.value, false);
  online = false;
  await assert.rejects(awake.handleGetRequest(), error => error === hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
  online = true;
  assert.equal(await awake.handleGetRequest(), true);
});

test('HomeKit keeps the wake switch Off during the confirmed request to go to sleep', async t => {
  const { api, hap, accessories, log } = await mockHomebridge();
  t.after(() => api.emit('shutdown'));
  let mode = 'enabled';
  let sleepRequests = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    switch (url.pathname) {
      case '/api/daemon/status':
        return Response.json({ type: 'daemon_status', state: 'running', backend_status: { motor_control_mode: mode } });
      case '/api/daemon/robot-app-lock-status':
        return Response.json({ state: 'free' });
      case '/api/move/running':
        return Response.json([]);
      case '/api/move/play/goto_sleep':
        sleepRequests++;
        return Response.json({ uuid: 'sleep-id' });
      default:
        return new Response(null, { status: 404 });
    }
  });
  new ReachyMiniPlatform(log, { robots: [wireless] }, api);
  api.emit('didFinishLaunching');
  const [robot] = accessories.values();
  const awake = robot.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  assert.equal(await awake.handleGetRequest(), true);
  await awake.handleSetRequest(false);
  assert.equal(await awake.handleGetRequest(), false);
  assert.equal(awake.value, false);
  assert.equal(sleepRequests, 1);
  mode = 'disabled';
  assert.equal(await awake.handleGetRequest(), false);
  mode = 'enabled';
  assert.equal(await awake.handleGetRequest(), true);
});

test('Silent Mode restores the saved speaker volume after restart and respects an external volume change', async t => {
  const { api, hap, accessories, log } = await mockHomebridge();
  t.after(() => api.emit('shutdown'));
  let volume = 73;
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    switch (url.pathname) {
      case '/api/daemon/status':
        return Response.json({ type: 'daemon_status', state: 'running', backend_status: { motor_control_mode: 'disabled' } });
      case '/api/volume/current':
        return Response.json({ volume });
      case '/api/volume/set':
        assert.equal(options.method, 'POST');
        assert.equal(options.headers['Content-Type'], 'application/json');
        volume = JSON.parse(options.body).volume;
        writes.push(volume);
        return Response.json({ volume });
      default:
        return new Response(null, { status: 404 });
    }
  });
  const config = { robots: [{ ...wireless, silentMode: true }, lite] };
  new ReachyMiniPlatform(log, config, api);
  api.emit('didFinishLaunching');
  assert.equal(accessories.size, 3);
  const silent = [...accessories.values()].find(accessory => accessory.displayName === 'Desk Reachy Silent Mode');
  const mode = silent.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  assert.equal(await mode.handleGetRequest(), false);
  await mode.handleSetRequest(true);
  await mode.handleSetRequest(true);
  assert.equal(await mode.handleGetRequest(), true);
  assert.equal(silent.context.previousSpeakerVolume, 73);

  api.emit('shutdown');
  api.removeAllListeners();
  const restarted = new ReachyMiniPlatform(log, config, api);
  for (const accessory of accessories.values()) {
    restarted.configureAccessory(accessory);
  }
  api.emit('didFinishLaunching');
  assert.equal(await mode.handleGetRequest(), true);
  await mode.handleSetRequest(false);
  assert.equal(volume, 73);
  assert.equal(silent.context.previousSpeakerVolume, undefined);

  await mode.handleSetRequest(true);
  volume = 41;
  assert.equal(await mode.handleGetRequest(), false);
  await mode.handleSetRequest(false);
  assert.equal(volume, 41);
  assert.deepEqual(writes, [0, 73, 0]);
});

test('only configured cameras publish a video switch that enables video when turned on', async t => {
  const { api, hap, accessories, external, log } = await mockHomebridge();
  const setVideoBlocked = t.mock.method(ReachyCamera.prototype, 'setVideoBlocked');
  t.after(() => api.emit('shutdown'));
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.pathname, '/api/daemon/status');
    assert.equal(options.method, 'GET');
    return Response.json({ type: 'daemon_status', state: 'running', backend_status: { motor_control_mode: 'disabled' } });
  });
  new ReachyMiniPlatform(log, { robots: [wireless, { ...lite, camera: true }] }, api);
  api.emit('didFinishLaunching');
  assert.equal(accessories.size, 3);
  const videoSwitches = [...accessories.values()].filter(item => item.displayName.endsWith(' Camera Video'));
  assert.equal(videoSwitches.length, 1);
  const [videoSwitch] = videoSwitches;
  assert.equal(videoSwitch.displayName, 'Studio Reachy Camera Video');
  const toggle = videoSwitch.getService(hap.Service.Switch).getCharacteristic(hap.Characteristic.On);
  assert.equal(await toggle.handleGetRequest(), false);
  await toggle.handleSetRequest(true);
  assert.equal(videoSwitch.context.videoEnabled, true);
  assert.equal(await toggle.handleGetRequest(), true);
  await toggle.handleSetRequest(false);
  assert.equal(await toggle.handleGetRequest(), false);
  assert.deepEqual(setVideoBlocked.mock.calls.map(call => call.arguments[0]), [true, false, true]);
  const [camera] = [...external.values()];
  assert.equal(external.size, 1);
  assert.equal(camera.displayName, 'Studio Reachy Camera');
  assert.ok(camera.getService(hap.Service.CameraRTPStreamManagement));
  assert.equal(fetch.mock.callCount(), 2);
});
