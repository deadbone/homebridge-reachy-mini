import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createSocket, type Socket } from 'node:dgram';
import { isIP } from 'node:net';
import type { API, Logging } from 'homebridge' with { 'resolution-mode': 'import' };
import type {
  CameraController, CameraStreamingDelegate, PrepareStreamCallback, PrepareStreamRequest, SnapshotRequest,
  SnapshotRequestCallback, StartStreamRequest, StreamingRequest, StreamRequestCallback,
} from '@homebridge/hap-nodejs' with { 'resolution-mode': 'import' };
import type { ReachyClient } from './client.js';
import { ReachyVideo } from './video.js';

const videoInput = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-probesize', '32768', '-analyzeduration', '0', '-f', 'h264', '-i', 'pipe:0', '-an'];

interface Session {
  request: PrepareStreamRequest;
  socket: Socket;
  ssrc: number;
  key: string;
  timer?: NodeJS.Timeout;
  process?: Transcoder;
  preparing?: PrepareStreamCallback;
  pending?: StreamRequestCallback;
  started: boolean;
}

export class ReachyCamera implements CameraStreamingDelegate {
  readonly controller: CameraController;
  private readonly video: ReachyVideo;
  private readonly sessions = new Map<string, Session>();
  private readonly snapshots = new Set<(error: Error) => void>();
  private closed = false;
  private videoBlocked = false;
  private videoGeneration = 0;

  constructor(
    private readonly api: API,
    private readonly log: Logging,
    private readonly client: ReachyClient,
    private readonly name: string,
    origin: string,
    private readonly ffmpeg: string,
  ) {
    this.video = new ReachyVideo(origin);
    const hap = api.hap;
    this.controller = new hap.CameraController({
      cameraStreamCount: 2,
      delegate: this,
      streamingOptions: {
        supportedCryptoSuites: [hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80],
        video: { codec: { profiles: [hap.H264Profile.BASELINE], levels: [hap.H264Level.LEVEL3_1] }, resolutions: [[1280, 720, 30], [640, 360, 30], [320, 180, 15]] },
      },
    });
  }

  stop(): void {
    this.videoGeneration++;
    const error = new Error('Reachy Mini camera is unavailable.');
    for (const [id, session] of this.sessions) {
      // Prepared sessions can still receive a start request after the status changes.
      if (session.process || session.pending) this.finishStream(id, session, error);
    }
    for (const abort of this.snapshots) abort(error);
    this.video.stop(error);
  }

  setVideoBlocked(blocked: boolean): void {
    if (this.videoBlocked === blocked) return;
    this.videoBlocked = blocked;
    if (!blocked) return;
    this.videoGeneration++;
    const error = new Error('Reachy Mini camera video is blocked.');
    for (const [id, session] of this.sessions) this.finishStream(id, session, error);
    for (const abort of this.snapshots) abort(error);
    this.video.stop(error);
  }

  close(): void {
    this.closed = true;
    this.stop();
    for (const id of this.sessions.keys()) this.deleteSession(id);
  }

  handleSnapshotRequest(request: SnapshotRequest, callback: SnapshotRequestCallback): void {
    void this.snapshot(request).then(image => callback(undefined, image), error => {
      const failure = asError(error);
      if (!this.closed) this.log.debug(`${this.name}: Camera snapshot failed: ${failure.message}`);
      callback(failure);
    });
  }

  prepareStream(request: PrepareStreamRequest, callback: PrepareStreamCallback): void {
    if (this.videoBlocked) {
      callback(new Error('Reachy Mini camera video is blocked.'));
      return;
    }
    if (this.closed || !isIP(request.targetAddress)
      || request.video?.srtpCryptoSuite !== this.api.hap.SRTPCryptoSuites.AES_CM_128_HMAC_SHA1_80
      || !Buffer.isBuffer(request.video.srtp_key) || request.video.srtp_key.length !== 16
      || !Buffer.isBuffer(request.video.srtp_salt) || request.video.srtp_salt.length !== 14) {
      const error = new Error('The Reachy Mini camera could not prepare a secure video stream.');
      if (!this.closed) this.log.debug(`${this.name}: ${error.message}`);
      callback(error);
      return;
    }
    const id = request.sessionID;
    this.deleteSession(id);
    const socket = createSocket(request.addressVersion === 'ipv6' ? 'udp6' : 'udp4');
    const session: Session = {
      request, socket, ssrc: this.api.hap.CameraController.generateSynchronisationSource(),
      key: Buffer.concat([request.video.srtp_key, request.video.srtp_salt]).toString('base64'), preparing: callback, started: false,
    };
    this.sessions.set(id, session);
    socket.on('error', error => this.finishStream(id, session, error));
    socket.on('message', (_message, remote) => {
      if (session.started && remote.address.replace(/^::ffff:/u, '') === request.targetAddress.replace(/^::ffff:/u, '')) {
        this.armTimeout(id, session, 60_000);
      }
    });
    socket.bind(0, () => {
      if (this.sessions.get(id) !== session) return;
      session.preparing = undefined;
      this.armTimeout(id, session, 20_000);
      callback(undefined, { video: { port: socket.address().port, ssrc: session.ssrc, srtp_key: request.video.srtp_key, srtp_salt: request.video.srtp_salt } });
    });
  }

  handleStreamRequest(request: StreamingRequest, callback: StreamRequestCallback): void {
    if (request.type === this.api.hap.StreamRequestTypes.STOP) {
      this.deleteSession(request.sessionID);
      callback();
    } else if (request.type === this.api.hap.StreamRequestTypes.START) {
      const session = this.sessions.get(request.sessionID);
      if (!session || session.preparing || session.pending || session.started) {
        const error = new Error('The Reachy Mini camera stream was not prepared.');
        if (!this.closed) this.log.debug(`${this.name}: ${error.message}`);
        callback(error);
        return;
      }
      session.pending = callback;
      this.armTimeout(request.sessionID, session, 12_000);
      void this.startStream(request, session).catch(error => this.finishStream(request.sessionID, session, asError(error)));
    } else {
      // Keep the negotiated encoder settings for the lifetime of the direct stream.
      callback();
    }
  }

  private async requireAwake(): Promise<void> {
    if (this.closed || !(await this.client.readStatus()).awake || this.closed) {
      throw new Error('Wake the Reachy Mini before viewing its camera.');
    }
  }

  private async snapshot({ width, height }: SnapshotRequest): Promise<Buffer> {
    const generation = this.videoGeneration;
    if (this.videoBlocked) throw new Error('Reachy Mini camera video is blocked.');
    await this.requireAwake();
    if (generation !== this.videoGeneration) throw new Error('Reachy Mini camera video was blocked or became unavailable.');
    return new Promise((resolve, reject) => {
      const buffers: Buffer[] = [];
      let size = 0;
      let releaseEncoder: () => void = () => undefined;
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        this.snapshots.delete(finish);
        releaseEncoder();
        const image = Buffer.concat(buffers);
        if (error || image.length < 4 || image[0] !== 0xff || image[1] !== 0xd8) {
          reject(error ?? new Error('FFmpeg did not produce a Reachy Mini snapshot.'));
        } else {
          resolve(image);
        }
      };
      const timeout = setTimeout(() => finish(new Error('Timed out taking a Reachy Mini snapshot.')), 7_000);
      this.snapshots.add(finish);
      try {
        const encoder = new Transcoder(this.ffmpeg, [...videoInput, '-vf', resolutionFilter(width, height), '-frames:v', '1',
          '-c:v', 'mjpeg', '-threads', '1', '-f', 'image2pipe', 'pipe:1'], this.video, data => {
          size += data.length;
          if (size > 8 * 1024 * 1024) {
            finish(new Error('The Reachy Mini snapshot exceeded the supported size.'));
          } else {
            buffers.push(data);
          }
        }, finish);
        releaseEncoder = () => encoder.close();
      } catch (error) {
        finish(asError(error));
      }
    });
  }

  private async startStream({ sessionID: id, video }: StartStreamRequest, session: Session): Promise<void> {
    await this.requireAwake();
    if (this.sessions.get(id) !== session) return;
    const { targetAddress, addressVersion, video: target } = session.request;
    const address = addressVersion === 'ipv6' ? `[${targetAddress}]` : targetAddress;
    const bitrate = Math.max(64, video.max_bit_rate);
    const url = `srtp://${address}:${target.port}?rtcpport=${target.port}&pkt_size=${Math.min(1316, video.mtu || 1316)}`;
    const args = [...videoInput, '-vf', resolutionFilter(video.width, video.height), '-r', String(video.fps),
      '-vcodec', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p',
      '-profile:v', 'baseline', '-level:v', '3.1', '-g', String(video.fps * 2),
      '-b:v', `${bitrate}k`, '-maxrate', `${bitrate}k`, '-bufsize', `${bitrate}k`,
      '-payload_type', String(video.pt), '-ssrc', String(session.ssrc), '-f', 'rtp',
      '-srtp_out_suite', 'AES_CM_128_HMAC_SHA1_80', '-srtp_out_params', session.key,
      '-progress', 'pipe:1', '-stats_period', '0.25', '-nostats', url];
    let progress = '';
    session.process = new Transcoder(this.ffmpeg, args, this.video, data => {
      if (session.started) return;
      progress = (progress + data.toString('utf8')).slice(-4_096);
      if (/(?:^|\n)frame=[1-9]\d*/u.test(progress)) {
        session.started = true;
        const callback = session.pending;
        session.pending = undefined;
        this.armTimeout(id, session, 60_000);
        callback?.();
      }
    }, error => this.finishStream(id, session, error ?? new Error('The Reachy Mini video stream ended.')), session.key);
  }

  private armTimeout(id: string, session: Session, delay: number): void {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => this.finishStream(id, session, new Error('The Reachy Mini camera stream timed out.')), delay);
    session.timer.unref();
  }

  private finishStream(id: string, session: Session, error: Error): void {
    if (this.sessions.get(id) !== session) return;
    const callback = session.pending ?? session.preparing;
    session.preparing = undefined;
    session.pending = undefined;
    this.deleteSession(id);
    if (callback) {
      callback(error);
    } else {
      this.controller.forceStopStreamingSession(id);
    }
    if (!this.closed) {
      const message = `${this.name}: ${error.message}`;
      if (session.process && !this.videoBlocked) this.log.warn(message);
      else this.log.debug(message);
    }
  }

  private deleteSession(id: string): void {
    const session = this.sessions.get(id);
    if (!session) return;
    this.sessions.delete(id);
    clearTimeout(session.timer);
    session.socket.close();
    session.process?.close();
    const error = new Error('The Reachy Mini camera stream was stopped.');
    session.preparing?.(error);
    session.pending?.(error);
  }
}

class Transcoder {
  private readonly child: ChildProcessWithoutNullStreams;
  private unsubscribe?: () => void;
  private closed = false;
  private stderr = '';

  constructor(ffmpeg: string, args: string[], video: ReachyVideo, output: (data: Buffer) => void, end: (error?: Error) => void, secret?: string) {
    this.child = spawn(ffmpeg, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const finish = (error?: Error) => {
      if (this.closed) return;
      this.close();
      end(error);
    };
    this.child.on('error', (error: NodeJS.ErrnoException) => finish(error.code === 'ENOENT'
      ? new Error('FFmpeg was not found on the Homebridge host.') : error));
    this.child.on('close', code => {
      const detail = secret ? this.stderr.replaceAll(secret, '[hidden]') : this.stderr;
      const lastLine = detail.trim().split('\n').at(-1);
      finish(code === 0 ? undefined : new Error(`FFmpeg failed${lastLine ? `: ${lastLine}` : ` (${code ?? 'terminated'})`}.`));
    });
    this.child.stdin.on('error', () => undefined);
    this.child.stdout.on('data', output);
    this.child.stderr.on('data', (data: Buffer) => { this.stderr = (this.stderr + data.toString('utf8')).slice(-2_048); });
    try {
      this.unsubscribe = video.subscribe(data => {
        if (this.child.stdin.destroyed) return;
        if (this.child.stdin.writableLength > 4 * 1024 * 1024) {
          finish(new Error('FFmpeg cannot keep up with the Reachy Mini video stream.'));
        } else {
          this.child.stdin.write(data);
        }
      }, finish);
    } catch (error) {
      queueMicrotask(() => finish(asError(error)));
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.unsubscribe?.();
    this.child.stdin.destroy();
    if (this.child.exitCode === null && this.child.signalCode === null && this.child.pid) {
      this.child.kill();
      const timeout = setTimeout(() => {
        if (this.child.exitCode === null && this.child.signalCode === null) this.child.kill('SIGKILL');
      }, 1_000);
      timeout.unref();
    }
  }
}

function resolutionFilter(width: number, height: number): string {
  const evenWidth = Math.max(2, Math.min(1920, Math.floor(width / 2) * 2));
  const evenHeight = Math.max(2, Math.min(1920, Math.floor(height / 2) * 2));
  return `scale=${evenWidth}:${evenHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${evenWidth}:${evenHeight}:(ow-iw)/2:(oh-ih)/2`;
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
