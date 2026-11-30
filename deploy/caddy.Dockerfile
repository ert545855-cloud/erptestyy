# Cloudflare DNS eklentili Caddy (tek wildcard sertifika için)
# docker-compose.yml'de caddy servisinde "image: caddy:2.8" yerine:
#   build: { context: ., dockerfile: deploy/caddy.Dockerfile }
FROM caddy:2.8-builder AS builder
RUN xcaddy build --with github.com/caddy-dns/cloudflare

FROM caddy:2.8
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
