$ErrorActionPreference = "Stop"

$backupPath = $args[0]
$targetDatabaseUrl = if ($args[1]) { $args[1] } else { $env:USTACK_RESTORE_DATABASE_URL }
if (-not $backupPath -or -not (Test-Path $backupPath)) { throw "A backup dump path is required" }
if (-not $targetDatabaseUrl) { throw "USTACK_RESTORE_DATABASE_URL is required" }

if ($backupPath.EndsWith(".enc")) {
	if (-not $env:USTACK_BACKUP_ENCRYPTION_PASSWORD) { throw "USTACK_BACKUP_ENCRYPTION_PASSWORD is required for encrypted backups" }
	$decryptedPath = [System.IO.Path]::ChangeExtension($backupPath, $null)
	& openssl enc -d -aes-256-cbc -pbkdf2 -in $backupPath -out $decryptedPath -pass "env:USTACK_BACKUP_ENCRYPTION_PASSWORD"
	if ($LASTEXITCODE -ne 0) { throw "Backup decryption failed" }
	$backupPath = $decryptedPath
}

& pg_restore --clean --if-exists --no-owner --dbname=$targetDatabaseUrl $backupPath
if ($LASTEXITCODE -ne 0) { throw "pg_restore failed" }

if ($decryptedPath) { Remove-Item $decryptedPath -Force }

Write-Output "Restored $backupPath"
