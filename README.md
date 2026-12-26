# Photo Import (working name)

A new cross-platform take on [Rapid Photo Downloader](https://github.com/damonlynch/rapid-photo-downloader): C# backend, React UI, Photino.NET window.

It imports from memory cards and folders: copy, verify, and remember what was imported. Cameras and phones are not supported yet. It has only been tried on Linux.

## Requirements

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
