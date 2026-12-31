#!/usr/bin/env bash
# ==============================================================================
# Central Fleet Engine Updater
# Pushes the latest platform engine code to every active hosted broker instance
# listed in .brokers-registry.json while preserving each broker's isolated
# Vercel Blob database, domain, password, and API keys.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLATFORM_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REGISTRY_FILE="${PLATFORM_DIR}/.brokers-registry.json"

if [[ ! -f "$REGISTRY_FILE" ]]; then
  echo "No .brokers-registry.json found yet. Provision a broker first with ./scripts/provision-broker.sh"
  exit 0
fi

if ! command -v vercel >/dev/null 2>&1; then
  echo "❌ Vercel CLI not found. Install with: npm i -g vercel" >&2
  exit 1
fi

cd "$PLATFORM_DIR"

TMP_VERCEL_DIR="${PLATFORM_DIR}/.vercel"
BACKUP_VERCEL_DIR="${PLATFORM_DIR}/.vercel.master.bak"
if [[ -d "$TMP_VERCEL_DIR" ]]; then
  mv "$TMP_VERCEL_DIR" "$BACKUP_VERCEL_DIR"
fi
trap 'rm -rf "$TMP_VERCEL_DIR"; if [[ -d "$BACKUP_VERCEL_DIR" ]]; then mv "$BACKUP_VERCEL_DIR" "$TMP_VERCEL_DIR"; fi' EXIT

PROJECTS=$(python3 -c "import json; print(' '.join(x['project'] for x in json.load(open('$REGISTRY_FILE')) if x.get('project')))")

for PROJ in $PROJECTS; do
  echo "🚀 Updating broker instance: ${PROJ} ..."
  rm -rf "$TMP_VERCEL_DIR"
  vercel link --yes --project "$PROJ"
  vercel deploy --prod --yes
  echo "✅ Updated ${PROJ}"
done

echo "🎉 All registered broker engines are up to date!"
