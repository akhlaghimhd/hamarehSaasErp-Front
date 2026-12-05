# Apply catalog list upgrade from split base64 parts in repo
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path "src\modules\product-catalog\pages")) {
  Write-Host "Run from hamarehSaasErp-Front root"
  exit 1
}
git fetch origin
git checkout develop
git pull origin develop

$partsDir = "tools\catalog-list-upgrade"
$b64 = ""
0..3 | ForEach-Object {
  $p = Join-Path $partsDir ("part{0}.b64" -f $_)
  if (-not (Test-Path $p)) { throw "Missing $p - pull origin develop first" }
  $b64 += [IO.File]::ReadAllText($p).Trim()
}
$bytes = [Convert]::FromBase64String($b64)
$path = "src\modules\product-catalog\pages\templates-list.tsx"
[IO.File]::WriteAllBytes((Join-Path (Get-Location) $path), $bytes)
$text = [IO.File]::ReadAllText((Join-Path (Get-Location) $path), [Text.UTF8Encoding]::new($false))
if ($text.Length -lt 20000) { throw "Verify failed len=$($text.Length)" }
Write-Host "OK written len=$($text.Length)"
git add $path
git status --short
git commit -m "feat(ui): upgrade product-catalog list table, create form, and categories"
git push origin develop
Write-Host "Done. pnpm dev then open /dashboard/product-catalog (Ctrl+Shift+R)"
