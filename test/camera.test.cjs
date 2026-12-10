const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ReachyCamera } = require('../dist/camera.js');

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

  const start = t.mock.fn();
  camera.handleStreamRequest({ sessionID, type: hap.StreamRequestTypes.START }, start);
  assert.match(start.mock.calls[0].arguments[0].message, /not prepared/);
  assert.equal(debug.mock.callCount(), 2);
  assert.equal(readStatus.mock.callCount(), 0);
});
