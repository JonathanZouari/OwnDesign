# Railway service with root directory /frontend. Static files served by Caddy; no build step.
FROM caddy:2.11.9-alpine

# The binary carries a capability for ports below 1024, which an unprivileged container may refuse
# to execute. The site listens on $PORT (8080), so a plain copy without the capability is enough.
RUN cp /usr/bin/caddy /usr/bin/caddy.plain && mv /usr/bin/caddy.plain /usr/bin/caddy \
    && adduser -D -H -u 10001 app

COPY Caddyfile /etc/caddy/Caddyfile
COPY deploy/entrypoint.sh /usr/local/bin/entrypoint.sh

# The web root is an explicit list: a new page directory must be added here
# (tests/deploy-config.test.js fails until it is).
COPY *.html /srv/
COPY css /srv/css
COPY img /srv/img
COPY js /srv/js
COPY samples /srv/samples
COPY vendor /srv/vendor

# config.js is written at start by the entrypoint, the only thing that may write in the web root.
RUN rm -f /srv/js/config.js /srv/js/config.example.js \
    && chown app /srv/js \
    && chown -R app /config /data

ENV WEB_ROOT=/srv
USER app

ENTRYPOINT ["sh", "/usr/local/bin/entrypoint.sh"]
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
