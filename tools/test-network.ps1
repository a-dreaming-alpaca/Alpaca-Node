# Synthetic adapter counters only. Skip local traffic and campus configuration.
$ErrorActionPreference = 'Stop'
$script:bootTime = [datetime]::UtcNow
function Get-Content { throw 'No persisted telemetry in this fixture.' }
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'telemetry-extra.ps1')

function Assert-Rates($Previous, $Current, $Seconds, $Rx, $Tx, $Label) {
    $rates = Get-NetworkRates $Previous $Current $Seconds
    if ($rates.interfaces -ne $Current.Count -or $rates.rx -ne $Rx -or $rates.tx -ne $Tx) {
        throw "$Label failed. Got $($rates | ConvertTo-Json -Compress)"
    }
}

$wired = @{ wired=@{rx=100; tx=200} }
$wifi = @{ wifi=@{rx=400; tx=900} }
$both = @{ wired=$wired.wired; wifi=$wifi.wifi }
$next = @{ wired=@{rx=140; tx=260}; wifi=@{rx=420; tx=910} }
$reset = @{ wired=@{rx=5; tx=220} }
Assert-Rates @{} @{} 2 $null $null 'No active interfaces'
Assert-Rates @{} $wired 2 $null $null 'First sample'
Assert-Rates $wired $wired 2 0 0 'Measured idle'
Assert-Rates $wired $wifi 2 $null $null 'Adapter replacement'
Assert-Rates $wired $both 2 $null $null 'Adapter addition'
Assert-Rates $both $wifi 2 $null $null 'Adapter removal'
Assert-Rates $both $next 3 20 23.3 'Sum adapter deltas and round once'
Assert-Rates $wired $reset 2 $null $null 'Receive counter reset'
Assert-Rates $reset @{wired=@{rx=35;tx=220}} 2 15 0 'First interval after reset'
Assert-Rates $wifi @{wifi=@{rx=450;tx=0}} 2 $null $null 'Send counter reset'
Assert-Rates $both $next 0 $null $null 'Zero interval'
Assert-Rates $both $next -1 $null $null 'Clock moved backwards'
Write-Output 'PASS: network baselines, real idle, adapter changes, aggregation, reset and clock jumps.'
