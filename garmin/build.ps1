# BackTrack Connect IQ: bauen, auf die Uhr kopieren und Aktivitäten von der Uhr holen.
#
#   .\build.ps1 build   [-Device fr57047mm]   baut bin\BackTrack-<Gerät>.prg
#   .\build.ps1 install [-Device fr57047mm]   baut und kopiert nach GARMIN\Apps auf der Uhr (USB/MTP)
#   .\build.ps1 pull    [-Out activities] kopiert alle FIT-Dateien aus GARMIN\Activity
#
# Voraussetzung: Connect IQ SDK über den SDK Manager installiert (inkl. Gerätedatei der Uhr)
# und developer_key.der in diesem Ordner.
param(
    [Parameter(Position = 0)][ValidateSet('build', 'install', 'pull')][string]$Command = 'build',
    [string]$Device = 'fr57047mm',
    [string]$Out = 'activities'
)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Find-Sdk {
    $cfg = Join-Path $env:APPDATA 'Garmin\ConnectIQ\current-sdk.cfg'
    if (Test-Path $cfg) {
        $path = (Get-Content $cfg -Raw).Trim()
        if (Test-Path (Join-Path $path 'bin\monkeyc.bat')) { return $path }
    }
    $sdks = Join-Path $env:APPDATA 'Garmin\ConnectIQ\Sdks'
    $latest = Get-ChildItem $sdks -Directory -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
    if ($latest) { return $latest.FullName }
    throw 'Connect IQ SDK nicht gefunden. Bitte über den Connect IQ SDK Manager installieren.'
}

# Die Uhr hängt per MTP an, nicht als Laufwerk. Darum über die Shell (Dieser PC) zugreifen.
# Nach dem Anstecken meldet sich die Uhr oft erst kurz als "Garmin USB GPS" und schaltet dann auf MTP um.
function Get-WatchFolder([string]$sub) {
    for ($i = 0; $i -lt 30; $i++) {
        $found = Find-WatchFolder $sub
        if ($found) { return $found }
        if ($i -eq 0) { Write-Host 'Warte auf die Uhr (USB) ...' }
        Start-Sleep -Seconds 2
    }
    throw "Keine Garmin-Uhr mit GARMIN\$sub gefunden. Ist die Uhr per USB verbunden und entsperrt?"
}

function Find-WatchFolder([string]$sub) {
    $shell = New-Object -ComObject Shell.Application
    foreach ($dev in $shell.Namespace(17).Items()) {
        if ($dev.Path -match '^[A-Z]:\\$') { continue }
        $root = $dev.GetFolder
        foreach ($storage in $root.Items()) {
            $garmin = $storage.GetFolder.Items() | Where-Object Name -eq 'GARMIN'
            if (-not $garmin) { continue }
            $target = $garmin.GetFolder.Items() | Where-Object Name -eq $sub
            if ($target) { return @{ Name = $dev.Name; Folder = $target.GetFolder } }
        }
    }
    return $null
}

function Build {
    $sdk = Find-Sdk
    New-Item -ItemType Directory -Force bin | Out-Null
    Write-Host "SDK: $sdk  Gerät: $Device"
    & (Join-Path $sdk 'bin\monkeyc.bat') -f monkey.jungle -d $Device -o "bin\BackTrack-$Device.prg" -y developer_key.der -w
    if ($LASTEXITCODE -ne 0) { throw "monkeyc fehlgeschlagen ($LASTEXITCODE)" }
    Write-Host "Gebaut: bin\BackTrack-$Device.prg"
}

switch ($Command) {
    'build' { Build }
    'install' {
        Build
        $watch = Get-WatchFolder 'Apps'
        # Gleicher Dateiname wie bei der letzten Installation: die Uhr ersetzt die alte Version.
        $watch.Folder.CopyHere((Resolve-Path "bin\BackTrack-$Device.prg").Path, 16)
        Write-Host "Auf $($watch.Name) kopiert. Uhr abstecken, die App erscheint dann in der Aktivitätenliste."
    }
    'pull' {
        $watch = Get-WatchFolder 'Activity'
        $dest = (New-Item -ItemType Directory -Force $Out).FullName
        $dst = (New-Object -ComObject Shell.Application).Namespace($dest)
        $n = 0
        foreach ($f in $watch.Folder.Items()) {
            if ($f.Name -notmatch '\.fit$' -and $f.Type -notmatch 'FIT') { continue }
            $name = if ($f.Name -match '\.fit$') { $f.Name } else { "$($f.Name).fit" }
            if (Test-Path (Join-Path $dest $name)) { continue }
            $dst.CopyHere($f, 16)
            $n++
        }
        Write-Host "$n neue Aktivität(en) nach $dest kopiert. Jetzt in BackTrack beim Spiel hochladen."
    }
}
