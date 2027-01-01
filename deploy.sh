#!/usr/bin/env bash
set -euo pipefail

REMOTE="ubuntu"
REMOTE_DIR="/opt/dns-ve-proxy"
LOCAL_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=== dns-ve-proxy deploy ==="
echo "Source : $LOCAL_DIR"
echo "Target : $REMOTE:$REMOTE_DIR"
echo ""

scp "$LOCAL_DIR/compose.yaml"        "$REMOTE:$REMOTE_DIR/compose.yaml"
scp "$LOCAL_DIR/traefik.yml"         "$REMOTE:$REMOTE_DIR/traefik.yml"
scp "$LOCAL_DIR/external-routes.yml" "$REMOTE:$REMOTE_DIR/external-routes.yml"

echo ""
echo "Files copied. To restart services:"
echo "  ssh $REMOTE 'cd $REMOTE_DIR && docker compose up -d'"
