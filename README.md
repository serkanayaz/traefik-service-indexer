# Traefik Service Indexer

A self-hosted LAN service discovery and dashboard system using **Traefik** reverse proxy, **AdGuard Home** DNS, and a custom **index-panel** web UI. Access all your home lab services via memorable `.lan` domains (`grafana.lan`, `traefik.lan`, etc.) with network-wide ad blocking.

![License](https://img.shields.io/badge/license-MIT-blue.svg)

## Features

- **Automatic service discovery** — Traefik detects Docker containers via labels
- **`.lan` domain routing** — AdGuard Home wildcard DNS + Traefik reverse proxy
- **Service dashboard** (`index.lan`) with:
  - Real-time health checks (green/red status indicators)
  - Service grouping with drag-and-drop reordering
  - Favorites, search, and multiple sort modes (name, status, custom)
  - Bookmarks for external URLs
  - Inline editing (display name, description, device)
  - Enable/disable and show/hide toggles with server-side persistence
  - Multi-language support (English / Turkish)
  - Mobile-responsive design
- **Cross-machine support** — route to services on other machines via Traefik File provider
- **Ad blocking** — network-wide via AdGuard Home

## Architecture

```
Browser ──▶ *.lan ──▶ AdGuard Home (DNS) ──▶ 192.168.x.x
                          │
                     Traefik (reverse proxy :80)
                      ┌───┴────┐
              Docker provider  File provider
              (local containers) (remote machines)
                          │
                     index-panel ──▶ Traefik API (routers/services)
```

## Components

| Component | Tool | Port |
|-----------|------|------|
| DNS + ad blocking | AdGuard Home | 53 (DNS), 80 (web) |
| Reverse proxy | Traefik v3 | 80 (HTTP), 8080 (dashboard) |
| Service dashboard | index-panel (Node.js) | 3000 (internal) |

## Quick Start

### Prerequisites

- Docker & Docker Compose on your server
- A router that lets you set a custom DNS server

### 1. Clone and configure

```bash
git clone https://github.com/serkanayaz/traefik-service-indexer.git
cd traefik-service-indexer

# Create your config files from examples
cp panel/services.example.json panel/services.json
cp external-routes.example.yml external-routes.yml
cp AdGuardHome.example.yaml AdGuardHome.yaml
```

Edit `AdGuardHome.yaml`:
- Set your bcrypt password hash (`htpasswd -nbBC 10 "" yourpassword | cut -d: -f2`)
- Change the wildcard DNS rewrite IP to your server's IP

Edit `panel/services.json`:
- Add your services to the `expected` array

### 2. Deploy

```bash
docker compose up -d
```

### 3. Configure your router's DNS

Set your router's DNS server to your Docker host's IP. All `*.lan` requests will be resolved by AdGuard Home and routed by Traefik.

### 4. Access

- `http://index.lan` — Service dashboard
- `http://adguard.lan` — AdGuard Home admin
- `http://traefik.lan` — Traefik dashboard

## Adding a New Service

### Docker service (same machine)

Add Traefik labels to your container:

```yaml
labels:
  - "traefik.enable=true"
  - "traefik.http.routers.myapp.rule=Host(`myapp.lan`)"
  - "traefik.http.routers.myapp.entrypoints=web"
  - "traefik.http.services.myapp.loadbalancer.server.port=8080"
  - "traefik.docker.network=proxy"
  - "panel.device=MyServer"
```

Connect the container to the `proxy` network:

```yaml
networks:
  - default
  - proxy

networks:
  proxy:
    external: true
```

### Remote service (another machine)

Add to `external-routes.yml`:

```yaml
http:
  routers:
    myapp:
      rule: "Host(`myapp.lan`)"
      entrypoints:
        - web
      service: myapp
  services:
    myapp:
      loadBalancer:
        servers:
          - url: "http://MACHINE_IP:PORT"
```

No DNS configuration needed — the wildcard (`*.lan`) already resolves everything to your server.

### Expected services list

Add to `panel/services.json` → `expected` array so the dashboard shows "MISSING" status when a service is down:

```json
{ "name": "myapp", "host": "myapp.lan", "device": "MyServer", "desc": "My application" }
```

## File Structure

| File | Description |
|------|-------------|
| `compose.yaml` | Docker Compose — AdGuard Home + Traefik + index-panel |
| `traefik.yml` | Traefik static config (Docker + File providers) |
| `external-routes.yml` | Routes for remote services (File provider) |
| `AdGuardHome.yaml` | AdGuard Home config backup |
| `panel/` | Dashboard app (Dockerfile, server.js, index.html, services.json) |
| `deploy.sh` | Deployment helper script |

## Rollback

### AdGuard Home is down (no internet)

1. Temporarily set your router's DNS to `1.1.1.1`
2. Restart: `docker compose restart adguard-home`

### Full removal

1. Revert your router's DNS to its original settings
2. Stop containers: `docker compose down`
3. Remove Traefik labels from other compose files

## Support

- **Bug reports & feature requests** — [Open an issue](https://github.com/serkanayaz/traefik-service-indexer/issues)
- **Questions & discussions** — [GitHub Discussions](https://github.com/serkanayaz/traefik-service-indexer/discussions)

## License

[MIT](LICENSE)

---

## Türkçe

Ev ağındaki servislere IP:port yerine anlamlı isimlerle erişim (`grafana.lan`, `traefik.lan` vb.) ve ağ düzeyinde reklam engelleme. Detaylı kurulum ve kullanım için yukarıdaki İngilizce dokümantasyona bakınız.
