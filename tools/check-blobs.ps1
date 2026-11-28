# check-blobs.ps1
#
# WHY: the local encryption driver can make git read CIPHERTEXT from files the
# agent process just wrote. git then stores that wrapped blob, and everyone who
# clones the repo gets garbage. The working tree still looks fine to
# PowerShell/Node, so this is invisible until someone reads the clone.
#
# After `fix-encoding.ps1` (which repairs the working tree) you still need to
# verify what git actually STORED. This script does that.
#
# USAGE:  powershell -ExecutionPolicy Bypass -File tools\check-blobs.ps1
#         powershell -ExecutionPolicy Bypass -File tools\check-blobs.ps1 -Rev origin/main
#
# Correct check: compare the EMPTY TREE -> the revision. Binary files show as
# "-  -" in numstat. (Do NOT use `git diff --cached --numstat` for this: when
# either side is already binary, git flags the whole row and you cannot tell
# which side is at fault.)

param(
    [string]$Root = (Split-Path -Parent $PSScriptRoot),
    [string]$Rev = 'HEAD'
)

$emptyTree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

$bad = git -C $Root diff --numstat $emptyTree $Rev | Where-Object { $_ -match '^-\s+-\s' }
$total = (git -C $Root ls-tree -r --name-only $Rev | Measure-Object).Count

Write-Host ""
Write-Host ("revision  : " + $Rev)
Write-Host ("files     : " + $total)

if ($bad) {
    Write-Host ("BINARY    : " + ($bad | Measure-Object).Count)
    Write-Host ""
    Write-Host "These files are stored as wrapped/ciphertext blobs:"
    $bad | ForEach-Object { Write-Host ("  " + $_) }
    Write-Host ""
    Write-Host "FIX: re-run the transcode, then `git add` those files and --amend:"
    Write-Host "  1) powershell -ExecutionPolicy Bypass -File tools\fix-encoding.ps1"
    Write-Host "  2) git add <the files listed above>"
    Write-Host "  3) git commit --amend --no-edit"
    Write-Host "  4) run this script again until BINARY is 0"
    exit 1
}

Write-Host "BINARY    : 0  (all tracked files are text)"
Write-Host ""
exit 0
