#!/usr/bin/env bash
# Builds the Linux packages into dist/. Usage: packaging/linux.sh <version>
# The UI must be built first: (cd ui && npm ci && npm run build)
set -euo pipefail

version=${1:?usage: packaging/linux.sh <version>}
cd "$(dirname "$0")/.."

name=rapid-photo-downloader-revamped
exiftool_version=13.71
exiftool_sha=271030b6882de268b7a6b45d62289b549b1560bb2803df135c421b78f62856c7
appimagetool_version=1.9.1
appimagetool_sha=ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0
nfpm_version=2.49.2
nfpm_sha=494554fc9105c0bcea5c5e8e6cb9b4ac155ff5b22f27501c9e9e8d8803ca1c15
ffmpeg_url=https://github.com/BtbN/FFmpeg-Builds/releases/download/latest
ffmpeg_name=ffmpeg-n9.1-latest-linux64-lgpl-9.1

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Shown on the run's summary page when run by GitHub Actions.
set -E
trap 'echo "::error::linux.sh line $LINENO: $BASH_COMMAND"' ERR

fetch() {
    curl -sSfL --retry 5 --retry-all-errors -o "$1" "$2" || {
        echo "::error::Download failed: $2"
        return 1
    }
}

verified() {
    fetch "$1" "$2"
    echo "$3  $1" | sha256sum --check --quiet
}

rm -rf dist
mkdir -p dist
app=$work/app
dotnet publish src/PhotoImport.Host -c Release -r linux-x64 --self-contained -p:Version="$version" -o "$app"
rm "$app"/*.pdb
cp LICENSE "$app/"

tar -C "$work" --transform "s/^app/$name-$version/" -czf "dist/$name-$version-linux-x64.tar.gz" app

verified "$work/nfpm.tar.gz" \
    "https://github.com/goreleaser/nfpm/releases/download/v$nfpm_version/nfpm_${nfpm_version}_Linux_x86_64.tar.gz" \
    "$nfpm_sha"
tar -C "$work" -xzf "$work/nfpm.tar.gz" nfpm
# nfpm does not expand variables inside the file list.
sed "s|\${APP}|$app|" packaging/nfpm.yaml > "$work/nfpm.yaml"
for format in deb rpm; do
    VERSION=$version "$work/nfpm" package --config "$work/nfpm.yaml" --packager "$format" --target dist/
done

# The AppImage carries ExifTool and FFmpeg. The app looks beside itself before searching PATH.
appdir=$work/AppDir
lib=$appdir/usr/lib/$name
mkdir -p "$lib" "$appdir/usr/share/applications" "$appdir/usr/share/icons/hicolor/256x256/apps"
cp -r "$app/." "$lib/"

verified "$work/exiftool.tar.gz" \
    "https://github.com/exiftool/exiftool/archive/refs/tags/$exiftool_version.tar.gz" "$exiftool_sha"
tar -C "$work" -xzf "$work/exiftool.tar.gz"
cp -r "$work/exiftool-$exiftool_version/exiftool" "$work/exiftool-$exiftool_version/lib" "$lib/"

# This build is replaced daily, so its checksum comes from the same release.
fetch "$work/$ffmpeg_name.tar.xz" "$ffmpeg_url/$ffmpeg_name.tar.xz"
fetch "$work/checksums.sha256" "$ffmpeg_url/checksums.sha256"
(cd "$work" && grep " $ffmpeg_name.tar.xz\$" checksums.sha256 | sha256sum --check --quiet)
tar -C "$work" -xJf "$work/$ffmpeg_name.tar.xz"
cp "$work/$ffmpeg_name/bin/ffmpeg" "$lib/"
cp "$work/$ffmpeg_name/LICENSE.txt" "$lib/ffmpeg-LICENSE.txt"

cp "packaging/$name.desktop" "$appdir/"
cp "packaging/$name.desktop" "$appdir/usr/share/applications/"
cp packaging/icon.png "$appdir/$name.png"
cp packaging/icon.png "$appdir/usr/share/icons/hicolor/256x256/apps/$name.png"
ln -s "usr/lib/$name/$name" "$appdir/AppRun"

verified "$work/appimagetool" \
    "https://github.com/AppImage/appimagetool/releases/download/$appimagetool_version/appimagetool-x86_64.AppImage" \
    "$appimagetool_sha"
chmod +x "$work/appimagetool"
ARCH=x86_64 "$work/appimagetool" --appimage-extract-and-run --no-appstream \
    "$appdir" "dist/$name-$version-x86_64.AppImage"

ls -l dist
