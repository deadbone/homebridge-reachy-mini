# Install the plugin

[Overview](English.md) · [Français](Installer.md)

## Prerequisites

- A Reachy Mini **Wireless** on the local network or a **Lite** connected over USB with its power adapter plugged in.
- Check `engines` in [`package.json`](https://github.com/deadbone/homebridge-reachy-mini/blob/main/package.json) for supported Homebridge and Node.js releases. Use a Node.js release supported by your Homebridge installation.
- A Reachy Mini daemon that exposes motor state, the robot app lock and move routes. App shortcuts also require `/api/apps/start-app/<id>/no-evict`. The daemon's `/docs` page lists the routes available in your version. [Reachy Mini API reference](https://huggingface.co/docs/reachy_mini/en/API/rest-api)
- Camera snapshots and live video were tested on a Reachy Mini Wireless.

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

On the Homebridge host, install the `.tgz` with `npm install -g ./package.tgz`, using the actual archive name. Restart Homebridge, then [add your robot](Configuration.md).
