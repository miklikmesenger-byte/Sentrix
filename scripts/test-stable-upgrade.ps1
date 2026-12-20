# Use a clean, disposable Windows runner. This script never runs on a user's PC.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:SENTRIX_UPGRADE_RUNNER -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'This installation test requires a hosted Windows Actions runner.'
}
$oldFile = 'Sentrix-Eclipse-Setup-4.3.0-x64.exe'
$oldPath = Join-Path $env:RUNNER_TEMP $oldFile
$installDir = Join-Path $env:RUNNER_TEMP 'SentrixUpgrade'
$resources = Join-Path $installDir 'resources'
$version = (Get-Content -Raw 'package.json' | ConvertFrom-Json).version
$setup = (Resolve-Path "dist/Sentrix-Eclipse-Setup-$version-x64.exe").Path
if (Test-Path $installDir) { throw 'Upgrade destination must start empty.' }
Invoke-WebRequest -Uri "https://github.com/miklikmesenger-byte/Sentrix/releases/download/v4.3.0/$oldFile" -OutFile $oldPath -MaximumRetryCount 3
if ((Get-FileHash -LiteralPath $oldPath -Algorithm SHA256).Hash -ne '2d3fcc8f1213d8da653012ca91de2828802112402f8de1d5d1150d9ecb94541e') {
  throw 'Previous installer does not match the published 4.3.0 digest.'
}
function Invoke-VerifiedSetup([string]$File, [string]$Options) {
  $setupProcess = Start-Process -FilePath $File -ArgumentList $Options -Wait -PassThru
  if ($setupProcess.ExitCode -ne 0) { throw "Setup exited with code $($setupProcess.ExitCode)" }
}
function Assert-InstalledVersion([string]$ExpectedVersion) {
  $archive = Join-Path $resources 'app.asar'
  if (!(Test-Path -LiteralPath $archive)) { throw "Missing installed application in $resources" }
  $actual = node -e "const a=require('@electron/asar');const p=JSON.parse(a.extractFile(process.argv[1],'package.json').toString());console.log(p.name+'@'+p.version)" "$archive"
  if ($actual -ne "sentrix-eclipse@$ExpectedVersion") { throw "Wrong installed application: $actual" }
  Write-Host "Verified installed package $actual"
}
Invoke-VerifiedSetup $oldPath "/S /currentuser /D=$installDir"
Assert-InstalledVersion '4.3.0'
# The new installer must find the previous location on its own.
Invoke-VerifiedSetup $setup '/S /currentuser --updated'
Assert-InstalledVersion $version
foreach ($relative in @('app.asar','bin/sentrix-scanner.exe')) {
  $installed = Join-Path $resources $relative
  $expected = Join-Path 'dist/win-unpacked/resources' $relative
  if ((Get-FileHash -LiteralPath $installed).Hash -ne (Get-FileHash -LiteralPath $expected).Hash) {
    throw "Installed file does not match tested build: $relative"
  }
}
Write-Host "In-place Windows installer upgrade passed from 4.3.0 to $version"
