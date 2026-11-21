param(
  [switch]$Launch,
  [int]$Wait = 10,
  [string]$Device = '192.168.31.172:5555'
)

$ErrorActionPreference = 'Stop'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

$proj = Split-Path $PSScriptRoot -Parent
$tmp = Join-Path $proj 'tmp'
New-Item -ItemType Directory -Force $tmp | Out-Null

adb start-server | Out-Null
adb connect $Device 2>$null | Out-Null
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
  $out = adb -s $Device shell echo ready 2>$null
  if ($out -match 'ready') { $ready = $true; break }
  Start-Sleep -Milliseconds 500
}
if (-not $ready) {
  Write-Host 'Device not reachable. Check Wi-Fi and adb connect.'
  exit 1
}

# let the phone reach Metro over USB/Wi-Fi adb
adb -s $Device reverse tcp:8081 tcp:8081 | Out-Null

if ($Launch) {
  adb -s $Device shell am force-stop host.exp.exponent | Out-Null
  Start-Sleep -Milliseconds 800
  adb -s $Device shell am start -a android.intent.action.VIEW -d 'exp://127.0.0.1:8081' -p host.exp.exponent | Out-Null
  $focused = $false
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 1000
    $w = adb -s $Device shell dumpsys window 2>$null
    if ($w -match 'host\.exp\.exponent') { $focused = $true; break }
  }
  if (-not $focused) {
    Write-Host 'Expo Go did not come to foreground'
    exit 1
  }
  Start-Sleep -Seconds $Wait
}

$target = Join-Path $tmp 'shot.png'
for ($i = 0; $i -lt 3; $i++) {
  adb -s $Device shell screencap -p /sdcard/jz.png | Out-Null
  adb -s $Device pull /sdcard/jz.png $target | Out-Null
  if ((Test-Path $target) -and ((Get-Item $target).Length -gt 1000)) { break }
  Start-Sleep -Seconds 1
}

if ((Test-Path $target) -and ((Get-Item $target).Length -gt 1000)) {
  Write-Host ('screenshot: ' + $target)
} else {
  Write-Host 'screenshot failed'
  exit 1
}
