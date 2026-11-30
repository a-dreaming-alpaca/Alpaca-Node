param(
    [Parameter(Mandatory)][string]$PlayerPath,
    [Parameter(Mandatory)][string]$LibraryPath
)
$ErrorActionPreference = 'Stop'
$player = Get-Item -LiteralPath $PlayerPath
$library = Get-Item -LiteralPath $LibraryPath
if ($player.PSIsContainer -or $player.Name -notin @('PotPlayerMini64.exe', 'PotPlayerMini.exe')) {
    throw 'Select the installed PotPlayer executable.'
}
if (-not $library.PSIsContainer -or $library.PSProvider.Name -ne 'FileSystem') {
    throw 'Select a local music folder.'
}
$configFile = Join-Path $PSScriptRoot 'music.local.json'
if (Test-Path -LiteralPath $configFile) {
    $previous = Get-Content -LiteralPath $configFile -Encoding UTF8 -Raw | ConvertFrom-Json
    $token = $previous.token
    if ($token -cnotmatch '^[a-f0-9]{64}$') { throw 'Existing music.local.json has an invalid pairing key.' }
} else {
    $bytes = [byte[]]::new(32)
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $token = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}
$settings = [ordered]@{ playerPath = $player.FullName; libraryPath = $library.FullName; port = 8766; token = $token }
$pair = @{ token = $token; port = $settings.port } | ConvertTo-Json -Compress
$encoding = [Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText($configFile, ($settings | ConvertTo-Json), $encoding)
$pairFile = Join-Path $PSScriptRoot 'wallpaper\music-pair.local.js'
[IO.File]::WriteAllText($pairFile, "window.AlpacaMusicPair = $pair;", $encoding)
Write-Host 'Music pairing configured. Restart Alpaca and copy music-pair.local.js to your private wallpaper project.'
