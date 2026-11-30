# Optional sidecar for the two Alpaca launchers. Its lifetime is independent of PotPlayer.
function Get-AlpacaMusicProcess {
    $record = Join-Path $PSScriptRoot 'music-bridge.pid'
    if (-not (Test-Path -LiteralPath $record)) { return }
    $processId = 0
    if (-not [int]::TryParse([IO.File]::ReadAllText($record), [ref]$processId) -or $processId -le 0) { return }
    $expected = Join-Path $PSScriptRoot 'music-bridge.ps1'
    $process = Get-CimInstance Win32_Process -Filter "ProcessId=$processId" -ErrorAction Stop
    if ($process -and $process.Name -eq 'powershell.exe' -and
        $process.CommandLine -match ('(?i)\s-File\s+"' + [regex]::Escape($expected) + '"\s*$')) {
        return $process
    }
}

function Start-AlpacaMusic {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'music.local.json'))) { return }
    if (Get-AlpacaMusicProcess) { return }
    $scriptPath = Join-Path $PSScriptRoot 'music-bridge.ps1'
    $arguments = '-NoProfile -STA -ExecutionPolicy Bypass -File "' + $scriptPath + '"'
    $process = Start-Process powershell.exe -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $PSScriptRoot 'music-bridge-error.log')
    try {
        for ($attempt = 0; $attempt -lt 20; $attempt++) {
            if ($process.HasExited) { throw 'Music helper exited. See music-bridge-error.log.' }
            try { $health = Invoke-RestMethod 'http://127.0.0.1:8766/health' -TimeoutSec 1 -ErrorAction Stop }
            catch { $health = $null }
            if ($health.service -eq 'alpaca-music' -and $health.version -eq 1) {
                $listener = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 8766 -State Listen -ErrorAction Stop
                if ($listener.OwningProcess -ne $process.Id) { throw 'Port 8766 is already in use.' }
                [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'music-bridge.pid'), [string]$process.Id)
                Write-Host 'Alpaca music helper is ready.'
                return
            }
            Start-Sleep -Milliseconds 250
        }
        throw 'Music helper did not become ready.'
    } catch {
        if (-not $process.HasExited) { $process.Kill() }
        throw
    } finally { $process.Dispose() }
}

function Stop-AlpacaMusic {
    $process = Get-AlpacaMusicProcess
    if ($process) {
        Stop-Process -Id $process.ProcessId -ErrorAction Stop
        Wait-Process -Id $process.ProcessId -Timeout 5 -ErrorAction SilentlyContinue
    }
    $record = Join-Path $PSScriptRoot 'music-bridge.pid'
    if (Test-Path -LiteralPath $record) { Remove-Item -LiteralPath $record }
}
