# ModShelf 1.0.0

[Linux Mint package](downloads/ModShelf-1.0.0.deb?raw=true) · [SHA-256](downloads/SHA256SUMS)

Install with `sudo apt install ./ModShelf-1.0.0.deb` in the download folder. Run `modshelf` or choose ModShelf from the applications menu. This separate application starts empty and leaves Sentrix Mod Studio and its data alone.

Drop Fabric JARs up to 64 MiB each onto the window. ModShelf saves full copies in `~/ModShelf/Mods`, grouped by content hash so files with the same name can coexist. Use **Open folder** to see them. **Save original JAR** copies a selected file. **Save all as ZIP** creates a dated backup with one folder per unique file. Extract it to a new folder to recover the original JARs.

Minecraft version defaults to 1.21.11. It filters bundled ports during MPK export. Only 1.8.9 has a verified loader target. Java-only mods still require Fabric. ModShelf cannot translate Java into WebAssembly. Only install third-party code you trust.

Build with `sh build.sh` and test with `/usr/bin/python3 test.py` on Debian or Mint with dpkg, Python 3, python3-gi and gir1.2-gtk-3.0 installed.
