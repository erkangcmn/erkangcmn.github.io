# Mimari ve çalışma sözleşmesi

Vite + Three.js 0.180. Yeni modüller TypeScript, eski `src/main.js` ve `src/world/*.js` JavaScript.
Ortak koordinatlar, ışık yönü ve arayüzler: `src/shared/world.ts`. Dokular: `src/shared/assets.ts`.

## Görsel hedef
Gün batımı sonrası, yağmur yeni dinmiş. Az renk: soğuk mavi-mor gölgeler, tek sıcak kaynak (güneş) ve neonlar.
Arkadan ışık, ince sis, ıslak zemin yansıması. Hiçbir büyük yüzey düz renk değil; kenarlar yuvarlatılmış;
ölçüler gerçek. Oyuncak ya da low-poly görünümü kabul edilmez.

## Bütçe (Intel Iris Xe, 1600×900, 60 fps)
Karede toplam en çok 220 çizim çağrısı, 450 bin üçgen. Aynı malzemeli sabit parçalar birleştirilir,
tekrarlananlar `InstancedMesh` olur. Kare başına bellek ayrılmaz. Kalite 0/1/2; 1 bu bilgisayarın seviyesi.

## Kurallar
- Kod adları ve dosya adları İngilizce, yorum ve arayüz metni Türkçe (Türkçe harflerle).
- Dış model ya da yeni doku indirilmez. Yeni paket eklenmez.
- Kapı, çarpışma ve etkileşim çalışmaya devam eder.
