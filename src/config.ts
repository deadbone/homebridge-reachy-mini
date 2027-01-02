import { isIP } from 'node:net';

export const PLUGIN_NAME = 'homebridge-reachy-mini';
export const PLATFORM_NAME = 'ReachyMini';
export const libraries = {
  emotions: 'pollen-robotics/reachy-mini-emotions-library',
  dances: 'pollen-robotics/reachy-mini-dances-library',
} as const;

export type Library = keyof typeof libraries;
export type Shortcut =
  | { kind: 'app'; label: string; app: string }
  | { kind: 'move'; label: string; library: Library; move: string };

export interface RobotConfig {
  id: string;
  name: string;
  origin: string;
  silentMode: boolean;
  camera: boolean;
  shortcuts: Shortcut[];
}

const identifier = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/u;
const hostname = /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/u;

export function record(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

function nonEmpty(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function robotOrigin(hostValue: unknown, portValue: unknown): string | undefined {
  const host = nonEmpty(hostValue).replace(/^\[([a-fA-F0-9:]+)\]$/u, '$1');
  const port = portValue ?? 8000;
  const version = isIP(host);
  const validHost = version !== 0 || (hostname.test(host) && !/^\d+$/u.test(host));
  if (!validHost || typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65_535) {
    return;
  }
  try {
    return new URL(`http://${version === 6 ? `[${host}]` : host.toLowerCase()}:${port}`).origin;
  } catch {
    return;
  }
}

export function shortcutId(shortcut: Shortcut): string {
  return shortcut.kind === 'app' ? `app:${shortcut.app}` : `move:${shortcut.library}:${shortcut.move}`;
}

function parseShortcuts(robot: Record<string, unknown>, warn: (message: string) => void): Shortcut[] {
  const shortcuts = new Map<string, Shortcut>();
  for (const kind of ['apps', 'moves'] as const) {
    const items = robot[kind];
    if (items === undefined) {
      continue;
    }
    if (!Array.isArray(items)) {
      warn(`${kind} must be an array.`);
      continue;
    }
    for (const [index, raw] of items.entries()) {
      const item = record(raw);
      const label = nonEmpty(item?.name);
      const target = nonEmpty(kind === 'apps' ? item?.app : item?.move);
      const library = item?.library ?? 'emotions';
      if (!label || !identifier.test(target) || (kind === 'moves' && library !== 'emotions' && library !== 'dances')) {
        warn(`${kind}[${index}] has an invalid name, action ID or library.`);
        continue;
      }
      let shortcut: Shortcut;
      if (kind === 'apps') {
        shortcut = { kind: 'app', label, app: target };
      } else if (library === 'emotions' || library === 'dances') {
        shortcut = { kind: 'move', label, library, move: target };
      } else {
        continue;
      }
      const id = shortcutId(shortcut);
      if (shortcuts.has(id)) {
        warn(`Duplicate action ${id}; keeping the first entry.`);
        continue;
      }
      shortcuts.set(id, shortcut);
    }
  }
  return [...shortcuts.values()];
}

export function parseConfig(raw: unknown, warn: (message: string) => void): { robots: RobotConfig[]; pollInterval: number } {
  const config = record(raw);
  const robots: RobotConfig[] = [];
  const interval = config?.pollInterval ?? 5;
  const pollInterval = typeof interval === 'number' && Number.isInteger(interval) && interval >= 5 && interval <= 300 ? interval : 5;
  if (interval !== pollInterval) {
    warn('Polling interval must be between 5 and 300 seconds; using 5 seconds.');
  }
  const configuredRobots = config?.robots;
  if (configuredRobots === undefined) {
    return { robots, pollInterval };
  }
  if (!Array.isArray(configuredRobots)) {
    warn('Robots must be an array.');
    return { robots, pollInterval };
  }
  // A cached UUID can carry video permission. Never let row order choose its robot.
  const idCounts = new Map<string, number>();
  for (const rawRobot of configuredRobots) {
    const id = nonEmpty(record(rawRobot)?.id);
    if (identifier.test(id)) {
      const count = (idCounts.get(id) ?? 0) + 1;
      idCounts.set(id, count);
      if (count === 2) {
        warn(`Robot ${id} has a duplicate ID. All entries with this ID are disabled until corrected.`);
      }
    }
  }
  const origins = new Set<string>();
  for (const [index, rawRobot] of configuredRobots.entries()) {
    const robot = record(rawRobot);
    const id = nonEmpty(robot?.id);
    const name = nonEmpty(robot?.name);
    const origin = robotOrigin(robot?.host, robot?.port);
    if (!robot || !identifier.test(id) || !name || !origin) {
      warn(`Robot ${index + 1} needs a unique ID, name, hostname or IP address, and a valid port.`);
      continue;
    }
    if (idCounts.get(id) !== 1) {
      continue;
    }
    if (origins.has(origin)) {
      warn(`Robot ${id} has a duplicate address. Keeping the first entry.`);
      continue;
    }
    origins.add(origin);
    for (const key of ['silentMode', 'camera'] as const) {
      if (robot[key] !== undefined && typeof robot[key] !== 'boolean') {
        warn(`Robot ${id}: ${key} must be true or false. This option is disabled until corrected.`);
      }
    }
    robots.push({ id, name, origin, silentMode: robot.silentMode === true, camera: robot.camera === true,
      shortcuts: parseShortcuts(robot, message => warn(`${name}: ${message}`)) });
  }
  return { robots, pollInterval };
}
