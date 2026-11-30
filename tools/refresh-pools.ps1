# Re-resolve steer lists, rebuild IP pools, commit and push to main if anything changed.
# Run from anywhere: repo root is detected from this script's location.
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$key = Join-Path $env:USERPROFILE '.ssh\id_ed25519_steerlists'
if (-not (Test-Path $key)) { throw "deploy key not found: $key" }
$env:GIT_SSH_COMMAND = "ssh -i `"$key`" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"

node tools/build-ip-pools.cjs .
if ($LASTEXITCODE -ne 0) { throw 'build-ip-pools failed' }
node tools/update-lists-json.cjs .
if ($LASTEXITCODE -ne 0) { throw 'update-lists-json failed' }

& git add -A
$changed = (& git status --porcelain) -join ''
if (-not $changed) {
  Write-Output 'no changes: pools are up to date'
  exit 0
}

$stamp = (Get-Date).ToString('yyyy-MM-dd')
& git -c user.name='dsh-agent' -c user.email='agent@kaktyc.local' commit -q -m "Refresh IP pools ($stamp)"
& git push origin main
if ($LASTEXITCODE -ne 0) { throw 'git push failed' }
Write-Output 'pushed'