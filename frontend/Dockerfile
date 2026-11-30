# Static frontend served by Caddy. js/config.js is written at start by docker-entrypoint.sh from
# API_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY; it is never part of the image.
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

# Only the site itself: pages, styles, scripts, images, vendored libraries.
COPY *.html /srv/
COPY css /srv/css
COPY js /srv/js
COPY img /srv/img
COPY vendor /srv/vendor
COPY Caddyfile /etc/caddy/Caddyfile
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Runs as an unprivileged user. Copying the binary drops its cap_net_bind_service file capability,
# which is not needed on Railway's high $PORT and would stop it starting under no-new-privileges.
# The only path under /srv this user may write is js/config.js.
RUN set -eux; \
    cp /usr/bin/caddy /usr/bin/caddy.nocap; \
    mv /usr/bin/caddy.nocap /usr/bin/caddy; \
    chmod 0755 /usr/bin/caddy /usr/local/bin/docker-entrypoint.sh; \
    addgroup -S -g 10001 web; \
    adduser -S -D -H -u 10001 -G web web; \
    rm -f /srv/js/config.js /srv/js/config.example.js; \
    touch /srv/js/config.js; \
    chown web:web /srv/js/config.js; \
    chmod -R a+rX,go-w /srv; \
    chown -R web:web /config /data; \
    caddy version

USER web
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD []
