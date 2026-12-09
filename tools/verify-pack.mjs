import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const destination = mkdtempSync(join(tmpdir(), 'reachy-mini-pack-'));
const required = [
  'package.json',
  'dist/index.js',
  'dist/platform.js',
  'dist/config.js',
  'dist/client.js',
  'dist/camera.js',
  'dist/video.js',
  'config.schema.json',
  'homebridge-ui/server.js',
  'homebridge-ui/public/index.html',
  'homebridge-ui/public/settings.js',
  'README.md',
  'README.fr.md',
  'CHANGELOG.md',
  'LICENSE',
  'assets/icon.png',
];

try {
  execFileSync('npm', ['pack', '--cache', join(destination, 'cache'), '--pack-destination', destination], { stdio: 'inherit' });
  const archives = readdirSync(destination).filter(file => file.endsWith('.tgz'));
  if (archives.length !== 1) {
    throw new Error(`Expected one npm archive, found ${archives.length}.`);
  }
  const output = execFileSync('tar', ['-tzf', join(destination, archives[0])], { encoding: 'utf8' });
  const entries = output.trim().split('\n');
  const expected = new Set(required.map(file => `package/${file}`));
  const missing = [...expected].filter(file => !entries.includes(file));
  const unexpected = entries.filter(file => !expected.has(file));
  if (missing.length || unexpected.length) {
    throw new Error(`Unexpected archive contents. Missing: ${missing.join(', ') || 'none'}. Extra: ${unexpected.join(', ') || 'none'}.`);
  }
  console.log(`Verified ${entries.length} files in the npm archive.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  rmSync(destination, { recursive: true, force: true });
}
