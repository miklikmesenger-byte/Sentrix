# Sentrix Mod Studio 1.0

[Windows x64 portable launcher](downloads/Sentrix-Mod-Studio.exe?raw=true) · [Linux Mint / Debian package](downloads/Sentrix-Mod-Studio.deb?raw=true) · [SHA-256](downloads/SHA256SUMS)

Linux dev 6 is a native Python GTK 3 application. Windows dev 2 opens the offline page in your default browser. No account or running server required.

* On Mint, download the DEB and run `sudo apt install ./Sentrix-Mod-Studio.deb` in the download folder. Find Sentrix Mod Studio in the application menu.
* On Windows, run the unsigned EXE. It writes the bundled page to `%LOCALAPPDATA%\Sentrix-Mod-Studio-1.0.html` on each launch. Remove that page and the launcher to uninstall.
* Alternatively open a downloaded copy of index.html directly.

The six initial examples illustrate Fabric mod compatibility for Mako 1.21.11. Drop Fabric JARs up to 64 MiB each to inspect metadata without running Java. This tool cannot translate Java into WebAssembly. For AppleSkin it can enable an existing saturation setting in a separate copy of your Mako JSON. Back up your original, close Mako and review the copy before replacing anything.

## Saving Fabric mods on Linux

**Import JARs** stores full Fabric files under `$XDG_DATA_HOME/sentrix-mod-studio/jars/` (normally `~/.local/share/sentrix-mod-studio/jars/`). **My mods** reopens these copies at startup. Each unique file gets a SHA-256 folder. **Save original JAR** exports an unchanged copy to a new path. To remove an imported copy, delete its file in this folder and refresh My mods. The source file stays where it was. Reimport files selected before dev 6 once. Examples contain metadata only.

## Local MPK export on Linux

Choose **Minecraft version** or type an exact numeric release. The default is 1.8.9. Other targets including 1.21.11 are experimental. The selection sets the MPK manifest and suggested filename. It does not change the game client, translate code or add loader support.

**Saturation demo MPK** builds [Sentrix Saturation](downloads/Sentrix-Saturation.mpk?raw=true), a separate HUD showing the server-provided saturation value on a 0–20 bar. It uses an independent implementation selected by Fabric ID. No AppleSkin code, tooltips or preview calculations are included.

**Export bundled MPK** supports JARs already containing a standalone Peakstone API 1 module, manifest and icon at the root, in peakstone/ or META-INF/peakstone/. Required filenames are mod.wasm, manifest.json and icon.png. The port must explicitly list the selected version in its manifest, require no external assets, and use only HUD, input, player state or config permissions. Only import modules you trust. Extraction checks packaging, without running or certifying third-party code.

Use Mods → Add mod in a compatible 1.8.9 launcher. The [client loader](https://github.com/makoclient/makoclient/blob/main/crates/mako-client/src/peakstone_mods.rs) targets 1.8.9. For 1.21.11 try the built-in saturation setting. The generated module has been tested with simulated host functions only.

## Rebuild

From this directory on x86-64 Debian 13 with GCC 14, GNU binutils, Python 3 and dpkg, run `sh build.sh`. Outputs are in build/. The Windows build uses the Microsoft x64 ABI and GNU PE linker. The temporary DLL stubs only generate import libraries and are never distributed. Run `node test_mpk.cjs` to test the packaged HUD with a simulated host. Run `/usr/bin/python3 test_linux.py` with python3-gi and gir1.2-gtk-3.0 for the Linux package and `node test.cjs` with Node 24 for offline logic and embedded file checks. For release testing also run the launcher on Windows and check desktop integration on Mint.
