#!/usr/bin/env bash
# ==============================================================================
# 1-Command Dedicated Broker Engine Provisioner
# Deploys an isolated per-broker instance (zero shared data between clients):
#   - Mode A (--target vercel): Creates an isolated Vercel project, unique
#     cryptographic secrets, optional custom domain, and registers in local
#     .brokers-registry.json for 1-command central updates.
#   - Mode B (--target docker): Exports a self-contained Docker package under
#     dist-brokers/<slug>/ for $0/month self-hosted / on-premise clients.
#
# Example:
#   ./scripts/provision-broker.sh \
#     --slug royal-marina \
#     --brand "ROYAL MARINA YACHTS" \
#     --niche yacht \
#     --market dubai \
#     --wa 971501234567 \
#     --modules "booking,chat,voice,crypto" \
#     --plan optional \
#     --target vercel \
#     --domain concierge.royalmarina.ae
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLATFORM_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REGISTRY_FILE="${PLATFORM_DIR}/.brokers-registry.json"

SLUG=""
BRAND=""
NICHE="yacht"
MARKET="dubai"
WA=""
DOMAIN=""
ADMIN_PASS=""
MODULES="booking,chat,voice,crypto"
PLAN_MODE="optional"
TARGET="vercel"
INITIAL_MINUTES="0"
PLATFORM_USDT=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --slug) SLUG="$2"; shift 2 ;;
    --brand) BRAND="$2"; shift 2 ;;
    --niche) NICHE="$2"; shift 2 ;;
    --market) MARKET="$2"; shift 2 ;;
    --wa) WA="$2"; shift 2 ;;
    --domain) DOMAIN="$2"; shift 2 ;;
    --admin-password) ADMIN_PASS="$2"; shift 2 ;;
    --modules) MODULES="$2"; shift 2 ;;
    --plan) PLAN_MODE="$2"; shift 2 ;;
    --initial-minutes) INITIAL_MINUTES="$2"; shift 2 ;;
    --platform-usdt) PLATFORM_USDT="$2"; shift 2 ;;
    --target) TARGET="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$SLUG" || -z "$BRAND" ]]; then
  echo "Usage: $0 --slug <broker-slug> --brand \"<BRAND NAME>\" [--niche yacht|rental|stays|chauffeur] [--market dubai|riyadh|jeddah|doha|muscat] [--wa 971...] [--modules booking,chat,voice,crypto] [--plan optional|subscription] [--target vercel|docker] [--domain concierge.client.com]" >&2
  exit 1
fi

SLUG_CLEAN="$(echo "$SLUG" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g')"
PROJECT_NAME="ac-${SLUG_CLEAN}"

gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 24
  else
    python3 -c "import secrets; print(secrets.token_hex(24))"
  fi
}

if [[ -z "$ADMIN_PASS" ]]; then
  ADMIN_PASS="VIP-$(gen_secret | cut -c1-10)"
fi

ADMIN_SECRET="$(gen_secret)"
TG_SECRET="$(gen_secret)"
VOICE_SECRET="$(gen_secret)"

if [[ -n "$DOMAIN" ]]; then
  APP_URL="https://${DOMAIN}"
else
  APP_URL="https://${PROJECT_NAME}.vercel.app"
fi

echo "========================================================"
echo " Provisioning Dedicated Broker Instance: ${BRAND}"
echo " Project / Slug : ${PROJECT_NAME}"
echo " Target         : ${TARGET}"
echo " Niche / Market : ${NICHE} / ${MARKET}"
echo " Modules        : ${MODULES}"
echo " Plan Mode      : ${PLAN_MODE}"
echo " App URL        : ${APP_URL}"
echo "========================================================"

if [[ "$TARGET" == "docker" ]]; then
  OUT_DIR="${PLATFORM_DIR}/dist-brokers/${SLUG_CLEAN}"
  mkdir -p "$OUT_DIR"
  cat > "${OUT_DIR}/.env" <<EOF
NEXT_PUBLIC_APP_URL=${APP_URL}
NEXT_PUBLIC_ENABLED_MODULES=${MODULES}
SUBSCRIPTION_MODE=${PLAN_MODE}
INSTANCE_STATUS=active
PREPAID_VOICE_ENFORCE=true
INITIAL_VOICE_MINUTES=${INITIAL_MINUTES}
PLATFORM_USDT_TRC20_WALLET=${PLATFORM_USDT}
ADMIN_PASSWORD=${ADMIN_PASS}
ADMIN_AUTH_SECRET=${ADMIN_SECRET}
TELEGRAM_VERIFY_SECRET=${TG_SECRET}
VOICE_WEBHOOK_SECRET=${VOICE_SECRET}
# Broker fills their own API & payment keys below:
GEMINI_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
ZIINA_API_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
VAPI_API_KEY=
NEXT_PUBLIC_VAPI_PUBLIC_KEY=
VAPI_ASSISTANT_ID=
EOF
  cp "${PLATFORM_DIR}/docker-compose.yml" "${OUT_DIR}/docker-compose.yml"
  echo "✅ Self-hosted Docker bundle generated at: ${OUT_DIR}"
  echo "   Initial Admin Password: ${ADMIN_PASS}"
  echo "   1-Line Widget Tag for Client's Existing Site:"
  echo "   <script src=\"${APP_URL}/widget.js\" data-niche=\"${NICHE}\" data-market=\"${MARKET}\" data-brand=\"${BRAND}\" data-wa=\"${WA}\" data-modules=\"${MODULES}\" defer></script>"
  exit 0
fi

if ! command -v vercel >/dev/null 2>&1; then
  echo "❌ Vercel CLI not found. Install with: npm i -g vercel" >&2
  exit 1
fi

cd "$PLATFORM_DIR"

vercel project add "$PROJECT_NAME" || true

add_env() {
  local key="$1"
  local val="$2"
  printf "%s" "$val" | vercel env add "$key" production --project "$PROJECT_NAME" --force >/dev/null 2>&1 || \
  printf "%s" "$val" | vercel env add "$key" production >/dev/null 2>&1 || true
}

TMP_VERCEL_DIR="${PLATFORM_DIR}/.vercel"
BACKUP_VERCEL_DIR="${PLATFORM_DIR}/.vercel.master.bak"
if [[ -d "$TMP_VERCEL_DIR" ]]; then
  mv "$TMP_VERCEL_DIR" "$BACKUP_VERCEL_DIR"
fi
trap 'rm -rf "$TMP_VERCEL_DIR"; if [[ -d "$BACKUP_VERCEL_DIR" ]]; then mv "$BACKUP_VERCEL_DIR" "$TMP_VERCEL_DIR"; fi' EXIT

vercel link --yes --project "$PROJECT_NAME"

add_env "NEXT_PUBLIC_APP_URL" "$APP_URL"
add_env "NEXT_PUBLIC_ENABLED_MODULES" "$MODULES"
add_env "SUBSCRIPTION_MODE" "$PLAN_MODE"
add_env "INSTANCE_STATUS" "active"
add_env "PREPAID_VOICE_ENFORCE" "true"
add_env "INITIAL_VOICE_MINUTES" "$INITIAL_MINUTES"
if [[ -n "$PLATFORM_USDT" ]]; then
  add_env "PLATFORM_USDT_TRC20_WALLET" "$PLATFORM_USDT"
fi
add_env "ADMIN_PASSWORD" "$ADMIN_PASS"
add_env "ADMIN_AUTH_SECRET" "$ADMIN_SECRET"
add_env "TELEGRAM_VERIFY_SECRET" "$TG_SECRET"
add_env "VOICE_WEBHOOK_SECRET" "$VOICE_SECRET"

vercel deploy --prod --yes

if [[ -n "$DOMAIN" ]]; then
  vercel domains add "$DOMAIN" "$PROJECT_NAME" || true
fi

python3 - "$REGISTRY_FILE" "$SLUG_CLEAN" "$PROJECT_NAME" "$BRAND" "$APP_URL" "$PLAN_MODE" "$MODULES" <<'PY'
import json, os, sys, datetime
path, slug, proj, brand, url, plan, mods = sys.argv[1:8]
data = []
if os.path.exists(path):
    try:
        data = json.load(open(path))
    except Exception:
        data = []
data = [x for x in data if x.get("slug") != slug]
data.append({
    "slug": slug,
    "project": proj,
    "brand": brand,
    "url": url,
    "plan_mode": plan,
    "modules": mods,
    "created_at": datetime.datetime.utcnow().isoformat() + "Z",
})
json.dump(data, open(path, "w"), indent=2)
PY

echo ""
echo "✅ Dedicated Broker Engine Live!"
echo "   Storefront URL : ${APP_URL}/${NICHE}?market=${MARKET}&brand=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))" "$BRAND")&wa=${WA}"
echo "   Admin Desk     : ${APP_URL}/admin"
echo "   Admin Password : ${ADMIN_PASS}"
echo "   1-Line Widget  :"
echo "   <script src=\"${APP_URL}/widget.js\" data-niche=\"${NICHE}\" data-market=\"${MARKET}\" data-brand=\"${BRAND}\" data-wa=\"${WA}\" data-modules=\"${MODULES}\" defer></script>"
