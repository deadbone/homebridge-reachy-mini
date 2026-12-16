# Install the plugin

[Overview](English.md) · [Français](Installer.md)

## Prerequisites

- A Reachy Mini **Wireless** on the local network or a **Lite** connected over USB with its power adapter plugged in.
- Homebridge `^1.8.0 || ^2.0.0` and Node.js `^22.12.0 || ^24.0.0 || ^26.0.0`. With Node.js 26, use Homebridge 2.5.0 or later.
- A Reachy Mini daemon that exposes motor state, the robot app lock and move routes. App shortcuts also require `/api/apps/start-app/<id>/no-evict`. The daemon's `/docs` page lists the routes available in your version. [Reachy Mini API reference](https://huggingface.co/docs/reachy_mini/en/API/rest-api)
- Firmware `1.16.0` was tested on a Reachy Mini Wireless, including camera snapshots and live video.

## From Homebridge UI or npm

To install the stable release, run this command on the Homebridge host and then restart Homebridge.

```sh
npm install -g homebridge-reachy-mini@latest
```

To try a beta release, replace `@latest` with `@beta`.

## From source

To install from the repository, clone it and build the npm archive.

```sh
git clone https://github.com/deadbone/homebridge-reachy-mini.git
cd homebridge-reachy-mini
npm ci
npm pack
```

On the Homebridge host, install the `.tgz` with `npm install -g ./homebridge-reachy-mini-0.1.0.tgz`, using the actual archive name. Restart Homebridge, then [add your robot](Configuration.md).
