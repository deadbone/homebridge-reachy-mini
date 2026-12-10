# Accessories and automations in Apple Home

[Overview](English.md) · [Français](Accessoires-et-automatisations.md)

| Accessory | Action in Apple Home |
| --- | --- |
| **Awake switch** | Turn it on to request the wake movement, or off to request sleep. The switch stays off while the motion completes. It returns to the reported motor state if the daemon cannot confirm sleep. |
| **Silent Mode** | Enable the switch per robot in the plugin settings. It mutes the speaker and restores its previous volume if the speaker is still muted when the switch is turned off. This requires the daemon's speaker volume API. |
| **Camera** | Enable it per robot. Add the separate camera accessory in Apple Home using the setup code in the Homebridge log. Previews and live video are available while Reachy is awake. [Camera setup](https://github.com/deadbone/homebridge-reachy-mini#camera-setup) |
| **Block Camera** | Off by default. Turn it on to stop live video and block new previews for that robot. The setting is remembered after restart. |
| **Animation shortcut** | Turn it on to play the selected move while Reachy is awake and idle. The switch returns to Off after dispatch. |
| **App shortcut** | Turn it on to start the installed app while the robot is idle. The switch returns to Off after dispatch. Stop the app in Reachy Mini Control. |

The plugin checks the robot app lock and current moves before sending a command. The app launch route keeps existing sessions in control. An accepted animation request means the daemon scheduled it. The Awake switch is refreshed from the daemon's state.

## Examples

- **Good night.** Add the Awake switch to the Good Night scene with its state set to Off. Reachy goes to sleep if it is idle.
- **Greeting.** Create an animation shortcut using the `emotions` library and the `welcoming1` move. Turn it on in an arrival automation. Reachy must already be awake when the greeting plays.
- **Conversation on demand.** Install a conversation app in Reachy Mini Control. Add a shortcut with the exact app ID, name it “Talk to Reachy” and activate it in Apple Home or a Siri scene.

The [official move catalog](https://github.com/pollen-robotics/reachy_mini_homeassistant#move-catalog-reference) lists the available animation IDs. For apps, use the `name` returned by `GET /api/apps/list-available/installed`. If a command fails, see [Troubleshooting](Troubleshooting.md).
