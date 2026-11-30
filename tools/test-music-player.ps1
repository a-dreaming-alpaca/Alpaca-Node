# Windows PowerShell 5.1. The native protocol fixture only targets its own
# invisible message window. It never opens or controls a real media player.
$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'music-player.ps1')

function Assert-Music($Expression, [string]$Message) { if (-not $Expression) { throw $Message } }
$workspace = Join-Path ([IO.Path]::GetTempPath()) ('alpaca-music-test-' + [guid]::NewGuid().ToString('N'))
$album = Join-Path $workspace 'album [live]'
$list = $null
try {
    [void][IO.Directory]::CreateDirectory($album)
    $song = Join-Path $album (([char]0x97F3) + ' track.flac')
    $other = Join-Path $workspace 'video.mp4'
    $external = Join-Path $workspace 'external.m3u8'
    [IO.File]::WriteAllText($song,'')
    [IO.File]::WriteAllText($other,'')
    [IO.File]::WriteAllText($external,'https://example.invalid/radio')
    # Nonexistent executable to guarantee a fixture cannot launch anything.
    Initialize-MusicPlayer -PlayerPath (Join-Path $workspace 'missing.exe') -LibraryPath $workspace
    Assert-Music ((Get-MusicState).state -eq 'unavailable') 'Missing player must be unavailable.'
    $list = New-MusicPlaylist
    Assert-Music (@([IO.File]::ReadAllLines($list)).Count -eq 1) 'Include only audio and exclude nested playlists/videos.'
    Assert-Music ([IO.File]::ReadAllLines($list)[0] -ceq $song) 'Preserve Unicode and literal brackets in nested paths.'
    Assert-Music ((New-MusicPlaylist) -ceq $list) 'Replacing an existing playlist must work after a retry.'
    Assert-Music (Test-MusicTrack $song) 'Recognize a library track.'
    Assert-Music (-not (Test-MusicTrack $other)) 'A video in the library requires confirmation.'
    Assert-Music (-not (Test-MusicTrack ($workspace + '-other\track.mp3'))) 'Do not trust a sibling with a shared name prefix.'
    Assert-Music (-not (Test-MusicTrack 'track.mp3')) 'Do not infer identity from just a basename.'

    Add-Type -ReferencedAssemblies 'System.Windows.Forms','System' -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
public sealed class MusicSenderFixture : NativeWindow {
    readonly string file;
    [StructLayout(LayoutKind.Sequential)] struct Data { public IntPtr type; public int length; public IntPtr bytes; }
    [DllImport("user32.dll", EntryPoint="SendMessageW")] static extern IntPtr Reply(IntPtr handle, int msg, IntPtr sender, ref Data data);
    public MusicSenderFixture(string fileName) {
        file=fileName;
        CreateHandle(new CreateParams { Parent = new IntPtr(-3) });
    }
    protected override void WndProc(ref Message m) {
        if (m.Msg==0x400 && m.WParam.ToInt32()==0x6020) {
            byte[] bytes=Encoding.UTF8.GetBytes(file+"\0");
            var data=new Data {type=m.WParam,length=bytes.Length,bytes=Marshal.AllocHGlobal(bytes.Length)};
            try {
                Marshal.Copy(bytes,0,data.bytes,bytes.Length);
                Reply(m.LParam,0x4A,Handle,ref data);
            } finally { Marshal.FreeHGlobal(data.bytes); }
            m.Result=new IntPtr(1);
        } else if (m.Msg==0x400 && m.WParam.ToInt32()==0x5006) {
            m.Result=new IntPtr(2);
        } else { base.WndProc(ref m); }
    }
}
'@
    $window = [MusicSenderFixture]::new($song)
    try {
        $received = [AlpacaMusic.PlayerWindow]::CurrentFile($window.Handle, $PID)
        Assert-Music ($received -ceq $song) 'Decode the UTF-8 WM_COPYDATA filename.'
        Assert-Music (([AlpacaMusic.PlayerWindow]::Command($window.Handle,$PID,0x5006,[IntPtr]::Zero)) -eq 2) 'Read playback status from the addressed window.'
        $denied = $false
        try { [void][AlpacaMusic.PlayerWindow]::Command($window.Handle,0,0x5007,[IntPtr]2) } catch { $denied = $true }
        Assert-Music $denied 'Never send media commands to a window whose process changed.'
    } finally { $window.DestroyHandle() }

    function Get-MusicPlayerSnapshot { return @{state='other';title='';target='changed-target'} }
    Assert-Music ((Invoke-MusicAction -Action open).state -eq 'other') 'Opening while watching a video must request confirmation.'
    $denied = $false
    try { Invoke-MusicAction -Action switch -ExpectedTarget 'stale-target' } catch { $denied = $true }
    Assert-Music $denied 'Reject stale switch confirmation.'
    $denied = $false
    try { Invoke-MusicAction -Action next } catch { $denied = $true }
    Assert-Music $denied 'Do not transport another player session.'
    'PASS: PotPlayer message protocol, Unicode library filtering, playlist replacement, targeted controls and switch confirmation.'
} finally {
    if ($list -and [IO.File]::Exists($list)) { [IO.File]::Delete($list) }
    foreach ($fixture in @($song,$other,$external)) { if ($fixture -and [IO.File]::Exists($fixture)) { [IO.File]::Delete($fixture) } }
    if ([IO.Directory]::Exists($album)) { [IO.Directory]::Delete($album) }
    if ([IO.Directory]::Exists($workspace)) { [IO.Directory]::Delete($workspace) }
}
