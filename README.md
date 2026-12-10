# homebridge-reachy-mini

[Lire en français](README.fr.md) · [English wiki](https://github.com/deadbone/homebridge-reachy-mini/wiki/English) · [Wiki en français](https://github.com/deadbone/homebridge-reachy-mini/wiki/Accueil) · [Changelog](CHANGELOG.md)

![Reachy Mini plugin icon](assets/icon.png)

Bring Reachy Mini Wireless and Lite into Apple Home through Homebridge. Use a switch to wake the robot or put it to sleep, and add shortcuts to play recorded animations or launch installed apps from a tap, Siri, a scene, or an automation.

## Compatibility

- **Robots** include Reachy Mini Wireless and Reachy Mini Lite. You can configure multiple robots in the same platform.
- **Homebridge** supports `^1.8.0 || ^2.0.0` over HomeKit (HAP). With Node.js 26, use Homebridge 2.5.0 or later.
- **Node.js** supports `^22.12.0 || ^24.0.0 || ^26.0.0`.
- **Reachy Mini daemon** must report the robot's motor state and expose the robot app lock and move routes. For app shortcuts, use a daemon that also supports the `/no-evict` app launch endpoint. The daemon's `/docs` page lists the routes available on your version.
- **Firmware** `1.16.0` is compatible. JPEG snapshots and live video were verified on a Reachy Mini Wireless with this version.

The plugin sends requests to the configured robot daemons on your local network. It uses no cloud account or telemetry.

## Installation

To install the beta channel, run this command on the Homebridge host and then restart Homebridge.

```sh
npm install -g homebridge-reachy-mini@beta
```

To install from source, clone this repository, then run `npm ci` and `npm pack`. Install the resulting `.tgz` on your Homebridge host as a local npm package using its generated filename.

## Configure a robot

Open the plugin settings in Homebridge UI. Add a robot under **Robots**, set its **Robot ID**, **Awake switch name** and **Hostname or IP address**, then save and restart Homebridge. The default **API port** is `8000`.

| Setup | Hostname or IP address in Homebridge |
| --- | --- |
| Wireless | `reachy-mini.local` or the robot's local IP address. The daemon runs on the robot. |
| Lite with a shared network environment | `127.0.0.1`. Connect the Lite over USB to the machine that runs both Homebridge and the Reachy Mini daemon. |
| Lite with Homebridge on another host, VM or isolated container | The local IP address of the computer connected to the Lite over USB. The daemon must listen on an address reachable from Homebridge. |

When Homebridge runs in another network environment, find the local IP address of the computer connected to the Lite over USB. On that computer, run `reachy-mini-daemon --fastapi-host "<USB_HOST_LAN_IP>"`. Replace the entire placeholder, including the angle brackets, with the address you found. Enter that same address in Homebridge. Keep the computer and daemon running for automations.

If the robot is unavailable, check `http://HOST:8000/api/daemon/status` from Homebridge's network environment. The daemon should return JSON including `type: "daemon_status"` and the motor mode. Verify the USB connection and power supply for Lite.

Use **Test and wake** below the robot's settings in Homebridge UI to check the address and send a wake command if the robot is asleep. You can run the test before saving. It reports the detected model, daemon version and motor state or an error.

[Reachy Mini quickstart](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart) · [Reachy Mini REST API](https://huggingface.co/docs/reachy_mini/en/API/rest-api)

### Apple Home accessories

| Accessory | Behavior |
| --- | --- |
| **Awake switch** | On requests the official wake movement. Off requests the official sleep movement. The switch stays off while the daemon completes the sleep movement and confirms the motor state. Enabled motors or gravity compensation otherwise count as awake. |
| **Silent Mode** | Enable it per robot to add a separate switch. On mutes the speaker. Off restores its previous volume if the speaker is still muted. Requires the daemon's speaker volume API. |
| **Camera** | Enable it per robot for JPEG previews and live video while Reachy is awake. Pair it separately in Apple Home. |
| **Block Camera** | Available for each enabled camera in Homebridge and Apple Home. Off by default. Turn it on to stop live video and block new previews. Homebridge remembers your choice after restart. |
| **Animation shortcut** | On plays the chosen animation from the official emotions or dances library when the robot is awake and idle. The switch returns to Off after dispatch. |
| **App shortcut** | On requests the start of the named installed app when the robot is idle. The switch returns to Off after dispatch. Manage the app lifecycle in Reachy Mini Control. |

The plugin checks the managed app slot and the REST move queue before dispatching movements and app launches. If Reachy is already moving or in use by an app or a remote session, try again when it is idle. App launches use the daemon's no-eviction route. If a sleep request remains unconfirmed, the Awake switch resumes displaying the daemon's motor state and Homebridge logs a warning.

Add shortcuts for the moves you want from the [official move catalog](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference). For an app, install it in Reachy Mini Control and use the exact `name` returned by `GET /api/apps/list-available/installed`. With these shortcuts you can add a greeting to an arrival scene or use the Awake switch in your bedtime scene.

### Camera setup

1. Make FFmpeg with `libx264` and SRTP support available on the Homebridge host. The plugin uses `ffmpeg` on `PATH` by default. Set **FFmpeg path** if Homebridge needs the full path to the executable.
2. Select **Enable camera in Apple Home** for the robot, save and restart Homebridge. The Homebridge host must reach the Reachy Mini WebRTC signalling port `8443` on the same address you use for the daemon. For a Lite, that is the computer connected over USB.
3. In Apple Home, find the accessory whose name starts with **`<Robot name> Camera`** and add it using the setup code for that camera in the Homebridge log. Wake the robot to open its preview and live video.

[Reachy Mini media architecture](https://huggingface.co/docs/reachy_mini/SDK/media-architecture)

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
      "silentMode": true,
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

`pollInterval` is optional and accepts 5–300 seconds. `moves`, `apps` and `silentMode` are optional. Keep each robot's `id` and each shortcut's target ID when changing display names or addresses to preserve Apple Home accessory identities.

## Development and releases

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

[CI](.github/workflows/ci.yml) runs these checks on Node.js 22, 24 and 26. To publish an exact beta version, open **Actions → Publish to npm → Run workflow**, select `beta` and enter a version such as `0.1.3-beta.0`. In-repository pull requests also publish to `beta`. Merging an in-repository pull request into `main` still publishes to `latest`. A matching stable Git tag or an explicit manual `stable` run from `main` publishes the version in `package.json`. [Publish workflow](.github/workflows/publish.yml)

Publishing from GitHub Actions uses [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) configured for `deadbone/homebridge-reachy-mini` and `publish.yml`. See the [changelog](CHANGELOG.md) for release changes.

[Homebridge verification](https://github.com/homebridge/plugins#plugin-verification) is reviewed by the Homebridge team. Homebridge UI's plugin tile icon is listed through the same project's catalog. The [512 × 512 icon](assets/icon.png) is packaged and ready for that submission.

## License

[Apache License 2.0](LICENSE). Community plugin for Reachy Mini, a product of Pollen Robotics.
