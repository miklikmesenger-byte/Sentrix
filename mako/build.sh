#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh win.sh
root=build/deb
mkdir -p "$root/DEBIAN" "$root/usr/share/applications" "$root/usr/share/sentrix-mako" "$root/usr/bin"
cat > "$root/DEBIAN/control" <<'END'
Package: sentrix-mako
Version: 1.0.0~dev1
Architecture: all
Maintainer: Sentrix <365615065+miklikmesenger-byte@users.noreply.github.com>
Depends: xdg-utils
Section: utils
Priority: optional
Description: Offline Fabric mod compatibility checker for Mako
 Reads Fabric metadata and exports an edited Mako saturation setting.
 Opens a local page in your default web browser.
END
cat > "$root/usr/bin/sentrix-mako" <<'END'
#!/bin/sh
exec xdg-open /usr/share/sentrix-mako/index.html
END
chmod 755 "$root/usr/bin/sentrix-mako"
install -m644 index.html "$root/usr/share/sentrix-mako/index.html"
cat > "$root/usr/share/applications/sentrix-mako.desktop" <<'END'
[Desktop Entry]
Type=Application
Name=Sentrix Mako
Comment=Check Fabric mod compatibility with Mako
Exec=sentrix-mako
Icon=applications-games
Categories=Game;Utility;
Terminal=false
END
export SOURCE_DATE_EPOCH=1797984000
dpkg-deb --root-owner-group --build "$root" build/Sentrix-Mako.deb
cd build
sha256sum Sentrix-Mako.exe Sentrix-Mako.deb > SHA256SUMS
