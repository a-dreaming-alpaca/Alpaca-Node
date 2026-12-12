$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'music-service.ps1')
try { Start-AlpacaMusic } catch { Write-Warning "Music controls unavailable: $_" }
$endpoint = 'http://127.0.0.1:8765/metrics'
$existing = $null
try {
    $existing = Invoke-RestMethod $endpoint -TimeoutSec 10
} catch { }
if ($existing) {
    if ($null -ne $existing.cpu -and $null -ne $existing.memory) { Write-Host 'ALPACA collector is already running.'; exit 0 }
    throw 'Port 8765 is occupied by another application.'
}
$collector = Join-Path $PSScriptRoot 'collector.ps1'
$arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $collector + '"'
$process = Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $PSScriptRoot 'collector-error.log') -RedirectStandardOutput (Join-Path $PSScriptRoot 'collector-output.log')
try {
    for ($attempt = 0; $attempt -lt 6; $attempt++) {
        Start-Sleep -Milliseconds 500
        if ($process.HasExited) { throw 'Collector could not start. See collector-error.log in this folder.' }
        try { $data = Invoke-RestMethod $endpoint -TimeoutSec 12 }
        catch { continue }
        if ($null -eq $data.cpu -or $null -eq $data.memory) { continue }

        # Another launcher may have acquired the port while this child started.
        $listeners = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 8765 -State Listen -ErrorAction Stop)
        if ($listeners.Count -ne 1 -or $listeners[0].OwningProcess -ne $process.Id -or $process.HasExited) {
            throw 'The new collector did not acquire port 8765.'
        }
        [System.IO.File]::WriteAllText((Join-Path $PSScriptRoot 'collector.pid'), [string]$process.Id)
        Write-Host 'ALPACA collector is ready. Preview: http://127.0.0.1:8765'
        exit 0
    }
    throw 'Collector has not returned data. See collector-error.log for details.'
} catch {
    if (-not $process.HasExited) { $process.Kill() }
    throw
} finally { $process.Dispose() }
