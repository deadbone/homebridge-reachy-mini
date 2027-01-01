import { libraries, record, type Shortcut } from './config.js';

export interface RobotStatus {
  awake: boolean;
  model: string;
  version?: string;
  sleepConfirmation?: 'pending' | 'unconfirmed';
}

const statusPath = '/api/daemon/status';
const lockPath = '/api/daemon/robot-app-lock-status';
const runningMovesPath = '/api/move/running';
const sleepConfirmationTimeout = 10_000;

export class ReachyClient {
  private readonly shutdown = new AbortController();
  private commandInProgress = false;
  private wakeMovementPending = false;
  private sleepDeadline?: number;

  constructor(private readonly origin: string, private readonly transport: typeof fetch = fetch) {}

  close(): void {
    this.shutdown.abort();
  }

  async readStatus(signal?: AbortSignal): Promise<RobotStatus> {
    const status = await this.fetchStatus(signal);
    const sleepConfirmation = this.sleepConfirmation(status);
    return sleepConfirmation ? { ...status, awake: sleepConfirmation === 'unconfirmed', sleepConfirmation } : status;
  }

  async readVolume(signal?: AbortSignal): Promise<number> {
    const response = record(await this.request('GET', '/api/volume/current', signal));
    const volume = response?.volume;
    if (typeof volume !== 'number' || !Number.isInteger(volume) || volume < 0 || volume > 100) {
      throw new Error('The Reachy Mini did not report a valid speaker volume.');
    }
    return volume;
  }

  async setVolume(volume: number): Promise<void> {
    const response = record(await this.request('POST', '/api/volume/set', undefined, { volume }));
    if (response?.volume !== volume) {
      throw new Error('The Reachy Mini did not confirm the speaker volume.');
    }
  }

  async setAwake(awake: boolean): Promise<void> {
    await this.command(async signal => {
      const status = await this.fetchStatus(signal);
      if (this.sleepConfirmation(status) === 'pending') {
        if (awake) {
          throw new Error('Wait for the Reachy Mini to finish going to sleep before waking it.');
        }
        return;
      }
      if (status.awake === awake && !(awake && this.wakeMovementPending)) {
        this.wakeMovementPending = false;
        return;
      }
      await this.requireIdle(signal);
      if (awake && !status.awake) {
        // The firmware's REST wake route plays the trajectory with the current motor mode.
        // Keep wake retryable if activation succeeds but the trajectory cannot be dispatched.
        this.wakeMovementPending = true;
        await this.request('POST', '/api/motors/set_mode/enabled', signal);
      }
      await this.sendMove(awake ? '/api/move/play/wake_up' : '/api/move/play/goto_sleep', signal);
      this.wakeMovementPending = false;
      if (!awake) {
        // The daemon acknowledges the trajectory before it disables the motors.
        this.sleepDeadline = Date.now() + sleepConfirmationTimeout;
      }
    });
  }

  async runShortcut(shortcut: Shortcut): Promise<void> {
    await this.command(async signal => {
      if (shortcut.kind === 'app') {
        await this.requireIdle(signal);
        // The daemon checks the managed slot atomically, including WebRTC sessions.
        await this.request('POST', `/api/apps/start-app/${encodeURIComponent(shortcut.app)}/no-evict`, signal);
        return;
      }
      if (!(await this.fetchStatus(signal)).awake) {
        throw new Error('Wake the robot before playing an animation.');
      }
      await this.requireIdle(signal);
      const dataset = libraries[shortcut.library];
      await this.sendMove(`/api/move/play/recorded-move-dataset/${dataset}/${encodeURIComponent(shortcut.move)}`, signal);
    });
  }

  private async fetchStatus(signal?: AbortSignal): Promise<RobotStatus> {
    const data = record(await this.request('GET', statusPath, signal));
    const backend = record(data?.backend_status);
    const mode = backend?.motor_control_mode;
    if (data?.type !== 'daemon_status' || data.state !== 'running' || backend?.ready === false || backend?.error) {
      throw new Error('The Reachy Mini daemon or robot hardware is unavailable.');
    }
    if (mode !== 'enabled' && mode !== 'disabled' && mode !== 'gravity_compensation') {
      throw new Error('The daemon did not report a valid motor state.');
    }
    const model = data.wireless_version === true ? 'Reachy Mini Wireless' : data.wireless_version === false ? 'Reachy Mini Lite' : 'Reachy Mini';
    return { awake: mode !== 'disabled', model, version: typeof data.version === 'string' ? data.version : undefined };
  }

  private sleepConfirmation(status: RobotStatus): RobotStatus['sleepConfirmation'] {
    if (this.sleepDeadline === undefined) {
      return;
    }
    if (status.awake && Date.now() < this.sleepDeadline) {
      return 'pending';
    }
    this.sleepDeadline = undefined;
    return status.awake ? 'unconfirmed' : undefined;
  }

  private async command(action: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (this.commandInProgress) {
      throw new Error('A Homebridge command is already in progress for this robot.');
    }
    this.commandInProgress = true;
    try {
      await action(AbortSignal.timeout(7_500));
    } finally {
      this.commandInProgress = false;
    }
  }

  private async requireIdle(signal: AbortSignal): Promise<void> {
    const [lock, moves] = await Promise.all([
      this.request('GET', lockPath, signal),
      this.request('GET', runningMovesPath, signal),
    ]);
    if (record(lock)?.state !== 'free') {
      throw new Error('The robot is busy or its app slot is unavailable.');
    }
    if (!Array.isArray(moves) || moves.length > 0) {
      throw new Error('The robot is moving or its movement state is unavailable.');
    }
  }

  private async sendMove(path: string, signal: AbortSignal): Promise<void> {
    const data = record(await this.request('POST', path, signal));
    if (typeof data?.uuid !== 'string' || !data.uuid) {
      throw new Error('The daemon did not acknowledge the movement.');
    }
  }

  private async request(method: 'GET' | 'POST', path: string, signal?: AbortSignal, body?: { volume: number }): Promise<unknown> {
    const signals = [this.shutdown.signal, AbortSignal.timeout(method === 'GET' ? 3_000 : 6_000)];
    if (signal) {
      signals.push(signal);
    }
    let response: Response;
    try {
      response = await this.transport(new URL(path, this.origin), {
        method,
        headers: body ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.any(signals),
      });
    } catch (error) {
      throw this.requestFailure(method, path, error);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`${method} ${path} failed: HTTP ${response.status}`);
    }
    if (response.status === 204) return undefined;
    try {
      return await response.json();
    } catch (error) {
      throw this.requestFailure(method, path, error);
    }
  }

  private requestFailure(method: string, path: string, error: unknown): Error {
    // Neither the parser's response excerpt nor the raw network cause belongs in Homebridge logs.
    const failure = (reason: string) => new Error(`${method} ${path} failed: ${reason}`);
    if (error instanceof SyntaxError) return failure('invalid JSON response');
    if (error instanceof Error && error.name === 'AbortError') return failure('request aborted');
    if (error instanceof Error && error.name === 'TimeoutError') return failure('request timed out');
    const code = error instanceof Error ? record(error.cause)?.code : undefined;
    if (typeof code === 'string' && ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code)) {
      return failure(`${code} ${new URL(this.origin).hostname}`);
    }
    return failure('network error');
  }
}
