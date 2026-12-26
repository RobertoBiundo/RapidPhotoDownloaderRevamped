# Builds the Windows portable zip and installer into dist/. Usage: packaging/windows.ps1 <version>
# The UI must be built first: (cd ui; npm ci; npm run build). Needs Inno Setup 6.
param([Parameter(Mandatory)][string]$Version)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot '..')

# Shown on the run's summary page when run by GitHub Actions.
trap {
    Write-Host "::error::windows.ps1 line $($_.InvocationInfo.ScriptLineNumber): $($_.Exception.Message)"
    break
}

$name = 'rapid-photo-downloader-revamped'
$exiftoolVersion = '13.71'
$exiftoolSha = '5f3fbd6803f8e5850aa7c998e3d482b7c3cd6bd2729d642cfa3d7fd85953bd09'
$ffmpegUrl = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest'
$ffmpegName = 'ffmpeg-n9.1-latest-win64-lgpl-9.1'

$work = (New-Item -ItemType Directory (Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid()))).FullName

function Get-Download($file, $url) {
    curl.exe -sSfL --retry 5 --retry-all-errors -o "$work\$file" $url
}

function Assert-Sha($file, $expected) {
    if ((Get-FileHash "$work\$file" -Algorithm SHA256).Hash -ne $expected) {
        throw "Checksum mismatch: $file"
    }
}

if (Test-Path dist) { Remove-Item dist -Recurse -Force }
$app = "$PWD\dist\app"
dotnet publish src/PhotoImport.Host -c Release -r win-x64 --self-contained "-p:Version=$Version" -o $app
Remove-Item "$app\*.pdb"
Copy-Item LICENSE $app

# ExifTool and FFmpeg sit beside the app, where Windows looks before searching PATH.
Get-Download exiftool.zip "https://sourceforge.net/projects/exiftool/files/exiftool-${exiftoolVersion}_64.zip/download"
Assert-Sha exiftool.zip $exiftoolSha
Expand-Archive "$work\exiftool.zip" $work
Copy-Item "$work\exiftool-${exiftoolVersion}_64\exiftool(-k).exe" "$app\exiftool.exe"
Copy-Item "$work\exiftool-${exiftoolVersion}_64\exiftool_files" $app -Recurse

# This build is replaced daily, so its checksum comes from the same release.
Get-Download ffmpeg.zip "$ffmpegUrl/$ffmpegName.zip"
Get-Download checksums.sha256 "$ffmpegUrl/checksums.sha256"
$line = Select-String -Path "$work\checksums.sha256" -SimpleMatch " $ffmpegName.zip"
Assert-Sha ffmpeg.zip ($line.Line -split '\s+')[0]
Expand-Archive "$work\ffmpeg.zip" $work
Copy-Item "$work\$ffmpegName\bin\ffmpeg.exe" $app
Copy-Item "$work\$ffmpegName\LICENSE.txt" "$app\ffmpeg-LICENSE.txt"

Compress-Archive "$app\*" "dist\$name-$Version-windows-x64-portable.zip"

$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
& $iscc /Qp "/DVersion=$Version" "/DSource=$app" packaging\installer.iss

Remove-Item $work -Recurse -Force
Get-ChildItem dist -File
