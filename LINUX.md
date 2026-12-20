# Sentrix Eclipse 4.4 for Linux

This first Linux build targets 64-bit Intel and AMD PCs. Choose one package. You can scan Windows EXEs, Linux executables, JARs, archives and other local files without running them.

## Install on Ubuntu, Mint or Debian

Download the amd64 .deb from the Linux release. Open it in your software installer and choose Install. If you prefer the terminal, open a terminal in the folder containing the download and run the following command.

    sudo apt install ./Sentrix-Eclipse-4.4.0-linux.1-amd64.deb

Launch **Sentrix Eclipse** from your applications menu. The package targets glibc 2.35 or newer. Run the application as your regular user.

## Run the AppImage

Download the x86_64 AppImage. In its file properties allow execution as a program and open it. Alternatively, in the download folder run these two commands.

    chmod +x Sentrix-Eclipse-4.4.0-linux.1-x86_64.AppImage
    ./Sentrix-Eclipse-4.4.0-linux.1-x86_64.AppImage

The portable build requires desktop libraries, FUSE 2 and a working Chromium sandbox. If your system restricts unprivileged user namespaces, use the .deb on supported systems. Keep sandbox protections enabled.

## What to expect

- The native Rust scanner reports the file type, SHA-256, matching indicators and partial scans. Linux AppImages, Debian and RPM packages get a raw byte scan. Recursive inspection covers ZIP-based archives, including JAR files. Static checks do not prove safety.
- **Minecraft** looks in ~/.minecraft/mods and ~/.minecraft/logs/latest.log. For Modrinth and other custom instances use **Choose folder** or **Choose log**.
- **Scan Downloads** follows the system Downloads directory. The local TCP monitor uses ss from iproute2. Windows publisher checks are unavailable on Linux.
- **Check for updates** reads the Linux release list on GitHub. Choose **Linux downloads** to install an updated .deb or replace your AppImage. This build is unsigned. SHA256SUMS lists the package checksums.
- Quarantine moves a regular file on the same filesystem and removes its execution permissions while stored. Restoration reinstates standard permission bits. Files with multiple hard links are excluded from quarantine. History and settings stay in your Linux user profile.

## Build from source

Use the eclipse-linux branch, Node.js 24, Rust stable, dpkg-deb, librsvg2-bin, and the Electron desktop libraries on Linux x86_64.

    cargo test --release --manifest-path scanner/Cargo.toml
    cargo build --release --manifest-path scanner/Cargo.toml
    npm install
    npm test
    npm run dist:linux
    npm run smoke:desktop

The GitHub workflow includes desktop tests on a virtual display and verifies the scanner inside both package formats before publishing a separate Linux prerelease.
