# Build APK E-Katalog KWT Sejahtera (Capacitor). Prasyarat: Node, JDK 17+, Android SDK (ANDROID_HOME).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not $env:ANDROID_HOME) { $guess = "$env:LOCALAPPDATA\Android\Sdk"; if (Test-Path $guess) { $env:ANDROID_HOME = $guess } else { throw 'Android SDK tidak ditemukan. Install Android Studio lalu set ANDROID_HOME.' } }
if (-not (Test-Path node_modules\@capacitor\core)) { npm i --save @capacitor/core @capacitor/android; npm i -D @capacitor/cli }
if (-not (Test-Path android)) { npx cap add android }
npx cap sync android
# izinkan mikrofon/kamera/lokasi untuk telepon, foto & titik GMap
$m = 'android\app\src\main\AndroidManifest.xml'
$x = Get-Content $m -Raw
foreach ($p in 'RECORD_AUDIO','MODIFY_AUDIO_SETTINGS','CAMERA','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION') {
  if ($x -notmatch $p) { $x = $x -replace '(<manifest[^>]*>)', "`$1`n    <uses-permission android:name=`"android.permission.$p`" />" }
}
Set-Content $m $x
Push-Location android; .\gradlew.bat :app:assembleDebug --no-daemon -x :app:checkDebugAarMetadata; Pop-Location
Copy-Item android\app\build\outputs\apk\debug\app-debug.apk .\KWT-Sejahtera.apk -Force
Write-Host 'APK siap: KWT-Sejahtera.apk'
