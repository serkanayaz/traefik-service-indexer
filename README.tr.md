# Traefik Service Indexer

**Docker servislerinizi otomatik keşfeden ve `.lan` alan adlarıyla erişilebilir kılan, kendi sunucunuzda çalışan ev ağı kontrol paneli.** Traefik reverse proxy, AdGuard Home DNS ve hafif bir Node.js arayüzü ile `192.168.1.x:8080` yerine `grafana.lan` yazmanız yeterli.

[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](compose.yaml)
[![Traefik](https://img.shields.io/badge/Traefik-v3-24A1C1?logo=traefikproxy&logoColor=white)](traefik.yml)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)](panel/)

🌐 [English](README.md) | **Türkçe**

![Kontrol Paneli — Masaüstü](docs/screenshots/dashboard-desktop.jpg)

<details>
<summary>Mobil Görünüm</summary>

![Kontrol Paneli — Mobil](docs/screenshots/dashboard-mobile.png)

</details>

## Neden Traefik Service Indexer?

Ev ağınızda Docker konteynerları çalıştırıyorsanız, muhtemelen servislere IP adresi ve port numarası ezberleyerek erişiyorsunuzdur. Bu proje tam olarak bunu çözer:

- **Yer imi defterine son** — `192.168.1.50:3000` yerine `grafana.lan` yazın
- **Manuel güncelleme yok** — yeni konteynerlar Traefik etiketleri sayesinde otomatik keşfedilir
- **Tek bir kontrol paneli** — tüm servisler, sağlık durumları ve hangi cihazda çalıştıkları tek ekranda
- **Sıfır yapılandırma DNS** — tek bir joker kural tüm `.lan` alan adlarını yönetir
- **Reklam engelleme dahil** — DNS zaten AdGuard Home üzerinden geçtiği için ağ genelinde reklam engelleme ücretsiz gelir

## Özellikler

### Servis Keşfi ve Yönlendirme
- **Otomatik Docker servis keşfi** — Traefik etiketleri üzerinden
- **`.lan` alan adı yönlendirme** — AdGuard Home joker DNS + Traefik reverse proxy
- **Çoklu cihaz desteği** — diğer makinelerdeki servislere Traefik File provider ile yönlendirme

### Kontrol Paneli (`index.lan`)
- Gerçek zamanlı sağlık kontrolü (yeşil/kırmızı durum göstergeleri)
- Sürükle-bırak ile servis gruplama ve sıralama (gruplar ve kartlar)
- Favoriler, arama ve çoklu sıralama modu (isim, durum, özel)
- Harici URL'ler için yer imleri (Docker dışı servisler)
- Görünen ad, açıklama ve cihaz bilgisi satır içi düzenleme
- Etkinleştir/devre dışı bırak ve göster/gizle düğmeleri (sunucu tarafında kalıcı)
- Çoklu dil desteği (İngilizce / Türkçe)
- Mobil uyumlu tasarım ve dokunmatik sürükle-bırak

### Ağ
- **Ağ genelinde reklam engelleme** — AdGuard Home ile
- **Joker DNS** — servis başına DNS yapılandırması gerekmez

## Mimari

```
Tarayıcı ──▶ *.lan ──▶ AdGuard Home (DNS) ──▶ Sunucu IP
                            │
                       Traefik (reverse proxy :80)
                        ┌───┴────┐
                Docker provider  File provider
                (yerel konteynerlar) (uzak makineler)
                            │
                       index-panel ──▶ Traefik API (yönlendiriciler/servisler)
```

## Bileşenler

| Bileşen | Araç | Port |
|---------|------|------|
| DNS + Reklam Engelleme | AdGuard Home | 53 (DNS), 80 (Web Arayüzü) |
| Reverse Proxy | Traefik v3 | 80 (HTTP), 8080 (Kontrol Paneli) |
| Servis Paneli | index-panel (Node.js) | 3000 (dahili) |

## Hızlı Başlangıç

### Gereksinimler

- Sunucunuzda Docker ve Docker Compose v2+ (Linux önerilir)
- Özel DNS sunucusu ayarlamaya izin veren bir modem/yönlendirici

### 1. Klonlayın ve Yapılandırın

```bash
git clone https://github.com/serkanayaz/traefik-service-indexer.git
cd traefik-service-indexer

# Örnek dosyalardan kendi yapılandırmanızı oluşturun
cp panel/services.example.json panel/services.json
cp external-routes.example.yml external-routes.yml
cp AdGuardHome.example.yaml AdGuardHome.yaml
```

`AdGuardHome.yaml` dosyasını düzenleyin:
- bcrypt şifre hash'inizi ayarlayın (`htpasswd -nbBC 10 "" sifreniz | cut -d: -f2`)
- Joker DNS yönlendirme IP'sini sunucunuzun IP'si ile değiştirin

`panel/services.json` dosyasını düzenleyin:
- Servislerinizi `expected` dizisine ekleyin

### 2. Çalıştırın

```bash
docker compose up -d
```

### 3. Modem/Yönlendirici DNS Ayarı

Modem veya yönlendiricinizin birincil DNS sunucusunu Docker sunucunuzun IP adresi olarak ayarlayın. Tüm `*.lan` istekleri AdGuard Home tarafından çözümlenip Traefik üzerinden yönlendirilecektir.

### 4. Erişim

| Adres | Açıklama |
|-------|----------|
| `http://index.lan` | Servis kontrol paneli |
| `http://adguard.lan` | AdGuard Home yönetim paneli |
| `http://traefik.lan` | Traefik kontrol paneli |

## Yeni Servis Ekleme

### Docker Servisi (Aynı Makine)

Konteynerinizin `docker-compose.yml` dosyasına Traefik etiketlerini ekleyin:

```yaml
labels:
  - "traefik.enable=true"
  - "traefik.http.routers.uygulamam.rule=Host(`uygulamam.lan`)"
  - "traefik.http.routers.uygulamam.entrypoints=web"
  - "traefik.http.services.uygulamam.loadbalancer.server.port=8080"
  - "traefik.docker.network=proxy"
  - "panel.device=Sunucum"
```

Konteyneri `proxy` ağına bağlayın:

```yaml
networks:
  - default
  - proxy

networks:
  proxy:
    external: true
```

### Uzak Servis (Ağdaki Başka Bir Makine)

`external-routes.yml` dosyasına ekleyin:

```yaml
http:
  routers:
    uygulamam:
      rule: "Host(`uygulamam.lan`)"
      entrypoints:
        - web
      service: uygulamam
  services:
    uygulamam:
      loadBalancer:
        servers:
          - url: "http://MAKINE_IP:PORT"
```

Servis başına DNS yapılandırması gerekmez — joker kural (`*.lan`) her şeyi zaten sunucunuza yönlendirir.

### Beklenen Servisler Listesi

`panel/services.json` → `expected` dizisine ekleyin; böylece servis çöktüğünde kontrol panelinde "EKSİK" göstergesi görünür:

```json
{ "name": "uygulamam", "host": "uygulamam.lan", "device": "Sunucum", "desc": "Uygulama açıklaması" }
```

## Dosya Yapısı

| Dosya | Açıklama |
|-------|----------|
| `compose.yaml` | Docker Compose — AdGuard Home + Traefik + index-panel |
| `traefik.yml` | Traefik statik yapılandırma (Docker + File provider) |
| `external-routes.yml` | Uzak servisler için Traefik File provider yönlendirmeleri |
| `AdGuardHome.yaml` | AdGuard Home yapılandırması |
| `panel/` | Kontrol paneli uygulaması (Dockerfile, server.js, index.html, services.json) |
| `deploy.sh` | Tek komutla dağıtım yardımcı betiği |

## Sorun Giderme

### AdGuard Home Çöktü (İnternet Yok)

1. Modem DNS'ini geçici olarak `1.1.1.1` veya `8.8.8.8` yapın
2. Konteyneri yeniden başlatın: `docker compose restart adguard-home`

### Tamamen Kaldırma

1. Modem DNS'ini orijinal ayarlarına geri alın
2. Tüm konteynerleri durdurun: `docker compose down`
3. Diğer Docker Compose dosyalarındaki Traefik etiketlerini kaldırın

## Destek

- **Hata bildirimi ve özellik istekleri** — [Issue açın](https://github.com/serkanayaz/traefik-service-indexer/issues)
- **Sorular ve tartışmalar** — [GitHub Discussions](https://github.com/serkanayaz/traefik-service-indexer/discussions)

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
