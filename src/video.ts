import { H264RtpPayload, RTCPeerConnection, selectMissingH264ParameterSets, splitH264NalUnits, useH264 } from 'werift';
import { DepacketizeBase, JitterBufferBase } from 'werift/nonstandard';
import { record } from './config.js';

interface VideoFrame {
  data: Buffer;
  isKeyframe: boolean;
}

interface Consumer {
  frame: (data: Buffer) => void;
  end: (error: Error) => void;
  waitingForKeyframe: boolean;
}

const annexB = Buffer.from([0, 0, 0, 1]);

/** Shares the daemon's local, video-only WebRTC producer across snapshots and live streams. */
export class ReachyVideo {
  private readonly consumers = new Set<Consumer>();
  private peer?: VideoPeer;
  private parameterSets = new Map<number, Buffer>();

  constructor(private readonly origin: string) {}

  subscribe(frame: Consumer['frame'], end: Consumer['end']): () => void {
    const consumer = { frame, end, waitingForKeyframe: true };
    this.consumers.add(consumer);
    if (!this.peer) {
      const url = new URL(this.origin);
      url.protocol = 'ws:';
      url.port = '8443';
      try {
        this.peer = new VideoPeer(url, frame => this.distribute(frame), error => this.stop(error));
      } catch (error) {
        this.consumers.delete(consumer);
        throw error;
      }
    }
    this.peer.requestKeyframe();
    return () => {
      this.consumers.delete(consumer);
      if (this.consumers.size === 0) {
        this.closePeer();
      }
    };
  }

  stop(error = new Error('Reachy Mini camera stopped.')): void {
    this.closePeer();
    const consumers = [...this.consumers];
    this.consumers.clear();
    for (const consumer of consumers) {
      consumer.end(error);
    }
  }

  private closePeer(): void {
    this.peer?.close();
    this.peer = undefined;
    this.parameterSets.clear();
  }

  private distribute(frame: VideoFrame): void {
    const units = splitH264NalUnits(frame.data, 4, 'annexb');
    for (const unit of units) {
      const type = (unit[0] ?? 0) & 31;
      if (type === 7 || type === 8) {
        this.parameterSets.set(type, unit);
      }
    }
    const missing = frame.isKeyframe ? selectMissingH264ParameterSets([...this.parameterSets.values()], units) : [];
    const start = missing.length ? Buffer.concat([...missing.flatMap(unit => [annexB, unit]), frame.data]) : frame.data;
    for (const consumer of this.consumers) {
      if (!consumer.waitingForKeyframe) {
        consumer.frame(frame.data);
      } else if (frame.isKeyframe) {
        consumer.waitingForKeyframe = false;
        consumer.frame(start);
      }
    }
  }
}

class VideoPeer {
  // An empty server list alone lets werift fall back to its public STUN server.
  private readonly pc = new RTCPeerConnection({ iceServers: [], iceUseDefaultStunServer: false, codecs: { video: [useH264()] } });
  private readonly socket: WebSocket;
  private queue = Promise.resolve();
  private sessionId?: string;
  private closed = false;
  private lastFrame = Date.now();
  private lastKeyframeRequest = 0;
  private sendKeyframeRequest?: () => Promise<void>;
  private readonly watchdog: NodeJS.Timeout;

  constructor(url: URL, frame: (value: VideoFrame) => void, private readonly end: (error: Error) => void) {
    this.socket = new WebSocket(url);
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastFrame > 7_000) {
        this.fail(new Error('Timed out waiting for video from the Reachy Mini.'));
      }
    }, 1_000);
    this.watchdog.unref();
    this.socket.addEventListener('error', () => this.fail(new Error('The Reachy Mini video signalling connection failed.')));
    this.socket.addEventListener('close', () => this.fail(new Error('The Reachy Mini closed the video connection.')));
    this.socket.addEventListener('message', event => {
      // JSON and SDP parser errors may contain private signalling data.
      this.queue = this.queue.then(() => this.receive(event.data)).catch(() =>
        this.fail(new Error('Invalid Reachy Mini video signalling message.')));
    });
    this.pc.ontrack = ({ track, transceiver }) => {
      if (track.kind !== 'video') return;
      const reorder = new JitterBufferBase(90_000, { latency: 100, bufferSize: 512 });
      const decode = new DepacketizeBase('MPEG4/ISO/AVC', { isFinalPacketInSequence: H264RtpPayload.isDetectedFinalPacketInSequence });
      decode.onNeedKeyFrame.subscribe(() => this.requestKeyframe());
      track.onReceiveRtp.subscribe(packet => {
        if (this.closed) return;
        if (!this.sendKeyframeRequest) {
          this.sendKeyframeRequest = () => transceiver.receiver.sendRtcpPLI(packet.header.ssrc);
          this.requestKeyframe();
        }
        try {
          for (const reordered of reorder.processInput({ rtp: packet })) {
            for (const output of decode.processInput(reordered)) {
              if (output.frame) {
                this.lastFrame = Date.now();
                frame(output.frame);
              }
            }
          }
        } catch {
          this.requestKeyframe();
        }
      });
    };
  }

  requestKeyframe(): void {
    if (this.sendKeyframeRequest && Date.now() - this.lastKeyframeRequest >= 500) {
      this.lastKeyframeRequest = Date.now();
      void this.sendKeyframeRequest().catch(() => undefined);
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.watchdog);
    if (this.sessionId) {
      this.send({ type: 'endSession', sessionId: this.sessionId });
    }
    this.socket.close();
    void this.pc.close().catch(() => undefined);
  }

  private fail(error: Error): void {
    if (!this.closed) {
      this.close();
      this.end(error);
    }
  }

  private send(message: object): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private async receive(data: unknown): Promise<void> {
    if (this.closed || typeof data !== 'string') return;
    const message = record(JSON.parse(data));
    if (message?.type === 'welcome') {
      this.send({ type: 'list' });
    } else if (message?.type === 'list') {
      const producers = Array.isArray(message.producers) ? message.producers : [];
      const producer = producers.map(record).find(value => record(value?.meta)?.name === 'reachymini');
      if (typeof producer?.id !== 'string') {
        return this.fail(new Error('The Reachy Mini did not advertise a camera stream.'));
      }
      this.send({ type: 'startSession', peerId: producer.id });
    } else if (message?.type === 'sessionStarted' && typeof message.sessionId === 'string') {
      this.sessionId = message.sessionId;
    } else if (message?.type === 'peer') {
      const offer = record(message.sdp);
      const ice = record(message.ice);
      if (offer?.type === 'offer' && typeof offer.sdp === 'string' && this.sessionId) {
        await this.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        if (this.closed || !this.pc.localDescription) return;
        const { sdp } = this.pc.localDescription;
        this.send({ type: 'peer', sessionId: this.sessionId, sdp: { type: 'answer', sdp } });
        // GStreamer's producer also needs the local candidates as individual signalling messages.
        let mediaLine = -1;
        for (const line of sdp.split(/\r?\n/u)) {
          if (line.startsWith('m=')) mediaLine++;
          if (line.startsWith('a=candidate:')) {
            this.send({ type: 'peer', sessionId: this.sessionId, ice: { candidate: line.slice(2), sdpMLineIndex: mediaLine } });
          }
        }
      } else if (typeof ice?.candidate === 'string') {
        await this.pc.addIceCandidate({ candidate: ice.candidate, sdpMLineIndex: typeof ice.sdpMLineIndex === 'number' ? ice.sdpMLineIndex : 0 });
      }
    } else if (message?.type === 'endSession') {
      this.fail(new Error('The Reachy Mini ended the video session.'));
    }
  }
}
