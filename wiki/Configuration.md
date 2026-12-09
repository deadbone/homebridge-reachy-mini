# Configure Wireless and Lite robots

[Overview](English.md) · [Français](Configurer.md)

In Homebridge UI, open the settings for **Reachy Mini** and add an entry under **Robots**. One platform can contain multiple robots. After editing the settings, save and restart Homebridge.

Select **Test and wake** below a robot's settings to check the address and request wake-up if the robot is asleep. You can run the test before saving. It reports the model, daemon version and motor state or an error.

## Connection address

| Setup | Reachy Mini daemon address to enter |
| --- | --- |
| **Wireless** | `reachy-mini.local` or the robot's local IP address. |
| **Lite with Homebridge and the daemon in the same network environment** | `127.0.0.1`. The robot is connected by USB to the machine running the daemon. |
| **Lite with Homebridge on another host, in a VM or in an isolated container** | The local IP address of the computer connected to the Lite over USB. Homebridge's network environment must be able to reach it. |

The default port is `8000`. On Lite, the daemon binds to `127.0.0.1` by default. If Homebridge runs in another network environment, find the local IP address of the computer wired to the Lite over USB. On that computer, run `reachy-mini-daemon --fastapi-host "<USB_HOST_LAN_IP>"`. Replace the entire placeholder, including the angle brackets, with the address you found. Enter that same address in Homebridge. Keep the computer and daemon running for automations. [Official Reachy Mini quickstart](https://huggingface.co/docs/reachy_mini/en/SDK/quickstart)

## Settings fields

| Homebridge UI field | JSON key | Description |
| --- | --- | --- |
| **Robot ID** | `robots[].id` | A unique identifier such as `living-room`. It starts with an ASCII letter or digit and can contain ASCII letters, digits, hyphens and underscores. Keep this ID when changing the robot's address or name. |
| **Awake switch name** | `robots[].name` | The name of its wake/sleep switch in Apple Home. |
| **Hostname or IP address** | `robots[].host` | Hostname or IP address, without `http://`. |
| **API port** | `robots[].port` | Daemon port, `8000` by default. |
| **Enable Silent Mode switch** | `robots[].silentMode` | Adds a switch that mutes the speaker and restores the previous volume. Off by default. |
| **Enable camera in Apple Home** | `robots[].camera` | Enables JPEG previews and live video while Reachy is awake. Off by default. |
| **Animation shortcuts** | `robots[].moves` | Optional shortcuts. Set the display name (`name`), the move ID (`move`) and the `emotions` or `dances` library (`library`, default `emotions`). |
| **Installed app shortcuts** | `robots[].apps` | Optional shortcuts. Set the display name (`name`) and the exact installed app ID (`app`). |
| **Awake state refresh interval (seconds)** | `pollInterval` | The refresh interval, from 5 to 300 seconds. The default is 5. |
| **FFmpeg path** | `ffmpegPath` | Optional path to FFmpeg on the Homebridge host. The default is `ffmpeg` on `PATH`. |

Place this example in the `platforms` array of `config.json` if you prefer editing JSON. Replace `<USB_HOST_LAN_IP>` with the actual local IP address of the computer connected to the Lite before saving.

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
      "moves": [{ "name": "Reachy says hello", "library": "emotions", "move": "welcoming1" }],
      "apps": [{ "name": "Talk to Reachy", "app": "reachy_mini_conversation_app" }]
    },
    {
      "id": "office",
      "name": "Office Reachy",
      "host": "<USB_HOST_LAN_IP>",
      "port": 8000
    }
  ]
}
```

Keep the robot ID and shortcut target IDs when renaming accessories to preserve their identities in Apple Home. [See the accessories and automations](Accessories-and-automations.md)
