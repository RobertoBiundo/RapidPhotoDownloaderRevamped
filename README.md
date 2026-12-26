# Rapid Photo Downloader Revamped

> [!WARNING]
> This tool has been coded using AI under human supervision.

A new cross-platform take on [Rapid Photo Downloader](https://github.com/damonlynch/rapid-photo-downloader): C# backend, React UI, Photino.NET window.

It imports from memory cards and folders: copy, verify, and remember what was imported. Cameras and phones are not supported yet. It has mainly been used on Linux; Windows builds are only checked automatically.

## Screenshots

![Gallery grouped by day and session, with job codes and timeline](screenshots/main.jpg)

![Destinations and the folders an import will create](screenshots/destinations.jpg)

![Editing the folder and file name templates](screenshots/templates.jpg)

The photos shown are CC0 images from [Wikimedia Commons](https://commons.wikimedia.org).

## Download

Builds for 64-bit x86 are on the [releases page](https://github.com/RobertoBiundo/RapidPhotoDownloaderRevamped/releases).

| File | For | ExifTool and FFmpeg |
|---|---|---|
| `-setup.exe` | Windows installer | Included |
| `-portable.zip` | Windows, no install | Included |
| `.AppImage` | Any Linux | Included |
| `.deb` | Debian, Ubuntu | Installed as dependencies |
| `.rpm` | Fedora, openSUSE | Installed as dependencies |
| `.tar.gz` | Any Linux | Install them yourself |

- Linux needs `webkit2gtk-4.1` and `libnotify`, and `perl` for the AppImage.
- Windows needs the [WebView2 runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which Windows 11 includes.
- The Windows builds are not signed, so SmartScreen warns on first run.

## Build requirements

- .NET 11 SDK
- Node.js 26
- `exiftool` and `ffmpeg` on the `PATH`
- Linux: `webkit2gtk-4.1` and `libnotify`
- ImageMagick, only to generate sample thumbnails

## Run

```sh
(cd ui && npm install && npm run build)
dotnet run --project src/PhotoImport.Host -c Release
```

| Option | Effect |
|---|---|
| `--source <folder>` | Open this folder at startup |
| `--data <folder>` | Keep the database and preview cache here instead of the user's local application data |

To see the UI with sample data instead:

```sh
sh tools/make-sample-thumbs.sh
dotnet run --project src/PhotoImport.Host -c Release -- --thumbs .bench/thumbs
```

## Check

```sh
dotnet test
(cd ui && npm run lint)
```

`sh tools/benchmark.sh` measures scrolling and memory on Linux. Build in Release first. It uses a headless Mutter display when available; set `VISIBLE=1` to watch it instead.

## Releases

GitHub Actions builds and tests the packages on every push to `develop`. Pushing a version tag also publishes them as a release:

```sh
git tag v0.1.0
git push origin v0.1.0
```

## Licence

[GPL-3.0-or-later](LICENSE), like the original.
