$ErrorActionPreference = "Stop"

$backupDir = if ($env:USTACK_BACKUP_DIR) { $env:USTACK_BACKUP_DIR } else { "./backups" }
$retentionDays = if ($env:USTACK_BACKUP_RETENTION_DAYS) { [int]$env:USTACK_BACKUP_RETENTION_DAYS } else { 30 }
$databaseUrl = $env:DATABASE_URL
if (-not $databaseUrl) { throw "DATABASE_URL is required" }

New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $backupDir "ustack-$stamp.dump"

& pg_dump --format=custom --no-owner --file=$backupPath $databaseUrl
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }

if ($env:USTACK_BACKUP_ENCRYPTION_PASSWORD) {
  $encryptedPath = "$backupPath.enc"
  & openssl enc -aes-256-cbc -pbkdf2 -salt -in $backupPath -out $encryptedPath -pass "env:USTACK_BACKUP_ENCRYPTION_PASSWORD"
  if ($LASTEXITCODE -ne 0) { Remove-Item $backupPath -Force; throw "Backup encryption failed" }
  Remove-Item $backupPath -Force
}

Get-ChildItem -Path $backupDir -Filter "ustack-*.dump*" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$retentionDays) } |
  Remove-Item -Force

Write-Output $backupPath
