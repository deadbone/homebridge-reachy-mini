# Changelog

## 0.1.4

- HomeKit switch reads now time out after two seconds. Once the robot is offline, the plugin skips volume requests and resumes normal reads after the next successful status check.

## 0.1.4-beta.0

- Limit HomeKit switch reads to two seconds, including the volume check for Silent Mode.
- Report an unreachable robot immediately after detecting an outage. Log one warning and resume normal reads when a background status check succeeds.

## 0.1.3

- Publish the sleep confirmation, per-robot connection test and optional Silent Mode switch from the 0.1.3 betas.
- Add optional camera snapshots and live streaming. Camera Video starts off and remembers the user's choice.
- Update the WebRTC library `werift` to 0.29.4 and refresh the development tools.

## 0.1.3-beta.6

- Disable camera video by default. Turn on the Camera Video switch to enable previews and live video.

## 0.1.3-beta.5

- Add a per-camera switch to block live video and new snapshots. The switch defaults to off and remembers the chosen state.

## 0.1.3-beta.4

- Log camera snapshot and stream setup failures in Homebridge debug mode.

## 0.1.3-beta.3

- Advertise two HomeKit video sessions so Apple Home can request Reachy Mini camera previews and live video.

## 0.1.3-beta.2

- Add an optional HomeKit camera per robot, with JPEG previews and live video while Reachy is awake. The camera reads the robot's local WebRTC stream and uses FFmpeg on the Homebridge host.

## 0.1.3-beta.1

- Place the test button below each robot's settings and use the regular wake command when the robot is asleep.

## 0.1.3-beta.0

- Keep the Awake switch off while the robot finishes going to sleep. Report the daemon's state if sleep cannot be confirmed.
- Add a connection test for each robot in Homebridge UI. It reports the model, daemon version and wake state, or the connection error.
- Add an optional Silent Mode switch that mutes the speaker and restores the previous volume when switched off.
- Add manual beta publishing with an explicit version and a separate channel selection in GitHub Actions.

## 0.1.1

- Enable the motors before requesting the wake movement. If activation succeeds and the wake request fails, the wake movement can be retried.

## 0.1.0

- Added a Homebridge dynamic platform for Reachy Mini Wireless and USB-connected Lite robots.
- Added the wake/sleep switch, optional recorded animation shortcuts and installed app launch shortcuts.
- Added Homebridge UI settings, the custom plugin icon, and English and French setup guides.
- Added unit tests, archive verification and npm beta and stable publishing workflows.
