$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
$distRoot = Join-Path $projectRoot 'dist'
$appRoot = Join-Path $distRoot 'GLB-Reference-Renderer-win32-x64'
$archivePath = Join-Path $distRoot "GLB-Reference-Renderer-v$version-windows-x64.zip"
if (-not (Test-Path -LiteralPath (Join-Path $appRoot 'GLB-Reference-Renderer.exe'))) { throw 'Build the Windows app first with npm run package.' }
Copy-Item -LiteralPath (Join-Path $projectRoot 'README.md') -Destination (Join-Path $appRoot 'README.md')
Copy-Item -LiteralPath (Join-Path $projectRoot 'LICENSE') -Destination (Join-Path $appRoot 'APP-LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $projectRoot 'THIRD-PARTY-NOTICES.md') -Destination (Join-Path $appRoot 'THIRD-PARTY-NOTICES.md')
Compress-Archive -LiteralPath $appRoot -DestinationPath $archivePath -CompressionLevel Optimal -Force
$stream = [IO.File]::OpenRead($archivePath)
$sha256 = [Security.Cryptography.SHA256]::Create()
try { $hash = [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
finally { $stream.Dispose(); $sha256.Dispose() }
"$hash  $([IO.Path]::GetFileName($archivePath))" | Set-Content -LiteralPath "$archivePath.sha256" -Encoding ascii
Write-Output "Portable release: $archivePath"
Write-Output "SHA256: $hash"
