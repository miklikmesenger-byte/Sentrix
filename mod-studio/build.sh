#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh win.sh
root=build/native
mkdir -p "$root/DEBIAN" "$root/usr/share/applications" "$root/usr/share/sentrix-mod-studio" "$root/usr/bin"
cat > "$root/DEBIAN/control" <<'END'
Package: sentrix-mod-studio
Version: 1.0.0~dev5
Architecture: all
Maintainer: Sentrix <365615065+miklikmesenger-byte@users.noreply.github.com>
Depends: python3 (>= 3.8), python3-gi, gir1.2-gtk-3.0
Section: utils
Priority: optional
Description: Offline Fabric mod compatibility checker for Mako
 Reads Fabric metadata and exports an edited Mako saturation setting.
 Uses a native GTK 3 window and works offline.
END
install -m755 studio.py "$root/usr/bin/sentrix-mod-studio"
python3 mpk.py
install -m644 mpk.py "$root/usr/share/sentrix-mod-studio/mpk.py"
install -m644 examples.json "$root/usr/share/sentrix-mod-studio/examples.json"
cat > "$root/usr/share/applications/sentrix-mod-studio.desktop" <<'END'
[Desktop Entry]
Type=Application
Name=Sentrix Mod Studio
Comment=Check Fabric mod compatibility with Mako
Exec=sentrix-mod-studio
Icon=applications-games
Categories=Utility;
Terminal=false
END
export SOURCE_DATE_EPOCH=1797984000
dpkg-deb -Zgzip --root-owner-group --build "$root" build/Sentrix-Mod-Studio.deb
cd build
sha256sum Sentrix-Mod-Studio.exe Sentrix-Mod-Studio.deb Sentrix-Saturation.mpk > SHA256SUMS
