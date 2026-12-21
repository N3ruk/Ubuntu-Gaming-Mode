# Ubuntu Gaming Mode

<p align="center">
  <a href="docs/assets/ugm-logo.png"><img src="docs/assets/ugm-logo.png" alt="UGM logo — cyberpunk gamer penguin" width="280" height="280"></a>
</p>

**English** | [Español](README_es.md)

**Play Steam games with a controller, without leaving Ubuntu.**

Ubuntu Gaming Mode (UGM) is free and open source. It adds a dedicated gaming
session inspired by SteamOS to Ubuntu Desktop, with Steam Big Picture and
Gamescope. Play from the couch, then return to your usual desktop without
switching operating systems.

[**↓ Download UGM 2.8.7**](https://github.com/N3ruk/Ubuntu-Gaming-Mode/releases/latest) ·
[Installation guide](docs/installation.md) ·
[Documentation](docs/README.md)

## Start here

1. **Check the requirements:** Ubuntu Desktop 26.04 (64-bit amd64), with GNOME/GDM and Steam installed.
2. **Install UGM:** download the `.deb` and `SHA256SUMS` from the same release and follow the [installation guide](docs/installation.md). Decky add-ons are optional.
3. **Enter Gaming Mode:** open **Return to Gaming Mode** from Ubuntu. To leave, choose **Switch to Desktop** in Steam.

## What you can do with UGM

- **Play from the couch.** Switch between Gaming Mode and the desktop, adjust HDMI/DisplayPort volume with your controller on supported Steam builds, and use the DualShock 4 touchpad as a mouse back on the desktop.
- **Make the most of your display.** Use HDR and variable refresh rate (VRR) on compatible hardware. Bluetooth-controller wake and variable rate shading (VRS) are additional options; VRS depends on the GPU and game.
- **Control Spotify in Gaming Mode.** **UGM Spotify** is a separate Decky add-on. With the Spotify client installed, control playback, tracks, shuffle and volume.

### UGM Options · four tools in one Decky add-on

| Tool | What it does |
| --- | --- |
| **Sharp Filter** | The default **Sharp** filter uses **SGSR** (Snapdragon Game Super Resolution) instead of **AMD FSR**; you can switch back to FSR or use **NVIDIA NIS** from the add-on. |
| **Downsampling** | Adjust sharpness when reducing an image rendered above the screen resolution, such as 4K to 1440p. This is UGM’s own Gamescope filter, separate from the upscaling filters. |
| **Video Output** | Choose which screen Gaming Mode uses without returning to the desktop. |
| **Non-Steam** | Add shortcuts to external games and apps in your Steam library, with optional Proton for Windows executables. |

---

[Changelog](CHANGELOG.md) ·
[Known issues](docs/known-issues.md) ·
[Uninstall](docs/uninstall-and-rollback.md) ·
[Development](docs/development.md) ·
[MIT license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md)

An independent project, not affiliated with Valve or Canonical.
