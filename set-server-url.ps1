# Atur URL server cloud 24 jam permanen ke APK lalu rebuild KWT-Sejahtera.apk
# Contoh pemakaian: .\set-server-url.ps1 https://kwt-sejahtera.onrender.com
param([Parameter(Mandatory=$true)][string]$ServerUrl)
$ErrorActionPreference = 'Stop'
$url = $ServerUrl.Trim().TrimEnd('/')
if ($url -notmatch '^https?://') { throw 'URL harus diawali https:// atau http://' }

Set-Location $PSScriptRoot
$appJs = Join-Path $PSScriptRoot 'public\app.js'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$txt = [System.IO.File]::ReadAllText($appJs)
$txt = [regex]::Replace($txt, "const DEFAULT_SERVER = '[^']*';", "const DEFAULT_SERVER = '$url';")
[System.IO.File]::WriteAllText($appJs, $txt, $utf8NoBom)
Write-Host "DEFAULT_SERVER diatur ke: $url"

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
npx cap sync android
Push-Location android
.\gradlew.bat :app:assembleDebug --offline --no-daemon -x :app:checkDebugAarMetadata
Pop-Location
Copy-Item android\app\build\outputs\apk\debug\app-debug.apk .\KWT-Sejahtera.apk -Force
Write-Host "Selesai! KWT-Sejahtera.apk sekarang permanen terhubung ke $url"
