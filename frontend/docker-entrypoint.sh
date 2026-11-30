#!/bin/sh
# Container entrypoint of the cloud frontend.
#
# Writes js/config.js from API_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, then starts Caddy.
# Every value is validated against a strict pattern first, so nothing can be injected into the
# JavaScript file or the Content-Security-Policy header. The secret key, or any JWT-style key, is
# refused. Errors name the variable, never its value.
#
# WEB_ROOT (default /srv) is where the site lives. CONFIG_ONLY=1 writes the file and exits (tests).
set -eu

WEB_ROOT="${WEB_ROOT:-/srv}"
NEWLINE='
'
failed=0

fail() {
  printf 'docker-entrypoint: %s\n' "$1" >&2
  failed=1
}

# matches VALUE ERE: true when VALUE is a single line that matches the anchored pattern.
matches() {
  case "$1" in
    *"$NEWLINE"*) return 1 ;;
  esac
  printf '%s' "$1" | LC_ALL=C grep -Eq "$2"
}

check_origin() {
  name="$1"
  value="$2"
  if [ -z "$value" ]; then
    fail "$name is missing or empty"
  elif [ "${#value}" -gt 260 ] || ! matches "$value" '^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$'; then
    fail "$name must be an https origin like https://host.example.com (no path, no trailing slash)"
  fi
}

check_origin API_URL "${API_URL-}"
check_origin SUPABASE_URL "${SUPABASE_URL-}"

key="${SUPABASE_PUBLISHABLE_KEY-}"
if [ -z "$key" ]; then
  fail "SUPABASE_PUBLISHABLE_KEY is missing or empty"
elif ! matches "$key" '^sb_publishable_[A-Za-z0-9_-]{10,200}$'; then
  fail "SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_...); secret and JWT keys are refused"
fi

if [ "$failed" -ne 0 ]; then
  printf 'docker-entrypoint: refusing to start\n' >&2
  exit 1
fi

# Overwritten, never appended. In the image the file already exists and is the only one in the web
# root the server's user may write, so the directory itself stays read-only.
target="$WEB_ROOT/js/config.js"
{
  printf '%s\n' '// Generated at container start by docker-entrypoint.sh. Do not edit.'
  printf '%s\n' 'export const config = {'
  printf '  apiUrl: "%s",\n' "$API_URL"
  printf '  supabaseUrl: "%s",\n' "$SUPABASE_URL"
  printf '  supabasePublishableKey: "%s",\n' "$key"
  printf '%s\n' '};'
} >"$target"

# The Caddyfile builds its Content-Security-Policy from these validated origins only.
CSP_API_ORIGIN="$API_URL"
CSP_SUPABASE_ORIGIN="$SUPABASE_URL"
export CSP_API_ORIGIN CSP_SUPABASE_ORIGIN

if [ "${CONFIG_ONLY:-}" = "1" ]; then
  exit 0
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
