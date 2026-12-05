# Safe form spacing densify - restore good file then exact string replaces only
$ErrorActionPreference = "Stop"
$root = git rev-parse --show-toplevel 2>$null
if (-not $root) { $root = (Get-Location).Path }
Set-Location $root
$f = "src\modules\product-catalog\pages\templates-list.tsx"

Write-Host "Restoring templates-list.tsx from 6fae0fb..."
git fetch origin
git checkout 6fae0fbf5f58abaf6f995361b56f38cf88a6c84e -- $f
if (-not (Test-Path $f)) { throw "Restore failed" }
$len0 = (Get-Item $f).Length
if ($len0 -lt 20000) { throw "Restored file too small: $len0" }
Write-Host "Restored size=$len0"

$t = [IO.File]::ReadAllText((Resolve-Path $f).Path)
$n = 0
function Apply([string]$from, [string]$to) {
  if ($script:t.Contains($from)) {
    $script:t = $script:t.Replace($from, $to)
    $script:n++
    Write-Host ("ok: " + $from.Substring(0, [Math]::Min(50, $from.Length)))
  } else {
    Write-Host ("skip: " + $from.Substring(0, [Math]::Min(50, $from.Length)))
  }
}

Apply 'flex-1 space-y-3 overflow-y-auto py-4' 'flex-1 space-y-2 overflow-y-auto px-1 py-2'
Apply 'className="space-y-1.5"' 'className="space-y-1"'
Apply '<div className="grid grid-cols-2 gap-2">' '<div className="grid grid-cols-2 gap-x-3 gap-y-2">'
Apply '<div className="flex flex-wrap gap-3 text-sm">' '<div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">'
Apply '<SheetFooter className="gap-2">' '<SheetFooter className="mt-2 gap-2 border-t border-border/40 pt-3">'
Apply 'text-[11px] text-muted-foreground' 'text-[11px] leading-tight text-muted-foreground'

$oldCat = @"
              <div className="flex gap-2">
                <Input
                  placeholder="دسته جدید…"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={creatingCat}
                  onClick={() => void onCreateInlineCategory()}
                >
"@
$newCat = @"
              <div className="flex items-center gap-2">
                <Input
                  className="h-9"
                  placeholder="دسته جدید…"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9 shrink-0"
                  disabled={creatingCat}
                  onClick={() => void onCreateInlineCategory()}
                >
"@
if ($t.Contains($oldCat)) {
  $t = $t.Replace($oldCat, $newCat)
  $n++
  Write-Host 'ok: category row'
} else {
  Write-Host 'skip: category row'
}

$open = ([regex]::Matches($t, '\{')).Count
$close = ([regex]::Matches($t, '\}')).Count
if ($open -ne $close) { throw ("Brace mismatch " + $open + " vs " + $close) }
if (-not $t.TrimEnd().EndsWith('}')) { throw 'File does not end with closing brace' }

[IO.File]::WriteAllText((Resolve-Path $f).Path, $t, [Text.UTF8Encoding]::new($false))
Write-Host ("Done n=" + $n + " size=" + (Get-Item $f).Length)
git add $f
git commit -m "fix(ui): densify product-catalog create form spacing (safe)"
git push origin develop
Write-Host "OK. Restart pnpm dev and hard-refresh"
