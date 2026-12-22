# erkangcmn.github.io

Erkan Göçmen'in kişisel portfolyo sitesi: https://erkangcmn.github.io/

## Yapı

- `index.html` — 3D salon: sayfa iskeleti, stiller, makineler ve makinelerde oynanan oyunlar
- `world/street.js` — sokak, dükkânlar, park, Katkı Apartmanı, arabalar, top
- `world/animals.js` — kedi, köpek ve güvercin modelleri ile animasyonları (dış model dosyası yok, kodla üretilir)
- `world/life.js` — hayvanların davranışları, mama kabı, gazoz otomatı, sesler
- `world/quality.js` — cihaza göre kalite kademesi; yavaşlarsa kendiliğinden düşer
- `world/core.js` — ortak yardımcılar (doku, geometri birleştirme, pişmiş ışık)
- `oyunlar/yildiz-pilotu.js` — tam ekran pinball
- `vendor/three/` — Three.js 0.180 (CDN'e bağımlı kalmamak için depoda)
- `klasik/` — sade HTML sürümü

## Güncelleme

- **Profil bilgileri kendiliğinden güncellenir:** `.github/workflows/profile.yml` her gün `tools/update-profile.mjs` betiğini çalıştırır; katkılar, rozetler, depolar ve bio `data/profile.json` dosyasına yazılır.
- Yeni proje eklemek için `data/site-data.js` içindeki `SITE_PROJECTS` dizisine bir kayıt ekle (3D salon ve klasik site ortak kullanır; salondaki makine görünümü `index.html` içindeki `PROJECTS`'te).

## Yerelde çalıştırma

Derleme adımı yok ama modüller için bir sunucu gerekir: `npx http-server .`

Kalite kademesi `?q=0`, `?q=1`, `?q=2` ile elle seçilebilir. `?debug=1` test kancasını açar.
