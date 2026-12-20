#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
rev=$(node -p "require('./package.json').linuxRevision")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$rev" =~ ^[1-9][0-9]*$ ]]
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
chmod 0755 "$stage"
install -d "$stage/DEBIAN" "$stage/usr/bin" "$stage/opt/sentrix-eclipse"
cp -a dist/linux-unpacked/. "$stage/opt/sentrix-eclipse/"
test -x "$stage/opt/sentrix-eclipse/sentrix-eclipse"
test -x "$stage/opt/sentrix-eclipse/resources/bin/sentrix-scanner"
# Chrome uses this root-owned helper on hosts with restricted user namespaces.
chmod 4755 "$stage/opt/sentrix-eclipse/chrome-sandbox"
ln -s /opt/sentrix-eclipse/sentrix-eclipse "$stage/usr/bin/sentrix-eclipse"
install -Dm644 packaging/linux/sentrix-eclipse.desktop "$stage/usr/share/applications/sentrix-eclipse.desktop"
install -Dm644 packaging/linux/sentrix-eclipse.svg "$stage/usr/share/icons/hicolor/scalable/apps/sentrix-eclipse.svg"
cat > "$stage/DEBIAN/control" <<CONTROL
Package: sentrix-eclipse
Version: $version-$rev
Section: utils
Priority: optional
Architecture: amd64
Maintainer: Sentrix <miklikmesenger-byte@users.noreply.github.com>
Homepage: https://github.com/miklikmesenger-byte/Sentrix
Depends: libc6 (>= 2.35), libgtk-3-0 | libgtk-3-0t64, libnss3, libasound2 | libasound2t64, libxss1, libxtst6, libgbm1, libx11-xcb1, libnotify4, libdrm2, libxkbcommon0, xdg-utils, iproute2
Installed-Size: $(du -sk "$stage/opt" | cut -f1)
Description: Sentrix Eclipse desktop file inspector
 Local static scans, archive inspection and Minecraft log diagnostics.
CONTROL
dpkg-deb --root-owner-group -Zxz -z4 --build "$stage" "dist/Sentrix-Eclipse-$version-linux.$rev-amd64.deb"
