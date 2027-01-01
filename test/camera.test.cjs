const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ReachyCamera } = require('../dist/camera.js');
const { ReachyVideo } = require('../dist/video.js');
const { Buffer } = require('node:buffer');

test('camera ICE has no external server and malformed signalling stays out of errors', async t => {
  const { WebSocket, EventTarget, MessageEvent } = globalThis;
  globalThis.WebSocket = class extends EventTarget { close() {} };
  t.after(() => { globalThis.WebSocket = WebSocket; });
  const video = new ReachyVideo('http://127.0.0.1');
  t.after(() => video.stop());
  const failure = new Promise(resolve => video.subscribe(() => {}, resolve));
  const { pc, socket } = video.peer;
  const { receiver } = pc.addTransceiver('video', { direction: 'recvonly' });
  assert.deepEqual(receiver.dtlsTransport.iceTransport.connection.stunServers, []);
  socket.dispatchEvent(new MessageEvent('message', { data: 'fakeSecret=123' }));
  const error = await failure;
  assert.match(error.message, /signalling/);
  assert.doesNotMatch(error.message, /fakeSecret/);
});

test('a stopped camera discards an outstanding status reply before starting the encoder', async t => {
  const hap = await import('@homebridge/hap-nodejs');
  const camera = new ReachyCamera({ hap }, { debug() {} }, { readStatus: async () => ({ awake: true }) },
    'Reachy', 'http://127.0.0.1', 'unavailable-ffmpeg');
  t.after(() => camera.close());
  const subscribe = t.mock.method(ReachyVideo.prototype, 'subscribe', () => () => {});
  const result = new Promise(resolve => camera.handleSnapshotRequest({ width: 320, height: 180 }, resolve));
  camera.stop();
  assert.match((await result).message, /unavailable/);
  assert.equal(subscribe.mock.callCount(), 0);
});

test('blocking video rejects new requests and cancels a snapshot waiting for robot status', async t => {
  const hap = await import('@homebridge/hap-nodejs');
  let releaseStatus;
  const pendingStatus = new Promise(resolve => { releaseStatus = resolve; });
  const readStatus = t.mock.fn(() => pendingStatus);
  const camera = new ReachyCamera({ hap }, { debug() {}, warn() {} }, { readStatus }, 'Reachy', 'http://127.0.0.1', 'unavailable-ffmpeg');
  t.after(() => camera.close());
  const snapshot = () => new Promise((resolve, reject) => {
    camera.handleSnapshotRequest({ width: 320, height: 180 }, (error, image) => error ? reject(error) : resolve(image));
  });
  const inFlight = snapshot();
  camera.setVideoBlocked(true);
  await assert.rejects(snapshot(), /camera video is blocked/);
  const prepare = t.mock.fn();
  camera.prepareStream({}, prepare);
  assert.match(prepare.mock.calls[0].arguments[0].message, /camera video is blocked/);
  camera.setVideoBlocked(false);
  releaseStatus({ awake: true });
  await assert.rejects(inFlight, /camera video was blocked/);
  assert.equal(readStatus.mock.callCount(), 1);
});

test('the camera exposes two HomeKit video streaming services', async t => {
  const hap = await import('@homebridge/hap-nodejs');
  const camera = new ReachyCamera({ hap }, { warn() {} }, {}, 'Reachy', 'http://127.0.0.1', 'unavailable-ffmpeg');
  t.after(() => camera.close());

  const accessory = new hap.Accessory('Reachy', hap.uuid.generate('reachy-camera-test'));
  accessory.configureController(camera.controller);

  const streams = accessory.services.filter(service => service.UUID === hap.Service.CameraRTPStreamManagement.UUID);
  assert.equal(streams.length, 2);
});

test('a camera snapshot from a sleeping Reachy Mini fails without waking the robot', async t => {
  const hap = await import('@homebridge/hap-nodejs');
  const readStatus = t.mock.fn(async () => ({ awake: false }));
  const debug = t.mock.fn();
  const camera = new ReachyCamera({ hap }, { debug, warn() {} }, { readStatus }, 'Reachy', 'http://127.0.0.1', 'unavailable-ffmpeg');
  t.after(() => camera.close());
  const snapshot = new Promise((resolve, reject) => {
    camera.handleSnapshotRequest({ width: 320, height: 180 }, (error, image) => error ? reject(error) : resolve(image));
  });
  await assert.rejects(snapshot, /Wake the Reachy Mini/);
  assert.match(debug.mock.calls[0].arguments[0], /Camera snapshot failed: Wake the Reachy Mini/);
  assert.equal(readStatus.mock.callCount(), 1);
});

test('the camera rejects missing session keys and unprepared starts before opening video', async t => {
  const hap = await import('@homebridge/hap-nodejs');
  const readStatus = t.mock.fn();
  const debug = t.mock.fn();
  const camera = new ReachyCamera({ hap }, { debug, warn() {} }, { readStatus }, 'Reachy', 'http://127.0.0.1', 'unavailable-ffmpeg');
  t.after(() => camera.close());
  const sessionID = 'camera-session';
  const prepare = t.mock.fn();
  camera.prepareStream({ sessionID, targetAddress: '127.0.0.1', video: { srtpCryptoSuite: hap.SRTPCryptoSuites.NONE } }, prepare);
  assert.match(prepare.mock.calls[0].arguments[0].message, /secure video stream/);

  for (const video of [undefined, { srtpCryptoSuite: hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80 },
    { srtpCryptoSuite: hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80, srtp_key: Buffer.alloc(16) }]) {
    camera.prepareStream({ sessionID, targetAddress: '127.0.0.1', video }, prepare);
    assert.match(prepare.mock.calls.at(-1).arguments[0].message, /secure video stream/);
  }

  const start = t.mock.fn();
  camera.handleStreamRequest({ sessionID, type: hap.StreamRequestTypes.START }, start);
  assert.match(start.mock.calls[0].arguments[0].message, /not prepared/);
  assert.equal(debug.mock.callCount(), 5);
  assert.equal(readStatus.mock.callCount(), 0);
});
