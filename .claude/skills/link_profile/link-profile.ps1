<#
.SYNOPSIS
  Point a Claude Code config folder's `projects` at the shared folder (shared memory + session history).
.EXAMPLE
  powershell -NoProfile -File link-profile.ps1 -Profile .claude-xxx            # dry run
  powershell -NoProfile -File link-profile.ps1 -Profile .claude-xxx -Apply     # do it
#>
param(
  [Parameter(Mandatory = $true)][string]$Profile,        # e.g. .claude-xxx (folder name under -Root)
  [string]$Root = $env:USERPROFILE,                       # parent of the config folders
  [string]$Shared = "",                                   # default <Root>\.claude-shared\projects
  [switch]$Apply                                          # without it: dry run, nothing changes
)
$ErrorActionPreference = 'Stop'
if (-not $Shared) { $Shared = Join-Path $Root '.claude-shared\projects' }
if ($Profile -match '[\\/]' -or $Profile -notmatch '^\.claude') { throw "Profile must be a folder name starting with .claude, e.g. .claude-xxx (got '$Profile')" }

$cfg  = Join-Path $Root $Profile
$link = Join-Path $cfg 'projects'
$mode = if ($Apply) { 'APPLY' } else { 'DRY-RUN' }
"[$mode] profile=$cfg shared=$Shared"

if (-not (Test-Path $Shared)) { throw "Shared folder not found: $Shared" }

# 1. Already linked?
if (Test-Path $link) {
  $item = Get-Item $link -Force
  if ($item.LinkType -eq 'Junction') {
    $target = @($item.Target)[0]
    if ((Resolve-Path $target).Path -eq (Resolve-Path $Shared).Path) { "OK: already a junction to the shared folder. Nothing to do."; exit 0 }
    throw "projects is a junction to a DIFFERENT folder: $target. Fix by hand."
  }
}

# 2. Existing real folder -> merge files that the shared folder lacks, report conflicts, back it up
$backup = $null
if (Test-Path $link) {
  $files = Get-ChildItem $link -Recurse -File -Force
  $new = @(); $conflicts = @()
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($link.Length + 1)
    $dst = Join-Path $Shared $rel
    if (-not (Test-Path $dst)) { $new += $rel }
    elseif ((Get-Item $dst).Length -ne $f.Length -or (Get-FileHash $dst).Hash -ne (Get-FileHash $f.FullName).Hash) { $conflicts += $rel }
  }
  "Existing projects folder: $($files.Count) files; $($new.Count) new -> will be copied; $($conflicts.Count) conflicts -> kept only in backup"
  $conflicts | ForEach-Object { "  CONFLICT (shared copy kept): $_" }
  $backup = "$link.bak-$(Get-Date -Format yyyyMMdd-HHmmss)"
  if ($Apply) {
    foreach ($rel in $new) {
      $dst = Join-Path $Shared $rel
      New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
      Copy-Item (Join-Path $link $rel) $dst
    }
    Rename-Item $link (Split-Path $backup -Leaf)   # fails if a running session holds a file open -> close it and retry
    "Backup: $backup"
  } else { "Would back up to: $backup" }
} elseif (-not (Test-Path $cfg)) {
  "Config folder does not exist yet -> will be created"
  if ($Apply) { New-Item -ItemType Directory -Path $cfg | Out-Null }
}

# 3. Junction
if ($Apply) {
  New-Item -ItemType Junction -Path $link -Target $Shared | Out-Null
  $item = Get-Item $link -Force
  "DONE: $link -> $($item.LinkType) $(@($item.Target)[0])"
  if ($backup) { "Backup left in place; delete it once everything works." }
} else { "Would create junction: $link -> $Shared  (re-run with -Apply)" }
