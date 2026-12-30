param([switch]$TestAlert)
$ErrorActionPreference = 'Stop'
$homeDir = Join-Path $HOME 'YourlineBackups\automatic'
$flag = Join-Path $homeDir 'last-alert.txt'
$result = 1
if (!$TestAlert) {
  try {
    & "$env:ProgramFiles\nodejs\node.exe" "$PSScriptRoot\yourline-ops.mjs" run | Out-Null
    $result = $LASTEXITCODE
  } catch { $result = 1 }
  if ($result -eq 0) {
    if (Test-Path -LiteralPath $flag) { Remove-Item -LiteralPath $flag }
    exit 0
  }
  if ((Test-Path -LiteralPath $flag) -and (Get-Item -LiteralPath $flag).LastWriteTime -gt (Get-Date).AddHours(-6)) { exit $result }
}
$message = if ($TestAlert) { 'Test notification. No action needed.' } else { 'Check the backup and database monitor in YourlineBackups\automatic\status.json and Task Scheduler.' }
$duration = if ($TestAlert) { 4 } else { 30 }
$shell = New-Object -ComObject WScript.Shell
$answer = $shell.Popup($message, $duration, 'Yourline maintenance', 64)
if ($TestAlert) { Write-Output "Windows timed alert returned $answer"; exit 0 }
Set-Content -LiteralPath $flag -Value (Get-Date -Format o)
exit $result
