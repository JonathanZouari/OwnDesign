#!/bin/sh
# Writes js/config.js from API_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, then runs the given command.
#
# The file is JavaScript served to every browser, so each value must pass a strict allowlist and the key
# must be a browser-safe one. Nothing is trimmed or repaired, and a rejected value is never printed:
# it may be a secret.
set -eu
LC_ALL=C # bracket ranges below mean ASCII only

WEB_ROOT=${WEB_ROOT:-/srv}

fail() {
  printf 'entrypoint: %s\n' "$1" >&2
  exit 1
}

require() {
  [ -n "$2" ] || fail "$1 is missing or empty"
}

# https://host[:port][/path], or http:// for the local machine. No credentials, query or fragment.
check_url() {
  require "$1" "$2"
  case $2 in
    *[!A-Za-z0-9._:/-]*) fail "$1 contains a character that is not allowed in a URL here" ;;
    */) fail "$1 must not end with a slash" ;;
    https://*) scheme=https rest=${2#https://} ;;
    http://*) scheme=http rest=${2#http://} ;;
    *) fail "$1 must start with https://" ;;
  esac
  authority=${rest%%/*}
  host=${authority%%:*}
  case $host in
    '' | [!A-Za-z0-9]*) fail "$1 has no valid host name" ;;
  esac
  if [ "$host" != "$authority" ]; then
    case ${authority#*:} in
      '' | *[!0-9]*) fail "$1 has an invalid port" ;;
    esac
  fi
  if [ "$scheme" = http ]; then
    case $host in
      localhost | 127.0.0.1) ;;
      *) fail "$1 must use https (http is allowed only for localhost and 127.0.0.1)" ;;
    esac
  fi
}

# A legacy API key is a JWT. Only one whose payload says role "anon" may reach the browser.
check_anon_jwt() {
  name=$1
  payload=${2#*.}
  signature=${payload#*.}
  payload=${payload%%.*}
  case $2 in
    .* | *. | *..* | *.*.*.*) fail "$name is not a well-formed key" ;;
  esac
  [ -n "$payload" ] && [ -n "$signature" ] || fail "$name is not a well-formed key"

  base64_text=$(printf '%s' "$payload" | tr '_-' '/+')
  case $((${#base64_text} % 4)) in
    1) fail "$name is not a well-formed key" ;;
    2) base64_text="$base64_text==" ;;
    3) base64_text="$base64_text=" ;;
  esac
  # Decoded twice because in a pipeline the exit status of base64 would be lost.
  printf '%s' "$base64_text" | base64 -d >/dev/null 2>&1 || fail "$name is not a well-formed key"
  claims=$(printf '%s' "$base64_text" | base64 -d | tr '\r\n\t' '   ')

  case $claims in
    *service_role*) fail "$name is a service_role key. Use the publishable (anon) key" ;;
    # An escape could spell another role in a way the text checks below would not see.
    *\\*) fail "$name has claims that cannot be checked" ;;
  esac
  roles=$(printf '%s' "$claims" | grep -o '"role"' | wc -l)
  [ "$roles" -eq 1 ] && printf '%s' "$claims" | grep -q '"role" *: *"anon" *[,}]' ||
    fail "$name is not an anon key. Use the publishable (anon) key"
}

check_key() {
  require "$1" "$2"
  case $2 in
    *[!A-Za-z0-9._-]*) fail "$1 contains a character that is not allowed in a key" ;;
    *sb_secret_*) fail "$1 is a secret key. Use the publishable key" ;;
    *service_role*) fail "$1 is a service_role key. Use the publishable key" ;;
    sb_publishable_*.*) fail "$1 is not a well-formed publishable key" ;;
    sb_publishable_?*) ;;
    *.*.*) check_anon_jwt "$1" "$2" ;;
    *) fail "$1 must be a publishable key or a legacy anon key" ;;
  esac
}

check_url API_URL "${API_URL-}"
check_url SUPABASE_URL "${SUPABASE_URL-}"
check_key SUPABASE_PUBLISHABLE_KEY "${SUPABASE_PUBLISHABLE_KEY-}"

directory="$WEB_ROOT/js"
mkdir -p "$directory" || fail "cannot create the js directory in WEB_ROOT"
# Written beside the target and renamed, so the server never reads half a file.
temporary="$directory/.config.js.$$"
cat >"$temporary" <<EOF || fail "cannot write config.js in WEB_ROOT"
// Written at container start by deploy/entrypoint.sh. Only browser-safe values belong here.
export const config = {
  apiUrl: "$API_URL",
  supabaseUrl: "$SUPABASE_URL",
  supabasePublishableKey: "$SUPABASE_PUBLISHABLE_KEY",
};
EOF
chmod 644 "$temporary"
mv -f "$temporary" "$directory/config.js" || fail "cannot replace config.js in WEB_ROOT"

exec "$@"
