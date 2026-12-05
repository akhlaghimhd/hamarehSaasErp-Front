# Apply catalog list upgrade from split base64 parts
$ErrorActionPreference = "Stop"
# Run from repo root: powershell -ExecutionPolicy Bypass -File .\tools\catalog-list-upgrade\APPLY.ps1
$root = git rev-parse --show-toplevel 2>$null
if (-not $root) { $root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path }
Set-Location $root
if (-not (Test-Path "src\modules\product-catalog\pages")) { throw "Not front repo root" }
git fetch origin
git checkout develop
git pull origin develop
$partsDir = Join-Path $root "tools\catalog-list-upgrade"
$names = @("part0.b64","part1a.b64","part1b.b64","part2a.b64","part2b.b64","part3a.b64","part3b.b64")
$b64 = ""
foreach ($n in $names) {
  $p = Join-Path $partsDir $n
  if (-not (Test-Path $p)) { throw "Missing $p - git pull origin develop" }
  $b64 += [IO.File]::ReadAllText($p).Trim()
}
$bytes = [Convert]::FromBase64String($b64)
$out = Join-Path $root "src\modules\product-catalog\pages\templates-list.tsx"
[IO.File]::WriteAllBytes($out, $bytes)
$len = (Get-Item $out).Length
if ($len -lt 20000) { throw "Verify failed size=$len" }
Write-Host "OK written size=$len"
git add src/modules/product-catalog/pages/templates-list.tsx
git commit -m "feat(ui): upgrade product-catalog list table, create form, and categories"
git push origin develop
Write-Host "Done. pnpm dev + /dashboard/product-catalog Ctrl+Shift+R"
