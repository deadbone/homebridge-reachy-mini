const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseConfig, shortcutId, PLATFORM_NAME } = require('../dist/config.js');
const schema = require('../config.schema.json');

const wireless = { id: 'desk', name: 'Desk Reachy', host: 'Reachy-Mini.Local' };
const lite = { id: 'studio', name: 'Studio Reachy', host: '127.0.0.1', port: 8100 };

test('uses the same platform schema for Wireless, Lite and IPv6', () => {
  const warnings = [];
  const config = parseConfig({ robots: [wireless, lite, { id: 'ipv6', name: 'IPv6', host: '[::1]' }], pollInterval: 12 }, msg => warnings.push(msg));
  assert.equal(schema.pluginAlias, PLATFORM_NAME);
  assert.equal(schema.pluginType, 'platform');
  assert.equal(config.pollInterval, 12);
  assert.deepEqual(config.robots.map(robot => robot.origin), ['http://reachy-mini.local:8000', 'http://127.0.0.1:8100', 'http://[::1]:8000']);
  assert.deepEqual(warnings, []);
});

test('provides no accessories by default and rejects malformed or duplicated entries', () => {
  const warnings = [];
  const parse = config => parseConfig(config, msg => warnings.push(msg));
  assert.deepEqual(parse(undefined), { robots: [], pollInterval: 5 });
  const result = parse({ robots: [wireless, { ...wireless, id: 'duplicate' }, { ...lite, host: 'https://localhost/path' }, { ...lite, id: 'bad-port', port: 0 }], pollInterval: 1 });
  assert.deepEqual(result.robots.map(robot => robot.id), ['desk']);
  assert.equal(result.pollInterval, 5);
  assert.equal(warnings.length, 4);
});

test('all rows sharing a trimmed ID are inactive, even when one has an invalid host', () => {
  for (const host of ['other.local', 'http://other.local']) {
    const warnings = [];
    const conflict = { ...wireless, id: ' desk ', host };
    const result = parseConfig({ robots: [wireless, lite, conflict] }, message => warnings.push(message));
    assert.deepEqual(result.robots.map(robot => robot.id), ['studio']);
    assert.ok(warnings.some(message => /desk.*duplicate ID/i.test(message)));
  }
});

test('only boolean switch settings are accepted and omitted settings stay optional', () => {
  for (const value of ['true', 'false', 0, 1, null, [], {}]) {
    const warnings = [];
    const { robots } = parseConfig({ robots: [{ ...wireless, silentMode: value, camera: value }, lite] }, message => warnings.push(message));
    assert.equal(warnings.length, 2);
    for (const key of ['silentMode', 'camera']) {
      assert.ok(warnings.some(message => message.includes('desk') && message.includes(key)));
      assert.equal(robots[0][key], false);
    }
  }
});

test('keeps stable action IDs when the Apple Home label changes', () => {
  const warnings = [];
  const result = parseConfig({ robots: [{
    ...wireless,
    moves: [{ name: 'Hello', move: 'welcoming1' }, { name: 'Bonjour', move: 'welcoming1' }, { name: 'Unsafe', move: '../bad' }],
    apps: [{ name: 'Talk to Reachy', app: 'conversation' }],
  }] }, msg => warnings.push(msg));
  assert.deepEqual(result.robots[0].shortcuts.map(shortcutId), ['app:conversation', 'move:emotions:welcoming1']);
  assert.equal(warnings.length, 2);
});
