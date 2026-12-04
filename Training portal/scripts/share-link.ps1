<#
  Opens the portal to the internet through a temporary Cloudflare link (https://….trycloudflare.com).

    powershell -ExecutionPolicy Bypass -File scripts\share-link.ps1          start (or restart)
    powershell -ExecutionPolicy Bypass -File scripts\share-link.ps1 -Stop    take the link down

  The link only works while this computer is on and these two programs run, and it changes every
  time you start it. It is for trying the portal out; for real use, deploy it (see README, "Deploy").
  It uses the same data as the local copy (./data), so accounts and content carry over.
#>
param([switch]$Stop, [int]$Port = 3000)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root 'data\share-link'
$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cloudflared) { $cloudflared = 'C:\Program Files (x86)\cloudflared\cloudflared.exe' }

function Stop-Portal {
  # Only processes belonging to this project: the Next.js server and the cloudflared link to its port.
  Get-CimInstance Win32_Process | Where-Object {
    ($_.Name -eq 'node.exe' -and $_.CommandLine -like "*$root*" -and $_.CommandLine -match 'next') -or
    ($_.Name -eq 'cloudflared.exe' -and $_.CommandLine -like "*localhost:$Port*")
  } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1
}

Stop-Portal
if ($Stop) { Write-Host 'The public link is down.'; return }

New-Item -ItemType Directory -Force $logs | Out-Null
$tunnelLog = Join-Path $logs 'tunnel.log'
$serverLog = Join-Path $logs 'server.log'
Remove-Item $tunnelLog, $serverLog -ErrorAction SilentlyContinue

if (-not (Test-Path (Join-Path $root '.next\BUILD_ID'))) {
  Write-Host 'Building the portal (first run only)…'
  Push-Location $root; npm run build; Pop-Location
}

# 1. Start the tunnel and read its address.
Start-Process -FilePath $cloudflared -ArgumentList @('tunnel', '--no-autoupdate', '--url', "http://localhost:$Port") `
  -RedirectStandardError $tunnelLog -RedirectStandardOutput (Join-Path $logs 'tunnel.out.log') -WindowStyle Hidden
$url = $null
for ($i = 0; $i -lt 60 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $tunnelLog) {
    $m = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
    if ($m) { $url = $m.Matches[0].Value }
  }
}
if (-not $url) { Stop-Portal; throw "Cloudflare didn't return a link. See $tunnelLog" }

# 2. Start the portal in production mode, telling it its public address (used in emails and invites).
$env:NODE_ENV = 'production'
$env:APP_URL = "$url/careers"   # the portal lives under /careers (src/lib/base-path.ts)
$env:PORT = "$Port"
$node = (Get-Command node).Source
Start-Process -FilePath $node -ArgumentList @("`"$root\node_modules\next\dist\bin\next`"", 'start', '-p', "$Port") `
  -WorkingDirectory $root -RedirectStandardOutput $serverLog -RedirectStandardError (Join-Path $logs 'server.err.log') -WindowStyle Hidden

$ready = $false
for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
  Start-Sleep -Seconds 1
  try { $ready = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://localhost:$Port/careers/sales-rep").StatusCode -eq 200 } catch { }
}
if (-not $ready) { Stop-Portal; throw "The portal didn't start. See $serverLog" }

Set-Content -Path (Join-Path $logs 'link.txt') -Value $url -Encoding utf8
Write-Host ''
Write-Host "Public link:  $url"
Write-Host "  Job page:   $url/careers/sales-rep"
Write-Host "  Admin:      $url/careers/admin"
Write-Host ''
Write-Host 'To take it down: powershell -ExecutionPolicy Bypass -File scripts\share-link.ps1 -Stop'
