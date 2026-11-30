# Caddy 2.11.9 (alpine), pinned by tag and by multi-arch index digest.
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

COPY Caddyfile /etc/caddy/Caddyfile

# Only the site goes under /srv. js/config.js is answered by Caddy from the environment.
COPY *.html /srv/
COPY css /srv/css
COPY img /srv/img
COPY js /srv/js
COPY vendor /srv/vendor

# The base image's default command runs: caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
