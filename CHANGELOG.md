# Changelog

## 2027-01-02 — Stable release for switch recovery and camera privacy

- Keep saved switches and automations when the robot list is missing or settings are invalid. Pause every robot sharing a duplicate ID until each has a unique ID.
- Disable the public STUN fallback, cancel pending snapshots when a robot sleeps or disconnects, and reject incomplete stream keys.
- Keep raw daemon replies and video signalling data out of error logs.

## 2027-01-02 — Beta safeguards for saved switches

- Pause all robots sharing an ID so commands and saved camera permissions cannot go to the wrong robot.
- Warn about invalid `camera` and `silentMode` values and keep the affected switches unavailable until corrected.
- Preserve switches when the robot list is missing. An explicit empty list still removes them.

## 2027-01-01 — Beta for configuration recovery and camera privacy

- Keep unmatched switches unavailable while settings have errors, preserving rooms and automations.
- Disable the WebRTC library's default public STUN server. Discard pending snapshots when the robot goes offline or falls asleep. Reject incomplete video session keys safely.
- Keep raw daemon replies and signalling errors out of logs. Refresh the development dependencies used by ESLint.

## 2026-12-17 — Package metadata and documentation

- Use the public alias for package authorship and copyright. Refer to the manifest for compatibility and to npm for releases.

## 2026-12-17 — Offline recovery

- HomeKit switch reads now time out after two seconds. Once the robot is offline, the plugin skips volume requests and resumes normal reads after the next successful status check.

## 2026-12-16 — Beta read timeouts

- Limit HomeKit switch reads to two seconds, including the volume check for Silent Mode.
- Report an unreachable robot immediately after detecting an outage. Log one warning and resume normal reads when a background status check succeeds.

## 2026-12-16 — Sleep, audio and camera controls

- Publish the sleep confirmation, per-robot connection test and optional Silent Mode switch from the betas.
- Add optional camera snapshots and live streaming. Camera Video starts off and remembers the user's choice.
- Update the WebRTC library `werift` and refresh the development tools.

## 2026-12-10 — Camera defaults

- Disable camera video by default. Turn on the Camera Video switch to enable previews and live video.

## 2026-12-10 — Camera switch

- Add a per-camera switch to block live video and new snapshots. The switch defaults to off and remembers the chosen state.

## 2026-12-10 — Camera diagnostics

- Log camera snapshot and stream setup failures in Homebridge debug mode.

## 2026-12-10 — Concurrent video sessions

- Advertise two HomeKit video sessions so Apple Home can request Reachy Mini camera previews and live video.

## 2026-12-09 — Camera preview

- Add an optional HomeKit camera per robot, with JPEG previews and live video while Reachy is awake. The camera reads the robot's local WebRTC stream and uses FFmpeg on the Homebridge host.

## 2026-12-09 — Wake test button

- Place the test button below each robot's settings and use the regular wake command when the robot is asleep.

## 2026-12-09 — Sleep confirmation

- Keep the Awake switch off while the robot finishes going to sleep. Report the daemon's state if sleep cannot be confirmed.
- Add a connection test for each robot in Homebridge UI. It reports the model, daemon version and wake state, or the connection error.
- Add an optional Silent Mode switch that mutes the speaker and restores the previous volume when switched off.
- Add manual beta publishing with an explicit version and a separate channel selection in GitHub Actions.

## Motor activation

- Enable the motors before requesting the wake movement. If activation succeeds and the wake request fails, the wake movement can be retried.

## 2026-12-05 — Initial platform

- Added a Homebridge dynamic platform for Reachy Mini Wireless and USB-connected Lite robots.
- Added the wake/sleep switch, optional recorded animation shortcuts and installed app launch shortcuts.
- Added Homebridge UI settings, the custom plugin icon, and English and French setup guides.
- Added unit tests, archive verification and npm beta and stable publishing workflows.
