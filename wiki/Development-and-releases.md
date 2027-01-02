# Development and releases

[Overview](English.md) · [Français](Developpement-et-publication.md)

## Validate a change

```sh
npm ci
npm run lint
npm test
npm run verify:pack
```

The tests use simulated robots and HomeKit characteristics. The archive check opens the `.tgz` to verify compiled code, the Homebridge UI schema, the icon, the license and both READMEs. CI runs these checks on each supported Node.js release. [View GitHub Actions runs](https://github.com/deadbone/homebridge-reachy-mini/actions)

## Beta and stable channels

| Trigger | Result |
| --- | --- |
| Open or update an in-repository pull request ready for review | A test version on the npm `beta` tag and a GitHub prerelease. |
| Run **Publish to npm** manually with `beta` and an exact version | Publishes that version to the npm `beta` tag and creates a GitHub prerelease. |
| Merge an in-repository pull request into `main` | A patch version bump and publication on the npm `latest` tag, with a matching `vX.Y.Z` tag and GitHub release. |
| Stable tag or explicit `stable` run from `main` | Publication of the stable version declared in `package.json`. A stable tag must match the package version. |

Publishing uses GitHub Actions as a trusted publisher for the `deadbone/homebridge-reachy-mini` repository and `publish.yml` workflow. [Publish workflow](https://github.com/deadbone/homebridge-reachy-mini/blob/main/.github/workflows/publish.yml) · [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)

After publication, Homebridge UI offers updates on the **Plugins** tab. From the command line, use `npm install -g homebridge-reachy-mini@latest` for stable or `npm install -g homebridge-reachy-mini@beta` for beta, then restart Homebridge.

## Homebridge certification

Certification requires a separate application and review.

The plugin provides a dynamic platform, Homebridge UI settings and a 512 × 512 pixel icon. Certification and display of the icon on the catalog tile are managed by the Homebridge team. The code uses the Apache license. [Homebridge certification process](https://github.com/homebridge/plugins#certified-by-homebridge) · [License](https://github.com/deadbone/homebridge-reachy-mini/blob/main/LICENSE)

## Release history

### Switch recovery and camera privacy

- Keep saved switches and automations when the robot list is missing or settings are invalid. Pause every robot sharing a duplicate ID until each has a unique ID.
- Disable the public STUN fallback, cancel pending snapshots when a robot sleeps or disconnects, and reject incomplete stream keys.
- Keep raw daemon replies and video signalling data out of error logs.

### Offline recovery

- HomeKit switch reads now time out after two seconds. Once the robot is offline, the plugin skips volume requests and resumes normal reads after the next successful status check.

### Beta read timeouts

- Limit HomeKit switch reads to two seconds, including the volume check for Silent Mode.
- Report an unreachable robot immediately after detecting an outage. Log one warning and resume normal reads when a background status check succeeds.

### Sleep, audio and camera controls

- Publish the sleep confirmation, per-robot connection test and optional Silent Mode switch from the betas.
- Add optional camera snapshots and live streaming. Camera Video starts off and remembers the user's choice.
- Update the WebRTC library `werift` and refresh the development tools.

### Camera preview

- Added an optional camera per robot in Apple Home, with JPEG previews and live video while Reachy is awake.

### Wake test button

- Moved the test button below each robot's settings and added wake-up to the test for sleeping robots.

### Sleep confirmation

- The Awake switch stays off while Reachy finishes going to sleep.
- Homebridge UI can test each robot's connection before saving.
- The optional Silent Mode switch mutes the speaker and restores its previous volume.
- GitHub Actions can publish an explicit beta version from a manual run.

### Motor activation

- The plugin enables the motors before requesting the wake movement. If the daemon rejects the movement after activation, the wake command can be retried from Apple Home.

### Initial platform

- Added support for Reachy Mini Wireless and USB-connected Lite.
- Added a wake/sleep switch and optional shortcuts for animations and installed apps.
- Added Homebridge UI settings, the plugin icon and English and French documentation.
- Added unit tests, archive verification and npm beta and stable workflows.

[GitHub releases](https://github.com/deadbone/homebridge-reachy-mini/releases) · [Changelog](https://github.com/deadbone/homebridge-reachy-mini/blob/main/CHANGELOG.md)
