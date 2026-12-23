#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh win.sh
root=build/deb
mkdir -p "$root/DEBIAN" "$root/usr/share/applications" "$root/usr/share/sentrix-mod-studio" "$root/usr/bin"
cat > "$root/DEBIAN/control" <<'END'
Package: sentrix-mod-studio
Version: 1.0.0~dev2
Architecture: all
Maintainer: Sentrix <365615065+miklikmesenger-byte@users.noreply.github.com>
Suggests: xdg-utils | libglib2.0-bin
Section: utils
Priority: optional
Description: Offline Fabric mod compatibility checker for Mako
 Reads Fabric metadata and exports an edited Mako saturation setting.
 Opens a local page in your default web browser.
END
cat > "$root/usr/bin/sentrix-mod-studio" <<'END'
#!/bin/sh
page=/usr/share/sentrix-mod-studio/index.html
if command -v gio >/dev/null && gio open "$page"; then exit 0; fi
if command -v xdg-open >/dev/null && xdg-open "$page"; then exit 0; fi
for browser in firefox chromium google-chrome; do
    if command -v "$browser" >/dev/null; then exec "$browser" "$page"; fi
done
echo "Open $page in a web browser." >&2
exit 1
END
chmod 755 "$root/usr/bin/sentrix-mod-studio"
install -m644 index.html "$root/usr/share/sentrix-mod-studio/index.html"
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
sha256sum Sentrix-Mod-Studio.exe Sentrix-Mod-Studio.deb > SHA256SUMS
