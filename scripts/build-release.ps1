# Author::ImaadUllahKhanYameen
# Tests, then builds the signed Play bundle: apk\WatchNext-<version>.aab
# Create the upload key once yourself (docs\PUBLISHING.md).
Set-Location -LiteralPath (Split-Path $PSScriptRoot)
if (-not (Test-Path android\key.properties)) { throw 'No android\key.properties yet. Create the upload key first (docs\PUBLISHING.md).' }
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\jbr-21.0.11"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
function Assert-Ok($what) { if ($LASTEXITCODE) { throw "$what failed" } }
$env:VITE_WIKI_PICTURES = 'off'   # Wikipedia film posters are for private testing only; the store build uses TMDB
npm.cmd test; Assert-Ok 'unit tests'
npm.cmd run build; Assert-Ok 'web build'
python tests\e2e.py; Assert-Ok 'browser tests'
npx.cmd cap sync android; Assert-Ok 'sync'
Push-Location android; .\gradlew.bat bundleRelease --no-daemon -q; $code = $LASTEXITCODE; Pop-Location
if ($code) { throw 'gradle failed' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Force apk | Out-Null
$out = "apk\WatchNext-$version.aab"
Copy-Item android\app\build\outputs\bundle\release\app-release.aab $out -Force
$signer = & "$env:JAVA_HOME\bin\keytool.exe" -printcert -jarfile $out | Select-String 'Owner|SHA256'
if (-not $signer) { throw "$out is not signed" }
$signer
python scripts\check_release.py
Write-Host "Bundle: $((Resolve-Path $out).Path)"
