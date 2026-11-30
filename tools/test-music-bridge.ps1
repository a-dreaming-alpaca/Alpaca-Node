# Exercise the live loopback transport against a fake player in an isolated directory.
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$fixture = Join-Path $tempRoot ('alpaca-music-bridge-test-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($fixture)
$utf8 = [Text.UTF8Encoding]::new($false)

function Exchange([string]$Method, [string]$Path, [hashtable]$Headers = @{}, [switch]$Unpaired) {
    $allHeaders = @{ Host = "127.0.0.1:$port"; Origin = 'null' }
    if (-not $Unpaired) { $allHeaders.Authorization = "Bearer $token" }
    foreach ($key in $Headers.Keys) { $allHeaders[$key] = $Headers[$key] }
    $lines = @("$Method $Path HTTP/1.1") + @($allHeaders.GetEnumerator() | ForEach-Object { "$($_.Key): $($_.Value)" })
    $client = [Net.Sockets.TcpClient]::new()
    try {
        $client.Connect('127.0.0.1', $port)
        $client.ReceiveTimeout = 2000
        $stream = $client.GetStream()
        $request = [Text.Encoding]::ASCII.GetBytes(($lines -join "`r`n") + "`r`n`r`n")
        $stream.Write($request, 0, $request.Length)
        $reader = [IO.StreamReader]::new($stream, [Text.Encoding]::UTF8)
        $raw = $reader.ReadToEnd()
        if ($raw -notmatch '^HTTP/1\.1 (\d{3}) ') { throw 'Invalid HTTP reply' }
        $status = [int]$Matches[1]
        $parts = $raw -split "`r`n`r`n", 2
        $body = if ($parts[1]) { $parts[1] | ConvertFrom-Json }
        return @{Status=$status; Body=$body; Headers=$parts[0]}
    } finally { $client.Dispose() }
}

function Check($Value, $Expected, $Description) {
    if ($Value -ne $Expected) { throw "FAIL: $Description, got '$Value', expected '$Expected'" }
}

$service = $null
$slowClient = $null
try {
    $portProbe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $portProbe.Start()
    $port = $portProbe.LocalEndpoint.Port
    $portProbe.Stop()
    $token = [Guid]::NewGuid().ToString('N')
    $mockPath = Join-Path $fixture 'mock-state'
    $config = @{playerPath='stub'; libraryPath=$mockPath; token=$token; port=$port} | ConvertTo-Json
    [IO.File]::WriteAllText((Join-Path $fixture 'music.local.json'), $config, $utf8)
    Copy-Item -LiteralPath (Join-Path $projectRoot 'music-bridge.ps1') -Destination $fixture
    [IO.File]::WriteAllText($mockPath, 'movie-a', $utf8)
    $stub = @'
function Initialize-MusicPlayer($PlayerPath, $LibraryPath) { $script:fixtureState = $LibraryPath }
function Get-MusicState {
    $item = [IO.File]::ReadAllText($script:fixtureState)
    if ($item -like 'movie-*') { return @{state='other'; target=$item; title='private video'} }
    return @{state=$item; title='Example song'}
}
function Invoke-MusicAction($Action, $ExpectedTarget) {
    if ($Action -eq 'switch' -and (Get-MusicState).target -ceq $ExpectedTarget) { [IO.File]::WriteAllText($script:fixtureState,'playing') }
    if ($Action -eq 'pause') { [IO.File]::WriteAllText($script:fixtureState,'paused') }
    if ($Action -eq 'resume') { [IO.File]::WriteAllText($script:fixtureState,'playing') }
    return Get-MusicState
}
'@
    [IO.File]::WriteAllText((Join-Path $fixture 'music-player.ps1'), $stub, $utf8)
    $entry = Join-Path $fixture 'music-bridge.ps1'
    $service = Start-Process powershell.exe -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -File "' + $entry + '"') -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $fixture 'stderr')
    $ready = $false
    for ($i = 0; $i -lt 50; $i++) {
        if ($service.HasExited) { throw ('Test bridge exited: ' + [IO.File]::ReadAllText((Join-Path $fixture 'stderr'))) }
        try { $ready = (Exchange 'GET' '/health' -Unpaired).Body.service -ceq 'alpaca-music' }
        catch { $lastHealthError = $_.Exception.Message }
        if ($ready) { break }
        Start-Sleep -Milliseconds 100
    }
    if (-not $ready) { throw "Test bridge did not become ready. $lastHealthError" }
    $slowClient = [Net.Sockets.TcpClient]::new('127.0.0.1', $port)
    $partial = [Text.Encoding]::ASCII.GetBytes("GET /state HTTP/1.1`r`n")
    $slowClient.GetStream().Write($partial, 0, $partial.Length)
    $preflight = Exchange 'OPTIONS' '/action/open' @{'Access-Control-Request-Method'='POST'; 'Access-Control-Request-Headers'='authorization'} -Unpaired
    Check $preflight.Status 204 'authorized origin preflight while a previous request is incomplete'
    Check ($preflight.Headers -match 'Access-Control-Allow-Origin: null') $true 'opaque origin preflight'
    Check (Exchange 'GET' '/state' -Unpaired).Status 401 'state requires pairing'
    Check (Exchange 'POST' '/action/open' -Unpaired).Status 401 'post requires pairing'
    Check (Exchange 'GET' '/state' @{Host='not-local.invalid'}).Status 403 'only literal loopback host'
    $foreign = Exchange 'GET' '/state' @{Origin='https://example.org'}
    Check $foreign.Status 403 'deny unknown web origin'
    Check ($foreign.Headers -match 'Access-Control-Allow-Origin') $false 'forbidden origin receives no CORS grant'
    Check (Exchange 'GET' '/action/open').Status 405 'GET cannot launch'
    Check (Exchange 'POST' '/action/unknown').Status 404 'fixed action list'
    Check (Exchange 'POST' '/action/open' @{'Content-Length'='2'}).Status 400 'no action parameters'
    Check (Exchange 'POST' '/action/switch').Status 409 'no switch without confirmation'
    $other = Exchange 'GET' '/state'
    Check $other.Body.state 'other' 'another video is present'
    Check $other.Body.title '' 'no title disclosure for unrelated media'
    Check $other.Body.target $null 'no internal fingerprint disclosure'
    $open = Exchange 'POST' '/action/open'
    Check ($open.Body.confirmToken.Length -ge 32) $true 'switch confirmation issued for this attempt'
    Check (Exchange 'POST' '/action/open').Status 429 'fast duplicate click suppressed'
    [IO.File]::WriteAllText($mockPath, 'movie-b')
    Check (Exchange 'POST' '/action/switch' @{'X-Music-Confirm'=$open.Body.confirmToken}).Status 409 'stale confirmation for different video'
    Check ([IO.File]::ReadAllText($mockPath)) 'movie-b' 'changed video is preserved'
    Start-Sleep -Milliseconds 510
    $grant = (Exchange 'POST' '/action/open').Body.confirmToken
    Check (Exchange 'POST' '/action/switch' @{'X-Music-Confirm'=$grant}).Body.state 'playing' 'explicit current-target confirmation'
    Start-Sleep -Milliseconds 510
    Check (Exchange 'POST' '/action/switch' @{'X-Music-Confirm'=$grant}).Status 409 'switch nonce is single-use'
    Check (Exchange 'POST' '/action/pause').Body.state 'paused' 'pause response'
    Check (Exchange 'POST' '/action/resume').Body.state 'playing' 'resume response'
    Write-Output 'PASS: loopback transport, CORS and pairing, action allowlist, pending clients, duplicate clicks, consent and target changes.'
} finally {
    if ($slowClient) { $slowClient.Dispose() }
    if ($service) {
        if (-not $service.HasExited) { $service.Kill(); [void]$service.WaitForExit(5000) }
        $service.Dispose()
    }
    $resolved = (Resolve-Path -LiteralPath $fixture).Path
    if ((Split-Path $resolved -Parent).TrimEnd('\','/') -eq $tempRoot.TrimEnd('\','/') -and
        (Split-Path $resolved -Leaf) -match '^alpaca-music-bridge-test-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
