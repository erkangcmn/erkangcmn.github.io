# erkangcmn.github.io

Erkan Göçmen'in kişisel portfolyo sitesi: https://erkangcmn.github.io/

## Yapı

- `index.html` — sayfa iskeleti ve stiller
- `src/main.js` — makineler, makinelerde oynanan oyunlar, girdi ve ana döngü
- `src/hall/` — salonun içi, makine gövdeleri, neonlar, pişmiş ışık
- `src/world/` — sokak, trafik, çarpışma, hayvanlar ve davranışları, kalite kademesi
- `src/bosphorus/` — sahil, iskele, köprü, karşı kıyı, su ve gökyüzü
- `src/dragon/`, `src/flight/` — ejderha; uçuş, görevler ve salon işareti
- `src/outdoors.js` — açık havanın salona bağlandığı yer
- `src/shared/` — ortak ölçüler, renkler ve doku yükleyici (`docs/architecture.md`)
- `public/` — olduğu gibi yayınlanan dosyalar: `data/`, `oyunlar/`, `assets3d/` (Poly Haven, CC0)
- `preview/` — modülleri tek başına gösteren geliştirme sayfaları; yayına girmez
- `public/klasik/` — sade HTML sürümü

## Güncelleme

- **Profil bilgileri kendiliğinden güncellenir:** `.github/workflows/profile.yml` her gün `tools/update-profile.mjs` betiğini çalıştırır; katkılar, rozetler, depolar ve bio `public/data/profile.json` dosyasına yazılır.
- Yeni proje eklemek için `public/data/site-data.js` içindeki `SITE_PROJECTS` dizisine bir kayıt ekle (3D salon ve klasik site ortak kullanır; salondaki makine görünümü `src/main.js` içindeki `PROJECTS`'te).

## Yerelde çalıştırma

`pnpm install`, ardından `pnpm dev`. Yayın derlemesi `pnpm build` ile `dist/` klasörüne çıkar; `master` dalına gönderilen her değişikliği `.github/workflows/deploy.yml` kendiliğinden yayınlar.

Kalite kademesi `?q=0`, `?q=1`, `?q=2` ile elle seçilebilir; kasan bir makinede `?q=0` en hafifidir. Kademe kare süresine göre kendiliğinden de iner: önce parlama, sonra açık havanın görüş mesafesi (`detail`), çimen ve tüy, en sonda çözünürlük. `?debug=1` test kancasını açar.

Tarayıcı 3D'yi ekran kartı yerine işlemciyle çiziyorsa (Chrome'da donanım hızlandırma kapalıysa) salon açılmadan önce seçenek sunulur: klasik site ya da `?force3d=1` ile en hafif ayarlarla 3D. O ayarda piksel oranı 0,5'ten başlar, görüş mesafesi 0,12'ye iner, kenar yumuşatma kapalıdır.

Uçuşta: `W A S D` yönlen, `Boşluk` kanat çırp, `Shift` hızlan, `X` havada askıda dur, `F` ateş, `Q` görevler, `C` kamera, `E` in.
