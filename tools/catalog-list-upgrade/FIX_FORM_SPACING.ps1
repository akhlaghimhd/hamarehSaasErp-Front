# Minimal form spacing densify for product-catalog templates-list (no logic change)
$ErrorActionPreference = "Stop"
$root = git rev-parse --show-toplevel 2>$null
if (-not $root) { $root = (Get-Location).Path }
Set-Location $root
$f = "src\modules\product-catalog\pages\templates-list.tsx"
if (-not (Test-Path $f)) { throw "File not found: $f" }
$t = [IO.File]::ReadAllText((Resolve-Path $f).Path)

$n = 0
function Apply([string]$from, [string]$to) {
  if ($script:t.Contains($from)) {
    $script:t = $script:t.Replace($from, $to)
    $script:n++
    Write-Host "ok: $($from.Substring(0, [Math]::Min(48, $from.Length)))"
  } else {
    Write-Host "skip: $($from.Substring(0, [Math]::Min(48, $from.Length)))"
  }
}

Apply 'flex-1 space-y-3 overflow-y-auto py-4' 'flex-1 space-y-2 overflow-y-auto px-1 py-2'
Apply 'className="space-y-1.5"' 'className="space-y-1"'
Apply '<div className="grid grid-cols-2 gap-2">' '<div className="grid grid-cols-2 gap-x-3 gap-y-2">'
Apply '<div className="flex flex-wrap gap-3 text-sm">' '<div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">'
Apply '<SheetFooter className="gap-2">' '<SheetFooter className="mt-2 gap-2 border-t border-border/40 pt-3">'
Apply 'text-[11px] text-muted-foreground' 'text-[11px] leading-tight text-muted-foreground'

# category inline row (LF/CRLF tolerant)
$t2 = [regex]::Replace($t, '(?s)(<div className="flex gap-2">\s*<Input\s+)(placeholder="دسته جدید)', '$1className="h-9"`n                  $2', 1)
if ($t2 -ne $t) { $t = $t2; $n++; Write-Host 'ok: category input h-9' }
$t2 = [regex]::Replace($t, '(variant="secondary"\s+size="sm"\s+)(disabled=\{creatingCat\})', '$1className="h-9 shrink-0"`n                  $2', 1)
if ($t2 -ne $t) { $t = $t2; $n++; Write-Host 'ok: category btn h-9' }
$t2 = [regex]::Replace($t, '<div className="flex gap-2">(\s*<Input\s+className="h-9")', '<div className="flex items-center gap-2">$1', 1)
if ($t2 -ne $t) { $t = $t2; $n++; Write-Host 'ok: flex items-center' }

[IO.File]::WriteAllText((Resolve-Path $f).Path, $t, [Text.UTF8Encoding]::new($false))
Write-Host "Done n=$n size=$((Get-Item $f).Length)"
git add $f
git commit -m "fix(ui): densify product-catalog create form spacing only"
git push origin develop
Write-Host "Pushed. Hard-refresh create drawer."
