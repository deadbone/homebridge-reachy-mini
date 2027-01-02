# Troubleshooting

[Overview](English.md) · [Français](Depannage.md)

## Switches show No Response after editing settings

In the beta, Homebridge retains unmatched switches while the plugin reports configuration warnings. Check the log, correct the settings and restart with the original IDs. A clean configuration removes unused switches. A malformed daemon reply produces a short error without the response text.

- **Duplicate ID** — Every robot sharing the ID stays inactive, including its camera. Restore each robot’s original ID. Reordering the list does not resolve the conflict.
- **Invalid option** — In JSON, use `true` or `false` without quotes for `camera` and `silentMode`. Only the invalid option is disabled. The plugin retains the video preference and saved volume.
- **Missing `robots` field** — Restore the list to recover the switches. Use `"robots": []` only to remove them all.

Use a trusted network for HTTP and WebSocket signalling. The beta disables the default public STUN server. A snapshot waiting for robot status is cancelled if the robot goes offline or falls asleep.

## The robot is unavailable in Apple Home

If you turn the robot off, Apple Home can show **No Response** for Awake, Silent Mode and shortcuts. The plugin logs the outage once, skips volume requests during offline reads and reconnects on the next successful status check. Checks run every five seconds by default (`pollInterval`).

1. Check that the robot has power. For Lite, also check the USB cable and confirm the daemon is running.
2. From Homebridge's network environment, run `curl http://HOST:8000/api/daemon/status`. Replace `HOST` and the port with the values from your [configuration](Configuration.md).
3. Check that the JSON contains `type: "daemon_status"`, `state: "running"` and a `backend_status.motor_control_mode` value. The daemon must be reachable from Homebridge, including when Homebridge runs in a VM or container.
4. If `reachy-mini.local` does not resolve for a Wireless, use the robot's local IP address. For a remote Lite, use the USB computer's IP address and confirm the daemon listens on that address.

Then check the **Logs** in Homebridge UI. Plugin messages generally start with the configured robot name.

## Reachy rejects a command

| Symptom | What to check |
| --- | --- |
| The robot is reported as busy or moving | Wait for the move to finish. Stop the app or close the active session in Reachy Mini Control if needed. |
| An animation is rejected while Reachy is asleep | Wake the robot, wait for the switch to reflect its state and trigger the animation again. |
| A shortcut fails with `HTTP 404` | Check the move or app ID and confirm that the route appears in the daemon's `/docs` page. For animations, also check the selected library. |
| An app shortcut fails with `HTTP 400` | Check that the app is installed and that its ID matches the `name` returned by `GET /api/apps/list-available/installed`. See the Reachy Mini log for the reason. |
| A second robot or a shortcut is missing | Check that each robot has a distinct ID and address, and each shortcut on a robot targets a distinct action. The log reports duplicate and invalid entries. |

Shortcuts return to Off after dispatch. The Awake switch synchronizes with the motor state at the configured refresh interval.

If the issue persists, include the robot model, the Reachy Mini daemon, Homebridge and Node.js versions and the relevant log excerpt. Remove private addresses and other private data before posting. [Report an issue](https://github.com/deadbone/homebridge-reachy-mini/issues)
