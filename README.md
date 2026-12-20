# Sentrix Eclipse

Created by MrMajk. Sentrix runs local file checks and helps diagnose Minecraft crashes on Linux and Windows x64.

**[Download the latest Windows version](https://github.com/miklikmesenger-byte/Sentrix/releases/latest)** · [All releases](https://github.com/miklikmesenger-byte/Sentrix/releases) · [Stable source](https://github.com/miklikmesenger-byte/Sentrix/tree/eclipse-4.0) · [Developer source](https://github.com/miklikmesenger-byte/Sentrix/tree/eclipse-dev)

## Linux x64 downloads for 4.4.0

[Debian / Ubuntu / Mint installer](https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.4.0-linux.1/Sentrix-Eclipse-4.4.0-linux.1-amd64.deb) · [Portable AppImage](https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.4.0-linux.1/Sentrix-Eclipse-4.4.0-linux.1-x86_64.AppImage) · [Linux source](https://github.com/miklikmesenger-byte/Sentrix/tree/eclipse-linux) · [Installation guide](https://github.com/miklikmesenger-byte/Sentrix/releases/tag/v4.4.0-linux.1) · [SHA-256 checksums](https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.4.0-linux.1/SHA256SUMS)

This first Linux preview is for Intel and AMD x64 PCs. For Debian 12 or later, Ubuntu 22.04 or later and compatible Mint systems, open the .deb and select **Install**. Linux updates require manual installation.

## Windows x64 downloads for 4.4.0

[Installer](https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.4.0/Sentrix-Eclipse-Setup-4.4.0-x64.exe) · [Portable ZIP](https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.4.0/Sentrix-Eclipse-Portable-4.4.0-x64.zip) · [Source ZIP](https://github.com/miklikmesenger-byte/Sentrix/archive/refs/tags/v4.4.0.zip) · [Release notes](https://github.com/miklikmesenger-byte/Sentrix/releases/tag/v4.4.0)

## What's new in 4.4

- Scan Downloads or Minecraft mods in one click. Inspect ZIP and JAR files up to two nested levels deep.
- Check Minecraft logs locally and see the matching line and suggested fix.
- Drop files and folders, check the publisher of an EXE, search your results and export reports.

### Update from 4.3.0 on Windows

Open **Overview → Check for updates → Download update → Install and restart** in the installed app. Stay on the stable channel. No Dev Mode login is needed.

For a new installation, open [the stable release](https://github.com/miklikmesenger-byte/Sentrix/releases/latest), expand **Assets** and choose the **Setup** EXE. For a portable copy, choose **Portable** and update it manually. Eclipse runs without Java.

Linux and Windows builds are unsigned. Static checks can miss threats. Keep your antivirus enabled.

[Read the Eclipse guide](https://github.com/miklikmesenger-byte/Sentrix/blob/eclipse-4.0/README-ECLIPSE.md) · [View the 4.4 developer preview](https://github.com/miklikmesenger-byte/Sentrix/releases/tag/v4.4.0-dev.4)

---

## Earlier version 3.5.0 — Project Nova
- [Portable ZIP](https://raw.githubusercontent.com/miklikmesenger-byte/Sentrix/main/downloads/Sentrix-3.5-Nova-Portable.zip)
- [Standalone JAR](https://raw.githubusercontent.com/miklikmesenger-byte/Sentrix/main/downloads/Sentrix-3.5-Nova.jar)
- [Testing report](releases/3.5.0.md)

Java 21 required. Extract the portable ZIP and run Start-Sentrix.bat (Windows) or Start-Sentrix.sh (Linux).
Nova adds result search, visible flagged selection, CSV export, scan ETA, refreshed file picker, additional Minecraft crash diagnoses and Nova cobalt theme.
267 assertions passed on headless Linux. Windows desktop gestures and live hosted updates remain unverified. Static analysis cannot guarantee safety.

SHA-256 (JAR): `d9597ae927dc6673e0983a3269497aa49425642079937e0a67aa83a41431eb01`
SHA-256 (portable ZIP): `4f8c195a11187caafd3f31224b3b34f58d958ebb1a7a03ce46bb6be7e6f97541`

## Previous versions
- [3.4 Phantom JAR](https://raw.githubusercontent.com/miklikmesenger-byte/Sentrix/main/downloads/Sentrix-3.4-Phantom.jar)
- [3.4 release notes](https://github.com/miklikmesenger-byte/Sentrix/releases/tag/v3.4.0)
