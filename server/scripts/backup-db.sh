#!/bin/bash
# ═══════════════════════════════════════════════════════════
# Tebrazi Database Backup Script
# Run daily via cron: 0 2 * * * /path/to/backup-db.sh
# ═══════════════════════════════════════════════════════════

set -euo pipefail

# ── Configuration ──────────────────────────────────────────
BACKUP_DIR="${BACKUP_DIR:-/var/backups/tebrazi}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
DATABASE_URL="${DATABASE_URL:?DATABASE_URL environment variable is required}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/tebrazi_${TIMESTAMP}.sql.gz"

# ── Setup ──────────────────────────────────────────────────
mkdir -p "$BACKUP_DIR"

echo "═══════════════════════════════════════════"
echo "  Tebrazi Database Backup"
echo "  Time: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "═══════════════════════════════════════════"

# ── Backup ─────────────────────────────────────────────────
echo "📦 Starting backup..."

pg_dump "$DATABASE_URL" \
    --format=custom \
    --no-owner \
    --no-privileges \
    --verbose \
    2>/dev/null \
    | gzip > "$BACKUP_FILE"

BACKUP_SIZE=$(du -sh "$BACKUP_FILE" | cut -f1)
echo "✅ Backup complete: $BACKUP_FILE ($BACKUP_SIZE)"

# ── Verify ─────────────────────────────────────────────────
if [ ! -s "$BACKUP_FILE" ]; then
    echo "❌ ERROR: Backup file is empty!"
    rm -f "$BACKUP_FILE"
    exit 1
fi

echo "✅ Backup verified (non-empty)"

# ── Cleanup old backups ────────────────────────────────────
DELETED=$(find "$BACKUP_DIR" -name "tebrazi_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete -print | wc -l)
echo "🧹 Cleaned up $DELETED backup(s) older than ${RETENTION_DAYS} days"

# ── Summary ────────────────────────────────────────────────
TOTAL_BACKUPS=$(find "$BACKUP_DIR" -name "tebrazi_*.sql.gz" | wc -l)
TOTAL_SIZE=$(du -sh "$BACKUP_DIR" | cut -f1)
echo ""
echo "📊 Summary:"
echo "   Total backups: $TOTAL_BACKUPS"
echo "   Storage used:  $TOTAL_SIZE"
echo "   Retention:     ${RETENTION_DAYS} days"
echo "═══════════════════════════════════════════"
