const { HomebridgePluginUiServer, RequestError } = require('@homebridge/plugin-ui-utils');
const { ReachyClient } = require('../dist/client.js');
const { record, robotOrigin } = require('../dist/config.js');

class ReachyMiniUiServer extends HomebridgePluginUiServer {
  constructor() {
    super();
    const activeChecks = new Set();
    this.onRequest('/test-and-wake', async payload => {
      const robot = record(payload);
      const origin = robotOrigin(robot?.host, robot?.port);
      if (!origin) {
        throw new RequestError('Enter a valid robot host and port.', { status: 400 });
      }
      if (activeChecks.has(origin)) {
        throw new RequestError('A wake test is already running for this robot.', { status: 409 });
      }

      const client = new ReachyClient(origin);
      activeChecks.add(origin);
      try {
        await client.setAwake(true);
        const status = await client.readStatus();
        if (!status.awake) {
          throw new Error('The Reachy Mini did not report active motors after the wake request.');
        }
        return status;
      } catch (error) {
        throw new RequestError(error instanceof Error ? error.message : String(error), { status: 502 });
      } finally {
        client.close();
        activeChecks.delete(origin);
      }
    });
    this.ready();
  }
}

new ReachyMiniUiServer();
