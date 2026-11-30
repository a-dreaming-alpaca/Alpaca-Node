# Optional, paired loopback control for PotPlayer (Windows PowerShell 5.1).
$ErrorActionPreference = 'Stop'

function Read-MusicRequest([string]$Head) {
    $lines = $Head.Split(@("`r`n"), [StringSplitOptions]::None)
    if ($lines[0] -cnotmatch '^(?<method>[A-Z]+) (?<path>/[^ ]*) HTTP/1\.[01]$') { return }
    $request = @{ Method = $Matches.method; Path = $Matches.path; Headers = @{} }
    foreach ($line in ($lines | Select-Object -Skip 1)) {
        if ($line -cnotmatch '^([A-Za-z0-9-]+):[ \t]*([^\x00-\x08\x0a-\x1f\x7f]*)$') { return }
        $name = $Matches[1]
        if ($request.Headers.ContainsKey($name)) { return }
        $request.Headers[$name] = $Matches[2].Trim()
    }
    return $request
}

function Send-MusicReply($Client, [string]$Status, $Body, [string]$Origin) {
    $json = if ($null -ne $Body) { ConvertTo-Json -InputObject $Body -Compress -Depth 3 } else { '' }
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    $headers = @(
        "HTTP/1.1 $Status", 'Content-Type: application/json; charset=utf-8',
        "Content-Length: $($bytes.Length)", 'Cache-Control: no-store',
        'X-Content-Type-Options: nosniff', 'Connection: close', 'Vary: Origin'
    )
    if ($Origin) {
        $headers += "Access-Control-Allow-Origin: $Origin"
        if ($Status -eq '204 No Content') {
            $headers += 'Access-Control-Allow-Methods: GET, POST, OPTIONS'
            $headers += 'Access-Control-Allow-Headers: Authorization, X-Music-Confirm'
            $headers += 'Access-Control-Allow-Private-Network: true'
            $headers += 'Access-Control-Max-Age: 300'
        }
    }
    $prefix = [Text.Encoding]::ASCII.GetBytes(($headers -join "`r`n") + "`r`n`r`n")
    $stream = $Client.GetStream()
    $stream.Write($prefix, 0, $prefix.Length)
    if ($bytes.Length) { $stream.Write($bytes, 0, $bytes.Length) }
}

function Get-PublicMusicState($Music) {
    $states = @('idle', 'playing', 'paused', 'starting', 'other', 'unavailable')
    if ($Music.state -cnotin $states) { throw 'Unexpected adapter response.' }
    $title = ''
    if ($Music.state -in @('playing', 'paused')) {
        $title = ([string]$Music.title -replace '[\x00-\x1f\x7f]', ' ').Trim()
        if ($title.Length -gt 512) { $title = $title.Substring(0, 512) }
    }
    return @{ state = $Music.state; title = $title }
}

function Invoke-MusicRequest($Client, $Request) {
    if (-not $Request) { return (Send-MusicReply $Client '400 Bad Request' @{error='request'} '') }
    $headers = $Request.Headers
    if ($headers.Host -notin @("127.0.0.1:$port", "localhost:$port")) {
        return (Send-MusicReply $Client '403 Forbidden' @{error='host'} '')
    }
    $origin = $headers.Origin
    if ($headers.ContainsKey('Origin') -and $origin -cnotin $allowedOrigins) {
        return (Send-MusicReply $Client '403 Forbidden' @{error='origin'} '')
    }
    if ($headers.ContainsKey('Transfer-Encoding') -or ($headers.ContainsKey('Content-Length') -and $headers['Content-Length'] -ne '0')) {
        return (Send-MusicReply $Client '400 Bad Request' @{error='empty_body_required'} $origin)
    }
    $action = $null
    if ($Request.Path -cin @('/health', '/state')) { $method = 'GET' }
    elseif ($Request.Path -cmatch '^/action/(open|switch|pause|resume|next)$') { $method = 'POST'; $action = $Matches[1] }
    else { return (Send-MusicReply $Client '404 Not Found' @{error='route'} $origin) }

    if ($Request.Method -ceq 'OPTIONS') {
        if (-not $origin -or $headers['Access-Control-Request-Method'] -cne $method) {
            return (Send-MusicReply $Client '403 Forbidden' @{error='preflight'} $origin)
        }
        foreach ($name in ($headers['Access-Control-Request-Headers'] -split ',')) {
            if ($name -and $name.Trim() -notin @('authorization', 'x-music-confirm')) {
                return (Send-MusicReply $Client '403 Forbidden' @{error='preflight'} $origin)
            }
        }
        return (Send-MusicReply $Client '204 No Content' $null $origin)
    }
    if ($Request.Method -cne $method) {
        return (Send-MusicReply $Client '405 Method Not Allowed' @{error='method'} $origin)
    }
    if ($Request.Path -ceq '/health') {
        return (Send-MusicReply $Client '200 OK' @{service='alpaca-music';version=1} $origin)
    }
    if (-not [string]::Equals($headers.Authorization, $authorization, [StringComparison]::Ordinal)) {
        return (Send-MusicReply $Client '401 Unauthorized' @{error='pairing_required'} $origin)
    }
    try {
        if (-not $action) { $result = Get-PublicMusicState (Get-MusicState) }
        else {
            $now = $clock.ElapsedMilliseconds
            if ($lastAction.ContainsKey($action) -and ($now - $lastAction[$action]) -lt 500) {
                return (Send-MusicReply $Client '429 Too Many Requests' @{error='busy'} $origin)
            }
            if ($action -eq 'switch') {
                $confirmation = $script:pendingSwitch
                if (-not $confirmation -or $confirmation.Expires -le $now -or
                    -not [string]::Equals($confirmation.Nonce, $headers['X-Music-Confirm'], [StringComparison]::Ordinal)) {
                    return (Send-MusicReply $Client '409 Conflict' @{error='confirm_again'} $origin)
                }
                $script:pendingSwitch = $null
                $current = Get-MusicState
                if ($current.state -ne 'other' -or $current.target -cne $confirmation.Target) {
                    return (Send-MusicReply $Client '409 Conflict' @{error='confirm_again'} $origin)
                }
                $lastAction[$action] = $now
                $music = Invoke-MusicAction -Action 'switch' -ExpectedTarget $confirmation.Target
            } else {
                $script:pendingSwitch = $null
                $lastAction[$action] = $now
                $music = Invoke-MusicAction -Action $action
            }
            $result = Get-PublicMusicState $music
            if ($action -eq 'open' -and $result.state -eq 'other' -and $music.target) {
                $nonce = [Guid]::NewGuid().ToString('N')
                $script:pendingSwitch = @{Nonce=$nonce; Target=$music.target; Expires=$clock.ElapsedMilliseconds + 12000}
                $result.confirmToken = $nonce
            }
        }
    } catch {
        # Errors may contain an executable path or a media filename. Keep them local.
        return (Send-MusicReply $Client '503 Service Unavailable' @{error='unavailable'} $origin)
    }
    Send-MusicReply $Client '200 OK' $result $origin
}

function Start-MusicBridge {
    try {
        $config = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'music.local.json')) | ConvertFrom-Json
    } catch { throw 'Unable to read the local music configuration.' }
    if ($config.token -cnotmatch '\A[A-Za-z0-9_+/=\-]{32,128}\z' -or $config.token -isnot [string]) {
        throw 'A local music pairing token is required.'
    }
    $port = if ($null -ne $config.port) { [int]$config.port } else { 8766 }
    if ($port -lt 1024 -or $port -gt 65535 -or $port -eq 8765) { throw 'Invalid music bridge port.' }
    $authorization = 'Bearer ' + $config.token
    $allowedOrigins = @('null', 'file://', 'http://127.0.0.1:8765', 'http://localhost:8765')
    . (Join-Path $PSScriptRoot 'music-player.ps1')
    Initialize-MusicPlayer -PlayerPath $config.playerPath -LibraryPath $config.libraryPath
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $lastAction = @{}
    $script:pendingSwitch = $null

    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
    $listener.Server.ExclusiveAddressUse = $true
    $listener.Start(16)
    $pending = @{}
    $buffer = [byte[]]::new(8192)
    try {
        while ($true) {
            # Block in the OS while idle. A client that only sends part of a header
            # is tracked independently and never monopolizes the accept loop.
            $readable = [Collections.ArrayList]::new()
            [void]$readable.Add($listener.Server)
            foreach ($socket in $pending.Keys) { [void]$readable.Add($socket) }
            $wait = if ($pending.Count) { 250000 } else { -1 }
            [Net.Sockets.Socket]::Select($readable, $null, $null, $wait)
            foreach ($socket in $readable) {
                if ($socket -eq $listener.Server) {
                    $client = $listener.AcceptTcpClient()
                    if ($pending.Count -ge 16) { $client.Dispose(); continue }
                    $client.SendTimeout = 500
                    $pending[$client.Client] = @{Client=$client; Bytes=[IO.MemoryStream]::new(); Deadline=$clock.ElapsedMilliseconds+2500}
                    continue
                }
                $entry = $pending[$socket]
                $keep = $false
                try {
                    $count = $socket.Receive($buffer)
                    if (!$count) { continue }
                    $entry.Bytes.Write($buffer, 0, $count)
                    if ($entry.Bytes.Length -gt $buffer.Length) {
                        Send-MusicReply $entry.Client '431 Request Header Fields Too Large' @{error='headers'} ''
                        continue
                    }
                    $text = [Text.Encoding]::ASCII.GetString($entry.Bytes.GetBuffer(), 0, $entry.Bytes.Length)
                    $end = $text.IndexOf("`r`n`r`n", [StringComparison]::Ordinal)
                    if ($end -lt 0) { $keep = $true; continue }
                    if ($end + 4 -ne $text.Length) {
                        Send-MusicReply $entry.Client '400 Bad Request' @{error='empty_body_required'} ''
                        continue
                    }
                    Invoke-MusicRequest $entry.Client (Read-MusicRequest $text.Substring(0, $end))
                } catch [IO.IOException] {
                    # Client closed a tab in flight.
                } catch [Net.Sockets.SocketException] {
                } finally {
                    if (-not $keep) { $pending.Remove($socket); $entry.Bytes.Dispose(); $entry.Client.Dispose() }
                }
            }
            foreach ($socket in @($pending.Keys)) {
                $entry = $pending[$socket]
                if ($clock.ElapsedMilliseconds -ge $entry.Deadline) {
                    $pending.Remove($socket); $entry.Bytes.Dispose(); $entry.Client.Dispose()
                }
            }
        }
    } finally {
        foreach ($entry in $pending.Values) { $entry.Bytes.Dispose(); $entry.Client.Dispose() }
        $listener.Stop()
    }
}

Start-MusicBridge
