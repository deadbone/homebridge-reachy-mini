import type { API, Characteristic, DynamicPlatformPlugin, Logging, PlatformAccessory, PlatformConfig, Service } from 'homebridge' with { 'resolution-mode': 'import' };
import { once } from 'node:events';
import { ReachyClient, type RobotStatus } from './client.js';
import { parseConfig, PLATFORM_NAME, PLUGIN_NAME, shortcutId, type RobotConfig, type Shortcut } from './config.js';
import { ReachyCamera } from './camera.js';

// Homebridge warns after three seconds for the entire HomeKit read.
const readTimeout = 2_000;

class RobotAccessories {
  private readonly client: ReachyClient;
  private readonly power: Characteristic;
  private readonly infos: Service[];
  private readonly camera?: ReachyCamera;
  private readonly pendingResets = new Map<Characteristic, NodeJS.Timeout>();
  private pollTimer?: NodeJS.Timeout;
  private followUp?: NodeJS.Timeout;
  private reading?: Promise<RobotStatus>;
  private offline = false;
  private closed = false;

  constructor(
    private readonly api: API,
    private readonly log: Logging,
    private readonly robot: RobotConfig,
    accessory: PlatformAccessory,
    shortcuts: Array<{ accessory: PlatformAccessory; shortcut: Shortcut }>,
    silentAccessory?: PlatformAccessory,
    cameraConfig?: { accessory: PlatformAccessory; videoSwitch: PlatformAccessory; ffmpeg: string },
  ) {
    this.client = new ReachyClient(robot.origin);
    const { AccessoryInformation, Switch } = api.hap.Service;
    const { Name, On } = api.hap.Characteristic;
    const accessories = [accessory, ...shortcuts.map(entry => entry.accessory)];
    if (silentAccessory) {
      accessories.push(silentAccessory);
      this.configureSilentMode(silentAccessory);
    }
    if (cameraConfig) {
      const camera = new ReachyCamera(api, log, this.client, robot.name, robot.origin, cameraConfig.ffmpeg);
      this.camera = camera;
      cameraConfig.accessory.configureController(camera.controller);
      const { videoSwitch } = cameraConfig;
      const videoEnabled = videoSwitch.context.videoEnabled === true;
      camera.setVideoBlocked(!videoEnabled);
      const service = videoSwitch.getService(Switch) ?? videoSwitch.addService(Switch, videoSwitch.displayName);
      service.setCharacteristic(Name, videoSwitch.displayName);
      service.getCharacteristic(On)
        .updateValue(videoEnabled)
        .onGet(() => videoSwitch.context.videoEnabled === true)
        .onSet(value => this.homeKit('Set camera video', async () => {
          const enabled = value === true || value === 1;
          camera.setVideoBlocked(!enabled);
          videoSwitch.context.videoEnabled = enabled;
          api.updatePlatformAccessories([videoSwitch]);
        }));
      accessories.push(cameraConfig.accessory, videoSwitch);
    }
    this.infos = accessories.map(item => item.getService(AccessoryInformation)!);
    const powerService = accessory.getService(Switch) ?? accessory.addService(Switch, robot.name);
    powerService.setCharacteristic(Name, robot.name);
    this.power = powerService.getCharacteristic(On)
      .onGet(async () => (await this.readStatusForHomeKit()).awake)
      .onSet(value => this.homeKit('Set awake state', async () => {
        try {
          await this.client.setAwake(value === true || value === 1);
        } finally {
          this.scheduleStatusCheck();
        }
      }));

    for (const { accessory: item, shortcut } of shortcuts) {
      const service = item.getService(Switch) ?? item.addService(Switch, shortcut.label);
      service.setCharacteristic(Name, shortcut.label);
      const trigger = service.getCharacteristic(On);
      trigger.updateValue(false);
      trigger.onGet(async () => {
        await this.readStatusForHomeKit();
        return this.pendingResets.has(trigger);
      });
      trigger.onSet(value => this.homeKit(`Run ${shortcut.label}`, async () => {
        if (value !== true && value !== 1) {
          this.resetSwitch(trigger);
          return;
        }
        if (this.pendingResets.has(trigger)) {
          return;
        }
        await this.client.runShortcut(shortcut);
        if (!this.closed) {
          const timer = setTimeout(() => this.resetSwitch(trigger), 750);
          this.pendingResets.set(trigger, timer);
        }
      }));
    }
  }

  start(interval: number): void {
    this.pollTimer = setInterval(() => this.poll(), interval * 1_000);
    this.poll();
  }

  close(): void {
    this.closed = true;
    clearInterval(this.pollTimer);
    clearTimeout(this.followUp);
    for (const timer of this.pendingResets.values()) {
      clearTimeout(timer);
    }
    this.pendingResets.clear();
    this.camera?.close();
    this.client.close();
  }

  private resetSwitch(trigger: Characteristic): void {
    clearTimeout(this.pendingResets.get(trigger));
    this.pendingResets.delete(trigger);
    trigger.updateValue(false);
  }

  private configureSilentMode(accessory: PlatformAccessory): void {
    const { Switch } = this.api.hap.Service;
    const { Name, On } = this.api.hap.Characteristic;
    const service = accessory.getService(Switch) ?? accessory.addService(Switch, accessory.displayName);
    service.setCharacteristic(Name, accessory.displayName);
    let writing = Promise.resolve();
    service.getCharacteristic(On)
      .onGet(async () => {
        // Share the status check with the other switches. Never query volume during an outage.
        const signal = AbortSignal.timeout(readTimeout);
        await this.readStatusForHomeKit();
        return this.homeKit('Read silent mode', async () => {
          signal.throwIfAborted();
          await Promise.race([writing, once(signal, 'abort')]);
          signal.throwIfAborted();
          if (this.offline || this.closed) throw this.unavailable();
          return this.previousVolume(accessory) !== undefined && await this.client.readVolume(signal) === 0;
        });
      })
      .onSet(value => this.homeKit('Set silent mode', () => {
        const update = writing.then(() => this.setSilentMode(accessory, value === true || value === 1));
        writing = update.catch(() => undefined);
        return update;
      }));
  }

  private previousVolume(accessory: PlatformAccessory): number | undefined {
    const volume: unknown = accessory.context.previousSpeakerVolume;
    return typeof volume === 'number' && Number.isInteger(volume) && volume >= 0 && volume <= 100 ? volume : undefined;
  }

  private async setSilentMode(accessory: PlatformAccessory, enabled: boolean): Promise<void> {
    const previous = this.previousVolume(accessory);
    if (!enabled && previous === undefined) {
      return;
    }
    const volume = await this.client.readVolume();
    if (enabled) {
      if (volume !== 0 || previous === undefined) {
        // Save before sending the write so a lost response or restart cannot lose the previous volume.
        accessory.context.previousSpeakerVolume = volume;
        this.api.updatePlatformAccessories([accessory]);
      }
      if (volume !== 0) {
        await this.client.setVolume(0);
      }
    } else {
      if (volume === 0 && previous !== undefined && previous !== 0) {
        await this.client.setVolume(previous);
      }
      // Respect any nonzero volume set outside Homebridge while this switch was on.
      delete accessory.context.previousSpeakerVolume;
      this.api.updatePlatformAccessories([accessory]);
    }
  }

  private scheduleStatusCheck(): void {
    if (!this.closed) {
      clearTimeout(this.followUp);
      this.followUp = setTimeout(() => {
        this.followUp = undefined;
        this.poll();
      }, 2_000);
    }
  }

  private poll(): void {
    // refresh records and reports failures for both HomeKit reads and background reads.
    void this.refresh().catch(() => undefined);
  }

  private async readStatusForHomeKit(): Promise<RobotStatus> {
    // Only the background poll may probe an offline robot, even when a retry is in flight.
    if (this.offline || this.closed) throw this.unavailable();
    return this.homeKit('Read robot status', () => this.refresh());
  }

  private refresh(): Promise<RobotStatus> {
    if (!this.reading) {
      this.reading = this.client.readStatus(AbortSignal.timeout(readTimeout)).then(status => {
        if (!this.closed) {
          const { FirmwareRevision, Model } = this.api.hap.Characteristic;
          this.power.updateValue(status.awake);
          if (!status.awake) this.camera?.stop();
          if (status.sleepConfirmation === 'pending' && !this.followUp) {
            this.scheduleStatusCheck();
          } else if (status.sleepConfirmation === 'unconfirmed') {
            this.log.warn(`${this.robot.name}: The daemon still reports active motors after the sleep command.`);
          }
          for (const info of this.infos) {
            info.updateCharacteristic(Model, status.model);
            if (status.version) {
              info.updateCharacteristic(FirmwareRevision, status.version);
            }
          }
          if (this.offline) {
            this.log.info(`${this.robot.name}: daemon connection restored.`);
            this.offline = false;
          }
        }
        return status;
      }).catch((error: unknown) => {
        if (!this.closed) {
          if (!this.offline) {
            this.offline = true;
            const message = error instanceof Error ? error.message : String(error);
            this.log.warn(`${this.robot.name}: daemon unavailable. ${message}`);
          }
          this.power.updateValue(this.unavailable());
          this.camera?.stop();
        }
        throw error;
      }).finally(() => {
        this.reading = undefined;
      });
    }
    return this.reading;
  }

  private async homeKit<T>(operation: string, action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      if (!this.closed && !this.offline) {
        const message = error instanceof Error ? error.message : String(error);
        this.log.warn(`${this.robot.name}: ${operation}: ${message}`);
      }
      throw this.unavailable();
    }
  }

  private unavailable(): Error {
    return new this.api.hap.HapStatusError(this.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
  }
}

export class ReachyMiniPlatform implements DynamicPlatformPlugin {
  private readonly cached = new Map<string, PlatformAccessory>();
  private readonly controllers: RobotAccessories[] = [];

  constructor(private readonly log: Logging, config: PlatformConfig, private readonly api: API) {
    api.on('didFinishLaunching', () => {
      try {
        this.configure(config);
      } catch (error) {
        this.log.error(`Could not configure Reachy Mini accessories: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
    api.on('shutdown', () => {
      for (const controller of this.controllers) {
        controller.close();
      }
    });
  }

  configureAccessory(accessory: PlatformAccessory): void {
    this.cached.set(accessory.UUID, accessory);
  }

  private configure(config: PlatformConfig): void {
    // Only an explicit empty list confirms removal of all cached switches.
    let invalidSettings = this.cached.size > 0 && config?.robots === undefined;
    if (invalidSettings) {
      this.log.warn('Missing robots list. Restore the list or set robots to [] to remove all Reachy Mini switches.');
    }
    const { robots, pollInterval } = parseConfig(config, message => {
      invalidSettings = true;
      this.log.warn(message);
    });
    const active = new Set<string>();
    const created: PlatformAccessory[] = [];
    const restored: PlatformAccessory[] = [];
    const external: PlatformAccessory[] = [];
    const ffmpeg = typeof config?.ffmpegPath === 'string' && config.ffmpegPath.trim() ? config.ffmpegPath.trim() : 'ffmpeg';
    const { AccessoryInformation } = this.api.hap.Service;
    const { Name, Manufacturer, SerialNumber } = this.api.hap.Characteristic;

    const useAccessory = (id: string, key: string, label: string, camera = false): PlatformAccessory => {
      const uuid = this.api.hap.uuid.generate(`${PLUGIN_NAME}:${id}:${key}`);
      const existing = camera ? undefined : this.cached.get(uuid);
      const category = camera ? this.api.hap.Categories.IP_CAMERA : this.api.hap.Categories.SWITCH;
      const accessory = existing ?? new this.api.platformAccessory(label, uuid, category);
      active.add(uuid);
      (camera ? external : existing ? restored : created).push(accessory);
      if (typeof accessory.updateDisplayName === 'function') {
        accessory.updateDisplayName(label);
      } else {
        accessory.displayName = label;
      }
      const information = accessory.getService(AccessoryInformation) ?? accessory.addService(AccessoryInformation);
      information.setCharacteristic(Name, label).setCharacteristic(Manufacturer, 'Pollen Robotics').setCharacteristic(SerialNumber, `${id}:${key}`);
      return accessory;
    };

    for (const robot of robots) {
      const accessory = useAccessory(robot.id, 'awake', robot.name);
      const shortcuts = robot.shortcuts.map(shortcut => ({
        shortcut,
        accessory: useAccessory(robot.id, shortcutId(shortcut), shortcut.label),
      }));
      const silentAccessory = robot.silentMode ? useAccessory(robot.id, 'silent', `${robot.name} Silent Mode`) : undefined;
      const cameraConfig = robot.camera ? {
        accessory: useAccessory(robot.id, 'camera', `${robot.name} Camera`, true),
        videoSwitch: useAccessory(robot.id, 'camera-video-block', `${robot.name} Camera Video`),
        ffmpeg,
      } : undefined;
      this.controllers.push(new RobotAccessories(this.api, this.log, robot, accessory, shortcuts, silentAccessory, cameraConfig));
    }
    const unused = [...this.cached.values()].filter(accessory => !active.has(accessory.UUID));
    if (unused.length && invalidSettings) {
      // An invalid ID may make it impossible to match a row to its cached switches.
      // Only a clean configuration can confirm that a switch was deliberately removed.
      this.log.warn('Keeping unmatched Reachy Mini switches unavailable until the settings are corrected.');
      const { HapStatusError, HAPStatus } = this.api.hap;
      const unavailable = (): never => { throw new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE); };
      for (const accessory of unused) {
        accessory.getService(this.api.hap.Service.Switch)?.getCharacteristic(this.api.hap.Characteristic.On)
          .onGet(unavailable).onSet(unavailable)
          .updateValue(new HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE));
      }
    } else if (unused.length) {
      this.api.unregisterPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, unused);
    }
    if (created.length > 0) {
      this.api.registerPlatformAccessories(PLUGIN_NAME, PLATFORM_NAME, created);
    }
    if (restored.length > 0) {
      this.api.updatePlatformAccessories(restored);
    }
    if (external.length > 0) {
      this.api.publishExternalAccessories(PLUGIN_NAME, external);
    }
    for (const controller of this.controllers) {
      controller.start(pollInterval);
    }
  }
}
