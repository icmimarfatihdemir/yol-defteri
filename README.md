# Yol Defteri

Araçla yapılan yolculukları konumdan kaydeden, kilometreyi ve gidilen illeri haritada gösteren, iPhone ana ekranına eklenebilen web uygulaması.

- Kayıtlar yalnızca kullanıcının telefonunda (IndexedDB) durur; depoda ya da sunucuda kişisel veri yoktur. Yer aranırken yazılan metin ve yaklaşık bölge Photon'a, "ara" düğmesine basılınca metin, haritaya basılı tutulunca o nokta Nominatim'e, yol hesaplanırken başlangıç, durak ve varış noktaları OSRM genel sunucusuna gönderilir.
- Derleme adımı yoktur; klasörün HTTPS ile sunulması yeterlidir.
- `core.js` hesaplar ve dosya okuma, `app.js` ekranlar, `plan.js` arama, yol seçimi ve yol tarifi, `data/` sadeleştirilmiş sınırlar ve yollar.
- Bir dosya değişince `sw.js` içindeki `SURUM` artırılmalıdır, yoksa telefonlar eski sürümü gösterir.
- Test: `npm test`

Veri: Natural Earth (kamu malı), OpenStreetMap katkıcıları (ODbL). Leaflet (BSD-2), Overpass yazı tipi (OFL).
