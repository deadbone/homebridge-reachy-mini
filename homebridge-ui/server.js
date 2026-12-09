const { HomebridgePluginUiServer, RequestError } = require('@homebridge/plugin-ui-utils');
const { ReachyClient } = require('../dist/client.js');
const { record, robotOrigin } = require('../dist/config.js');

class ReachyMiniUiServer extends HomebridgePluginUiServer {
  constructor() {
    super();
    this.onRequest('/test-connection', async payload => {
      const robot = record(payload);
      const origin = robotOrigin(robot?.host, robot?.port);
      if (!origin) {
        throw new RequestError('Enter a valid robot host and port.', { status: 400 });
      }

      const client = new ReachyClient(origin);
      try {
        return await client.readStatus();
      } catch (error) {
        throw new RequestError(error instanceof Error ? error.message : String(error), { status: 502 });
      } finally {
        client.close();
      }
    });
    this.ready();
  }
}

new ReachyMiniUiServer();
