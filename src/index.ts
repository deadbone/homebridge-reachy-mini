import type { API } from 'homebridge' with { 'resolution-mode': 'import' };
import { PLATFORM_NAME, PLUGIN_NAME } from './config.js';
import { ReachyMiniPlatform } from './platform.js';

export = (api: API): void => {
  api.registerPlatform(PLUGIN_NAME, PLATFORM_NAME, ReachyMiniPlatform);
};
