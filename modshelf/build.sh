#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build/native/usr/share/icons/hicolor/scalable/apps
root=build/native
mkdir -p "$root/DEBIAN" "$root/usr/share/applications" "$root/usr/share/modshelf" "$root/usr/bin"
cat > "$root/DEBIAN/control" <<'END'
Package: modshelf
Version: 1.0.0
Architecture: all
Maintainer: Sentrix <365615065+miklikmesenger-byte@users.noreply.github.com>
Depends: python3 (>= 3.8), python3-gi, gir1.2-gtk-3.0
Section: utils
Priority: optional
Description: Offline Fabric mod compatibility checker for Mako
 Saves original Fabric JARs, ZIP backups and bundled Peakstone ports.
 Uses a native GTK 3 window and works offline.
END
install -m755 studio.py "$root/usr/bin/modshelf"

install -m644 mpk.py "$root/usr/share/modshelf/mpk.py"
install -m644 modshelf.svg "$root/usr/share/icons/hicolor/scalable/apps/modshelf.svg"
cat > "$root/usr/share/applications/modshelf.desktop" <<'END'
[Desktop Entry]
Type=Application
Name=ModShelf
Comment=Check Fabric mod compatibility with Mako
Exec=modshelf
Icon=modshelf
Categories=Utility;
Terminal=false
END
export SOURCE_DATE_EPOCH=1797984000
dpkg-deb -Zgzip --root-owner-group --build "$root" build/ModShelf-1.0.0.deb
cd build
sha256sum ModShelf-1.0.0.deb > SHA256SUMS
