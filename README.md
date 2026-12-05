# homebridge-reachy-mini

[Lire en français](README.fr.md) · [English wiki](https://github.com/deadbone/homebridge-reachy-mini/wiki/English) · [Wiki en français](https://github.com/deadbone/homebridge-reachy-mini/wiki/Accueil) · [Changelog](CHANGELOG.md)

![Reachy Mini plugin icon](assets/icon.png)

Bring Reachy Mini Wireless and Lite into Apple Home through Homebridge. Use a switch to wake the robot or put it to sleep, and add shortcuts to play recorded animations or launch installed apps from a tap, Siri, a scene, or an automation.

## Compatibility

- **Robots** include Reachy Mini Wireless and Reachy Mini Lite. You can configure multiple robots in the same platform.
- **Homebridge** supports `^1.8.0 || ^2.0.0` over HomeKit (HAP). With Node.js 26, use Homebridge 2.5.0 or later.
- **Node.js** supports `^22.12.0 || ^24.0.0 || ^26.0.0`.
- **Reachy Mini daemon** must report the robot's motor state and expose the robot app lock and move routes. For app shortcuts, use a daemon that also supports the `/no-evict` app launch endpoint. The daemon's `/docs` page lists the routes available on your version.

The plugin sends requests to the configured robot daemons on your local network. It uses no cloud account or telemetry and has no runtime npm dependencies.

## Installation

After the first npm release, search for `homebridge-reachy-mini` in **Homebridge UI → Plugins**, install it, and restart Homebridge. You can also install it with npm.

```sh
npm install -g homebridge-reachy-mini@latest
```

To test the source before the first release, clone this repository, then run `npm ci` and `npm pack`. Install the resulting `.tgz` on your Homebridge host as a local npm package. For example, `npm install -g ./homebridge-reachy-mini-0.1.0.tgz`.

## Configure a robot

Open the plugin settings in Homebridge UI. Add a robot under **Robots**, set its **Robot ID**, **Awake switch name** and **Hostname or IP address**, then save and restart Homebridge. The default **API port** is `8000`.

| Setup | Hostname or IP address in Homebridge |
| --- | --- |
| Wireless | `reachy-mini.local` or the robot's local IP address. The daemon runs on the robot. |
| Lite with a shared network environment | `127.0.0.1`. Connect the Lite over USB to the machine that runs both Homebridge and the Reachy Mini daemon. |
| Lite with Homebridge on another host, VM or isolated container | The local IP address of the computer connected to the Lite over USB. The daemon must listen on an address reachable from Homebridge. |

When Homebridge runs in another network environment, find the local IP address of the computer connected to the Lite over USB. On that computer, run `reachy-mini-daemon --fastapi-host "<USB_HOST_LAN_IP>"`. Replace the entire placeholder, including the angle brackets, with the address you found. Enter that same address in Homebridge. Keep the computer and daemon running for automations.

If the robot is unavailable, check `http://HOST:8000/api/daemon/status` from Homebridge's network environment. The daemon should return JSON including `type: "daemon_status"` and the motor mode. Verify the USB connection and power supply for Lite.

[Reachy Mini quickstart](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart) · [Reachy Mini REST API](https://huggingface.co/docs/reachy_mini/en/API/rest-api)

### Apple Home accessories

| Accessory | Behavior |
| --- | --- |
| **Awake switch** | On requests the official wake movement. Off requests the official sleep movement. The switch reflects the actual motor state after polling. Enabled motors or gravity compensation count as awake. Sleep leaves the daemon available while the robot or USB host remains powered. |
| **Animation shortcut** | On plays the chosen animation from the official emotions or dances library when the robot is awake and idle. The switch returns to Off after dispatch. |
| **App shortcut** | On requests the start of the named installed app when the robot is idle. The switch returns to Off after dispatch. Manage the app lifecycle in Reachy Mini Control. |

The plugin checks the managed app slot and the REST move queue before dispatching commands. If Reachy is already moving or in use by an app or a remote session, try again when it is idle. App launches use the daemon's no-eviction route. An accepted animation request means the daemon scheduled it. The Awake switch resynchronizes with the daemon rather than relying on the command result.

Add shortcuts for the moves you want from the [official move catalog](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference). For an app, install it in Reachy Mini Control and use the exact `name` returned by `GET /api/apps/list-available/installed`. With these shortcuts you can add a greeting to an arrival scene or use the Awake switch in your bedtime scene.

### Example `config.json` platform

Replace `<USB_HOST_LAN_IP>` with the actual local IP address of the computer connected to the Lite before saving the configuration.

```json
{
  "platform": "ReachyMini",
  "name": "Reachy Mini",
  "pollInterval": 5,
  "robots": [
    {
      "id": "living-room",
      "name": "Living Room Reachy",
      "host": "reachy-mini.local",
      "port": 8000,
      "moves": [{ "name": "Reachy says hello", "library": "emotions", "move": "welcoming1" }],
      "apps": [{ "name": "Talk to Reachy", "app": "reachy_mini_conversation_app" }]
    },
    {
      "id": "office",
      "name": "Office Reachy",
      "host": "<USB_HOST_LAN_IP>"
    }
  ]
}
```

`pollInterval` is optional and accepts 5–300 seconds. `moves` and `apps` are optional. Keep each robot's `id` and each shortcut's target ID when changing display names or addresses to preserve Apple Home accessory identities.

## Development and releases

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

[CI](.github/workflows/ci.yml) runs these checks on Node.js 22, 24 and 26. The [publish workflow](.github/workflows/publish.yml) uses npm Trusted Publishing. In-repository pull requests publish to `beta`. Merging an in-repository pull request into `main` bumps the patch version and publishes `latest`. Matching stable Git tags and a manual dispatch from `main` can also publish the version in `package.json`. Each publication has a corresponding GitHub release or prerelease.

For the first npm publication, sign in with `npm login`, run the checks above, and publish the initial version with `npm publish --tag latest`. Then register a [GitHub Actions trusted publisher](https://docs.npmjs.com/trusted-publishers/) for `deadbone/homebridge-reachy-mini`, workflow `publish.yml`, with permission to publish. Run the workflow manually on `main` to create the matching tag and GitHub release if needed.

[Homebridge verification](https://github.com/homebridge/plugins#plugin-verification) is reviewed by the Homebridge team. Homebridge UI's plugin tile icon is listed through the same project's catalog. The [512 × 512 icon](assets/icon.png) is packaged and ready for that submission.

## License

[Apache License 2.0](LICENSE). Community plugin for Reachy Mini, a product of Pollen Robotics.
