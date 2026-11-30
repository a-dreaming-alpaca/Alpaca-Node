# Local PotPlayer adapter for Windows PowerShell 5.1. Keep native handles and
# full paths inside this process; only the public state is sent to the wallpaper.
function Initialize-MusicPlayer {
    param([Parameter(Mandatory)][string]$PlayerPath, [Parameter(Mandatory)][string]$LibraryPath)
    $script:musicPlayerPath = [IO.Path]::GetFullPath($PlayerPath)
    $script:musicLibrary = [IO.Path]::GetFullPath($LibraryPath).TrimEnd('\') + '\'
    $script:musicExtensions = @('.mp3','.flac','.wav','.m4a','.aac','.ogg','.opus','.wma','.aif','.aiff','.ape','.alac','.wv','.tta','.dsf','.dff','.mka')
    $script:musicStartingUntil = [datetime]::MinValue
    if (-not ('AlpacaMusic.PlayerWindow' -as [type])) {
        Add-Type -Path (Join-Path $PSScriptRoot 'music-window.cs') -ReferencedAssemblies 'System.Windows.Forms.dll','System.dll'
    }
}

function Get-MusicFingerprint([string]$Value) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Value))).Replace('-','').ToLowerInvariant() }
    finally { $sha.Dispose() }
}

function Test-MusicTrack([string]$File) {
    if (-not $File -or -not [IO.Path]::IsPathRooted($File)) { return $false }
    try {
        $fullPath = [IO.Path]::GetFullPath($File)
        return $fullPath.StartsWith($script:musicLibrary,[StringComparison]::OrdinalIgnoreCase) -and
            $script:musicExtensions -contains [IO.Path]::GetExtension($fullPath)
    } catch { return $false }
}

function Get-MusicPlayerSnapshot {
    if (-not [IO.File]::Exists($script:musicPlayerPath) -or -not [IO.Directory]::Exists($script:musicLibrary)) {
        return @{state='unavailable';title=''}
    }
    $starting = [datetime]::UtcNow -lt $script:musicStartingUntil
    $name = [IO.Path]::GetFileNameWithoutExtension($script:musicPlayerPath)
    $instances = @([Diagnostics.Process]::GetProcessesByName($name))
    if (-not $instances.Count) {
        if ($starting) { return @{state='starting';title=''} }
        return @{state='idle';title=''}
    }
    try {
        if ($instances.Count -ne 1 -or $instances[0].MainModule.FileName -ine $script:musicPlayerPath) {
            if ($starting) { return @{state='starting';title=''} }
            return @{state='unavailable';title=''}
        }
        $instance = $instances[0]
        $handles = @([AlpacaMusic.PlayerWindow]::Find($instance.Id))
        if ($handles.Count -ne 1) {
            if ($starting) { return @{state='starting';title=''} }
            return @{state='unavailable';title=''}
        }
        $handle = $handles[0]
        $status = [AlpacaMusic.PlayerWindow]::Command($handle, $instance.Id, 0x5006, [IntPtr]::Zero)
        $file = [AlpacaMusic.PlayerWindow]::CurrentFile($handle, $instance.Id)
        if (($status -eq 1 -or $status -eq 2) -and (Test-MusicTrack $file)) {
            $script:musicStartingUntil = [datetime]::MinValue
            $mode = if ($status -eq 1) { 'paused' } else { 'playing' }
            return @{state=$mode;title=[IO.Path]::GetFileNameWithoutExtension($file);handle=$handle;processId=$instance.Id}
        }
        if ($starting) { return @{state='starting';title=''} }
        # An existing window may contain a stopped playlist, a video, or an
        # unidentifiable stream. Opening the library here requires confirmation.
        $identity = '{0}|{1}|{2}|{3}|{4}' -f $instance.Id,$instance.StartTime.Ticks,$handle,$file,$instance.MainWindowTitle
        return @{state='other';title='';target=(Get-MusicFingerprint $identity)}
    } catch {
        return @{state='unavailable';title=''}
    } finally {
        foreach ($instance in $instances) { $instance.Dispose() }
    }
}

function Get-MusicState {
    $snapshot = Get-MusicPlayerSnapshot
    $public = @{state=$snapshot.state;title=$snapshot.title}
    if ($snapshot['target']) { $public.target = $snapshot['target'] }
    return $public
}

function New-MusicPlaylist {
    # Only enumerate on explicit open. Skip junctions/symlinks, videos, and
    # embedded playlists so a nested collection stays inside the chosen library.
    $folders = [Collections.Generic.Stack[string]]::new()
    $folders.Push($script:musicLibrary)
    $tracks = [Collections.Generic.List[string]]::new()
    while ($folders.Count) {
        $folder = [IO.DirectoryInfo]::new($folders.Pop())
        foreach ($entry in $folder.EnumerateFileSystemInfos()) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
            if ($entry.Attributes -band [IO.FileAttributes]::Directory) {
                $folders.Push($entry.FullName)
            } elseif ($script:musicExtensions -contains $entry.Extension) {
                $tracks.Add($entry.FullName)
            }
        }
    }
    if (-not $tracks.Count) { throw 'No playable audio in the music library.' }
    $tracks.Sort([StringComparer]::OrdinalIgnoreCase)
    $key = (Get-MusicFingerprint $script:musicLibrary).Substring(0,16)
    $playlist = Join-Path ([IO.Path]::GetTempPath()) "alpaca-music-$key.m3u8"
    $draft = "$playlist.$([Guid]::NewGuid().ToString('N')).tmp"
    try {
        [IO.File]::WriteAllLines($draft,$tracks,[Text.UTF8Encoding]::new($true))
        if ([IO.File]::Exists($playlist)) { [IO.File]::Replace($draft,$playlist,[Management.Automation.Language.NullString]::Value) }
        else { [IO.File]::Move($draft,$playlist) }
    } finally {
        if ([IO.File]::Exists($draft)) { [IO.File]::Delete($draft) }
    }
    return $playlist
}

function Invoke-MusicAction {
    param([Parameter(Mandatory)][ValidateSet('open','switch','pause','resume','next')][string]$Action, [string]$ExpectedTarget)
    $snapshot = Get-MusicPlayerSnapshot
    if ($Action -eq 'open' -or $Action -eq 'switch') {
        if ($Action -eq 'open' -and $snapshot.state -ne 'idle') { return Get-MusicState }
        if ($Action -eq 'switch' -and ($snapshot.state -ne 'other' -or -not $ExpectedTarget -or $snapshot.target -cne $ExpectedTarget)) {
            throw 'The player changed. Check its state again.'
        }
        $playlist = New-MusicPlaylist
        # A library on a slow drive can take time to enumerate. Validate the
        # original target again immediately before dispatching the launch.
        $current = Get-MusicPlayerSnapshot
        if ($current.state -ne $snapshot.state -or $current['target'] -cne $snapshot['target']) {
            throw 'The player changed. Check its state again.'
        }
        $instanceMode = if ($Action -eq 'open') { '/new' } else { '/current' }
        $launch = [Diagnostics.ProcessStartInfo]::new()
        $launch.FileName = $script:musicPlayerPath
        $launch.UseShellExecute = $false
        $launch.Arguments = '"' + $playlist + '" ' + $instanceMode
        $process = [Diagnostics.Process]::Start($launch)
        $process.Dispose()
        $script:musicStartingUntil = [datetime]::UtcNow.AddSeconds(10)
        return @{state='starting';title=''}
    }
    if ($snapshot.state -notin @('playing','paused')) { throw 'No library track is active.' }
    switch ($Action) {
        'pause'  { $cmd = 0x5007; $value = 1 }
        'resume' { $cmd = 0x5007; $value = 2 }
        'next'   { $cmd = 0x5008; $value = 1 }
    }
    [void][AlpacaMusic.PlayerWindow]::Command($snapshot.handle, $snapshot.processId, $cmd, [IntPtr]$value)
    return Get-MusicState
}
