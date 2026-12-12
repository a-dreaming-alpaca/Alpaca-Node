# Windows PowerShell 5.1. Run the launcher in an isolated folder with a fake
# process, HTTP responses and listener. Never touch the installed services.
$ErrorActionPreference = 'Stop'
$folder = Join-Path ([IO.Path]::GetTempPath()) ('alpaca-launch-' + [guid]::NewGuid().ToString('N'))
$launcher = Join-Path $folder 'Launch-Alpaca.ps1'
$music = Join-Path $folder 'music-service.ps1'
$pidPath = Join-Path $folder 'collector.pid'

function Assert-Launch($Ok, [string]$Message) { if (-not $Ok) { throw $Message } }

function Invoke-LaunchCase([string]$Mode) {
    $child = [pscustomobject]@{ Id=4321; HasExited=$false; Killed=$false; Disposed=$false }
    $child | Add-Member ScriptMethod Kill { $this.Killed = $true }
    $child | Add-Member ScriptMethod Dispose { $this.Disposed = $true }
    $calls = @{ starts=0; probes=0 }
    function Start-Process { $calls.starts++; return $child }
    function Start-Sleep { }
    function Invoke-RestMethod {
        if (-not $calls.starts) {
            if ($Mode -eq 'existing') { return @{cpu=0; memory=@{}} }
            throw 'No existing collector.'
        }
        $calls.probes++
        if ($Mode -eq 'timeout' -or ($Mode -eq 'retry' -and $calls.probes -eq 1)) { throw 'Not ready.' }
        if ($Mode -eq 'exited') { $child.HasExited = $true }
        if ($Mode -eq 'incomplete') { return @{cpu=0} }
        return @{cpu=0; memory=@{}}
    }
    function Get-NetTCPConnection {
        if ($Mode -eq 'conflict') { return @{OwningProcess=9876} }
        return @{OwningProcess=$child.Id}
    }

    if ($Mode -eq 'pid-error') { [void][IO.Directory]::CreateDirectory($pidPath) }
    $failure = $null
    try { & $launcher } catch { $failure = $_.Exception.Message }
    if ($Mode -eq 'existing') {
        Assert-Launch (-not $failure -and !$calls.starts -and !(Test-Path -LiteralPath $pidPath)) 'Leave existing collector alone.'
        return
    }
    Assert-Launch ($calls.starts -eq 1) "$Mode should launch one child."
    if ($Mode -eq 'retry') {
        Assert-Launch (-not $failure -and $calls.probes -eq 2 -and !$child.Killed) "Retry until ready. $failure"
        Assert-Launch ([IO.File]::ReadAllText($pidPath) -eq $child.Id) 'Record the verified child PID.'
        [IO.File]::Delete($pidPath)
    } else {
        Assert-Launch ($failure -and ![IO.File]::Exists($pidPath)) "$Mode must fail without recording a PID."
        Assert-Launch ($child.Killed -eq ($Mode -ne 'exited')) "$Mode must clean up a live child only."
    }
    Assert-Launch $child.Disposed "$Mode must release the process handle."
}

try {
    [void][IO.Directory]::CreateDirectory($folder)
    [IO.File]::Copy((Join-Path (Split-Path -Parent $PSScriptRoot) 'Launch-Alpaca.ps1'), $launcher)
    [IO.File]::WriteAllText($music, 'function Start-AlpacaMusic { }')
    foreach ($case in 'existing','timeout','conflict','exited','incomplete','retry','pid-error') {
        Invoke-LaunchCase $case
    }
    'PASS: collector startup, ownership, retries and failure cleanup.'
} finally {
    if ([IO.Directory]::Exists($pidPath)) { [IO.Directory]::Delete($pidPath) }
    foreach ($path in $launcher,$music,$pidPath) { if ([IO.File]::Exists($path)) { [IO.File]::Delete($path) } }
    if ([IO.Directory]::Exists($folder)) { [IO.Directory]::Delete($folder) }
}
