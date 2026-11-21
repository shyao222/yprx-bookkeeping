$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

adb start-server | Out-Null
for ($i = 0; $i -lt 20; $i++) {
  if ((adb devices) -match '\sdevice') { break }
  Start-Sleep -Milliseconds 500
}

Write-Host '=== crash buffer ==='
adb logcat -d -b crash 2>$null | Select-Object -Last 40

Write-Host ''
Write-Host '=== js errors ==='
adb logcat -d -t 400 2>$null | Select-String -Pattern 'ReactNativeJS|FATAL|Unable to resolve|Invariant Violation' | Select-Object -Last 30
