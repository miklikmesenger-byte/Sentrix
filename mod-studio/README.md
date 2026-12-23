# Sentrix Mod Studio 1.0

[Windows x64 portable launcher](downloads/Sentrix-Mod-Studio.exe?raw=true) · [Linux Mint / Debian package](downloads/Sentrix-Mod-Studio.deb?raw=true) · [SHA-256](downloads/SHA256SUMS)

Linux dev 3 is a native Python GTK 3 application. Windows dev 2 opens the offline page in your default browser. No account or running server required.

* On Mint, download the DEB and run `sudo apt install ./Sentrix-Mod-Studio.deb` in the download folder. Find Sentrix Mod Studio in the application menu.
* On Windows, run the unsigned EXE. It writes the bundled page to `%LOCALAPPDATA%\Sentrix-Mod-Studio-1.0.html` on each launch. Remove that page and the launcher to uninstall.
* Alternatively open a downloaded copy of index.html directly.

The six initial examples illustrate Fabric mod compatibility for Mako 1.21.11. Drop Fabric JARs up to 64 MiB each to inspect metadata without running Java. This tool cannot translate Java into WebAssembly. For AppleSkin it can enable an existing saturation setting in a separate copy of your Mako JSON. Back up your original, close Mako and review the copy before replacing anything.

## Rebuild

From this directory on x86-64 Debian 13 with GCC 14, GNU binutils, Python 3 and dpkg, run `sh build.sh`. Outputs are in build/. The Windows build uses the Microsoft x64 ABI and GNU PE linker. The temporary DLL stubs only generate import libraries and are never distributed. Run `/usr/bin/python3 test_linux.py` with python3-gi and gir1.2-gtk-3.0 for the Linux package and `node test.cjs` with Node 24 for offline logic and embedded file checks. For release testing also run the launcher on Windows and check desktop integration on Mint.
