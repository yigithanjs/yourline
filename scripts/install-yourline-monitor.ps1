$ErrorActionPreference = 'Stop'
$task = 'Yourline - Backup and database monitor'
$ops = Join-Path $env:LOCALAPPDATA 'YourlineOps'
$node = Join-Path $env:ProgramFiles 'nodejs/node.exe'
$runner = Join-Path $ops 'yourline-ops.mjs'
$existing = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
if ($existing -and ($existing.Actions.WorkingDirectory -ne $ops -or $existing.State -eq 'Running')) { throw "Task name in use or running" }
if (!(Test-Path -LiteralPath $node)) { throw "Install Node.js 24 first" }
New-Item -ItemType Directory -Path $ops -Force |Out-Null
Copy-Item -LiteralPath "$PSScriptRoot/yourline-ops.mjs","$PSScriptRoot/yourline-notify.ps1" -Destination $ops
if (!(Test-Path -LiteralPath "$ops/credentials.dpapi")) {
  $url = Read-Host 'Confirm production Supabase origin (https://PROJECT.supabase.co)'
  & $node $runner install $url
  if ($LASTEXITCODE) { throw "Install failed" }
}
if (!(Test-Path -LiteralPath $runner) -or !(Test-Path -LiteralPath "$ops/credentials.dpapi")) { throw "Missing protected configuration" }
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $ops + '\yourline-notify.ps1"') -WorkingDirectory $ops
$account = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
$repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(58) -RepetitionInterval (New-TimeSpan -Hours 1)
$login = New-ScheduledTaskTrigger -AtLogOn -User $account
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 25) -RestartCount 1 -RestartInterval (New-TimeSpan -Minutes 15)
Register-ScheduledTask -Force -TaskName $task -Action $action -Principal $principal -Trigger @($repeat,$login) -Settings $settings -Description 'Hourly database metrics and encrypted daily application backup for Yourline. Reports in YourlineBackups/automatic.' |Select-Object TaskName,State
Start-ScheduledTask -TaskName $task