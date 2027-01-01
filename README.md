# Traefik Service Indexer

**A self-hosted homelab dashboard that automatically discovers your Docker services and makes them accessible via clean `.lan` domains.** Built with Traefik reverse proxy, AdGuard Home DNS, and a lightweight Node.js dashboard — replace `192.168.1.x:8080` with `grafana.lan`.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](compose.yaml)
[![Traefik](https://img.shields.io/badge/Traefik-v3-24A1C1?logo=traefikproxy&logoColor=white)](traefik.yml)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)](panel/)

**English** | [Türkçe](README.tr.md)

![Dashboard — Desktop](docs/screenshots/dashboard-desktop.jpg)

<details>
<summary>Mobile View</summary>

![Dashboard — Mobile](docs/screenshots/dashboard-mobile.png)

</details>

## Why Traefik Service Indexer?

If you run Docker containers on your home network, you probably access them by memorizing IP addresses and port numbers. This project solves that:

- **No more bookmarks** — type `grafana.lan` instead of `192.168.1.50:3000`
- **No manual updates** — new containers are discovered automatically via Traefik labels
- **Single dashboard** — see all services, their health status, and which machine they run on
- **Zero-config DNS** — one wildcard rule handles all `.lan` domains
- **Ad blocking included** — network-wide via AdGuard Home, since it's already handling your DNS

## Features

### Service Discovery & Routing
- **Automatic Docker service discovery** via Traefik labels
- **`.lan` domain routing** with AdGuard Home wildcard DNS + Traefik reverse proxy
- **Cross-machine routing** to services on other machines via Traefik File provider

### Dashboard (`index.lan`)
- Real-time health checks with green/red status indicators
- Service grouping with drag-and-drop reordering (groups and cards)
- Favorites, search, and multiple sort modes (name, status, custom)
- Bookmarks for external URLs (non-Docker services)
- Inline editing for display name, description, and device
- Enable/disable and show/hide toggles with server-side persistence
- Multi-language support (English / Turkish)
- Mobile-responsive design with touch-friendly drag-and-drop

### Network
- **Network-wide ad blocking** via AdGuard Home
- **Wildcard DNS** — no per-service DNS configuration needed

## Architecture

```
Browser ──▶ *.lan ──▶ AdGuard Home (DNS) ──▶ Server IP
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
| DNS + Ad Blocking | AdGuard Home | 53 (DNS), 80 (Web UI) |
| Reverse Proxy | Traefik v3 | 80 (HTTP), 8080 (Dashboard) |
| Service Dashboard | index-panel (Node.js) | 3000 (internal) |

## Quick Start

### Prerequisites

- Docker & Docker Compose v2+ on your server (Linux recommended)
- A router that allows setting a custom DNS server

### 1. Clone and Configure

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

### 3. Configure Your Router's DNS

Set your router's primary DNS server to your Docker host's IP. All `*.lan` requests will be resolved by AdGuard Home and routed through Traefik.

### 4. Access Your Services

| URL | Description |
|-----|-------------|
| `http://index.lan` | Service dashboard |
| `http://adguard.lan` | AdGuard Home admin panel |
| `http://traefik.lan` | Traefik dashboard |

## How to Add a New Service

### Docker Service (Same Machine)

Add Traefik labels to your container's `docker-compose.yml`:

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

### Remote Service (Another Machine on Your Network)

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

No per-service DNS configuration needed — the wildcard (`*.lan`) already resolves everything to your server.

### Expected Services List

Add to `panel/services.json` → `expected` array so the dashboard shows a "MISSING" indicator when a service goes down:

```json
{ "name": "myapp", "host": "myapp.lan", "device": "MyServer", "desc": "My application" }
```

## File Structure

| File | Description |
|------|-------------|
| `compose.yaml` | Docker Compose — AdGuard Home + Traefik + index-panel |
| `traefik.yml` | Traefik static config (Docker + File providers) |
| `external-routes.yml` | Traefik File provider routes for remote services |
| `AdGuardHome.yaml` | AdGuard Home configuration |
| `panel/` | Dashboard app (Dockerfile, server.js, index.html, services.json) |
| `deploy.sh` | One-command deployment helper script |

## Troubleshooting

### AdGuard Home Is Down (No Internet)

1. Temporarily set your router's DNS to `1.1.1.1` or `8.8.8.8`
2. Restart the container: `docker compose restart adguard-home`

### Full Removal

1. Revert your router's DNS to its original settings
2. Stop all containers: `docker compose down`
3. Remove Traefik labels from your other Docker Compose files

## Support

- **Bug reports & feature requests** — [Open an issue](https://github.com/serkanayaz/traefik-service-indexer/issues)
- **Questions & discussions** — [GitHub Discussions](https://github.com/serkanayaz/traefik-service-indexer/discussions)

## License

This project is licensed under the [MIT License](LICENSE).

---

## Türkçe

Türkçe dokümantasyon için [README.tr.md](README.tr.md) dosyasına bakınız.
