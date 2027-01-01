// Yol Defteri - hesap katmanı. Ekrana dokunmaz; Node'da da test edilebilir.

// İl merkezleri (plaka sırasıyla): ad, enlem, boylam
export const ILLER = [null,
['Adana',37.00,35.32],['Adıyaman',37.76,38.28],['Afyonkarahisar',38.76,30.54],['Ağrı',39.72,43.05],['Amasya',40.65,35.83],
['Ankara',39.93,32.86],['Antalya',36.90,30.70],['Artvin',41.18,41.82],['Aydın',37.85,27.84],['Balıkesir',39.65,27.88],
['Bilecik',40.14,29.98],['Bingöl',38.88,40.50],['Bitlis',38.40,42.11],['Bolu',40.73,31.61],['Burdur',37.72,30.29],
['Bursa',40.19,29.06],['Çanakkale',40.15,26.41],['Çankırı',40.60,33.61],['Çorum',40.55,34.95],['Denizli',37.78,29.09],
['Diyarbakır',37.91,40.24],['Edirne',41.68,26.56],['Elazığ',38.68,39.22],['Erzincan',39.75,39.49],['Erzurum',39.90,41.27],
['Eskişehir',39.78,30.52],['Gaziantep',37.06,37.38],['Giresun',40.91,38.39],['Gümüşhane',40.46,39.48],['Hakkâri',37.58,43.74],
['Hatay',36.20,36.16],['Isparta',37.76,30.55],['Mersin',36.81,34.64],['İstanbul',41.02,28.96],['İzmir',38.42,27.14],
['Kars',40.60,43.10],['Kastamonu',41.38,33.78],['Kayseri',38.73,35.49],['Kırklareli',41.73,27.22],['Kırşehir',39.15,34.16],
['Kocaeli',40.77,29.94],['Konya',37.87,32.48],['Kütahya',39.42,29.98],['Malatya',38.35,38.31],['Manisa',38.61,27.43],
['Kahramanmaraş',37.58,36.93],['Mardin',37.31,40.74],['Muğla',37.22,28.36],['Muş',38.74,41.49],['Nevşehir',38.62,34.71],
['Niğde',37.97,34.68],['Ordu',40.98,37.88],['Rize',41.02,40.52],['Sakarya',40.77,30.40],['Samsun',41.29,36.33],
['Siirt',37.93,41.94],['Sinop',42.02,35.15],['Sivas',39.75,37.02],['Tekirdağ',40.98,27.51],['Tokat',40.31,36.55],
['Trabzon',41.00,39.72],['Tunceli',39.11,39.55],['Şanlıurfa',37.16,38.79],['Uşak',38.67,29.41],['Van',38.50,43.38],
['Yozgat',39.82,34.81],['Zonguldak',41.45,31.79],['Aksaray',38.37,34.03],['Bayburt',40.26,40.22],['Karaman',37.18,33.22],
['Kırıkkale',39.84,33.51],['Batman',37.89,41.13],['Şırnak',37.52,42.46],['Bartın',41.63,32.34],['Ardahan',41.11,42.70],
['Iğdır',39.92,44.04],['Yalova',40.65,29.27],['Karabük',41.20,32.62],['Kilis',36.72,37.12],['Osmaniye',37.07,36.25],['Düzce',40.84,31.16]];

const R = 6371008.8, RAD = Math.PI / 180;
export function mesafe(aLat, aLng, bLat, bLng) { // metre
  const dLat = (bLat - aLat) * RAD, dLng = (bLng - aLng) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/* ---------- Koordinattan il / ülke bulma (çevrimdışı) ---------- */
function hazirla(geo, kod) {
  return geo.features.filter(f => f.geometry).map(f => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const b = [180, 90, -180, -90];
    for (const p of polys) for (const [x, y] of p[0]) {
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    return { k: kod(f.properties), ad: f.properties.ad, polys, b };
  });
}
function icinde(x, y, poly) {
  let ic = false;
  for (const halka of poly) for (let i = 0, j = halka.length - 1; i < halka.length; j = i++) {
    const [xi, yi] = halka[i], [xj, yj] = halka[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ic = !ic;
  }
  return ic;
}
function kenar(x, y, a) { // bölge kenarına yaklaşık uzaklık (m)
  const c = Math.cos(y * RAD), M = 111195; let en = Infinity;
  for (const p of a.polys) for (const h of p) for (let i = 1; i < h.length; i++) {
    const ax = (h[i - 1][0] - x) * c, ay = h[i - 1][1] - y, dx = (h[i][0] - h[i - 1][0]) * c, dy = h[i][1] - h[i - 1][1];
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    en = Math.min(en, Math.hypot(ax + t * dx, ay + t * dy) * M);
  }
  return en;
}
export function yerBulucu(ilGeo, ulkeGeo) {
  const iller = hazirla(ilGeo, p => p.p), ulkeler = hazirla(ulkeGeo, p => p.k), bellek = new Map();
  const ara = (liste, x, y) => liste.find(a => x >= a.b[0] && x <= a.b[2] && y >= a.b[1] && y <= a.b[3] && a.polys.some(p => icinde(x, y, p)));
  const yakin = (liste, x, y, sinir) => {
    let en = null, d = sinir;
    for (const a of liste) {
      if (x < a.b[0] - .3 || x > a.b[2] + .3 || y < a.b[1] - .3 || y > a.b[3] + .3) continue;
      const m = kenar(x, y, a); if (m < d) { d = m; en = a; }
    }
    return en;
  };
  // Dönüş: il için plaka numarası, yurt dışı için ülke kodu, bilinmiyorsa null
  const bul = (lat, lng) => {
    const a = lat.toFixed(3) + ',' + lng.toFixed(3);
    if (bellek.has(a)) return bellek.get(a);
    const r = ara(iller, lng, lat) || yakin(iller, lng, lat, 1500) || ara(ulkeler, lng, lat) || yakin(iller, lng, lat, 15000) || yakin(ulkeler, lng, lat, 15000);
    const k = r ? r.k : null;
    if (bellek.size > 60000) bellek.clear();
    bellek.set(a, k); return k;
  };
  bul.ad = k => typeof k === 'number' ? ILLER[k][0] : (ulkeler.find(u => u.k === k)?.ad || 'Bilinmeyen yer');
  return bul;
}

/* ---------- Canlı kayıt süzgeci ---------- */
export const BOSLUK_KATSAYI = 1.25;
export class Kayit {
  constructor(noktalar = []) { this.p = []; this.m = 0; this.tahminiM = 0; this.ret = 0; this.hiz = 0; for (const n of noktalar) this.koy(n); }
  koy([lat, lng, t, sifirla]) {
    const s = this.p.at(-1);
    if (s && !sifirla) {
      const d = mesafe(s[0], s[1], lat, lng), bosluk = t - s[2] > 60000 && d > 500;
      if (bosluk) { this.m += d * BOSLUK_KATSAYI; this.tahminiM += d * BOSLUK_KATSAYI; } else this.m += d;
    }
    this.p.push(sifirla ? [lat, lng, t, 1] : [lat, lng, t]);
  }
  // Kabul edilen noktayı döndürür, aksi halde null
  ekle({ lat, lng, acc = 10, speed = null, t }) {
    if (speed != null && speed >= 0) this.hiz = speed * 3.6;
    if (acc > 60) return null;
    const s = this.p.at(-1);
    if (!s) { this.koy([lat, lng, t]); return this.p.at(-1); }
    const d = mesafe(s[0], s[1], lat, lng), dt = (t - s[2]) / 1000;
    if (dt <= 0) return null;
    if (d / dt > 70) { // 250 km/s üstü sıçrama: hatalı konum
      if (++this.ret < 5) return null;
      this.ret = 0; this.koy([lat, lng, t, 1]); return this.p.at(-1);
    }
    this.ret = 0;
    if (d < Math.max(12, Math.min(acc, 30))) return null;
    if (speed != null && speed >= 0 && speed < 0.7 && d < 60) return null;
    if (speed == null) this.hiz = d / dt * 3.6;
    this.koy([lat, lng, t]); return this.p.at(-1);
  }
}

/* ---------- Çizgi sadeleştirme (Douglas-Peucker) ---------- */
export function sadelestir(p, tol = 15) {
  if (p.length < 3) return p.slice();
  const c = Math.cos(p[0][0] * RAD), M = 111195, tut = new Uint8Array(p.length); tut[0] = tut[p.length - 1] = 1;
  const yigin = [[0, p.length - 1]];
  while (yigin.length) {
    const [a, b] = yigin.pop(); let en = 0, ei = -1;
    const dx = (p[b][1] - p[a][1]) * c * M, dy = (p[b][0] - p[a][0]) * M, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const x = (p[i][1] - p[a][1]) * c * M, y = (p[i][0] - p[a][0]) * M;
      const t = L ? Math.max(0, Math.min(1, (x * dx + y * dy) / L)) : 0, d = Math.hypot(x - t * dx, y - t * dy);
      if (d > en) { en = d; ei = i; }
    }
    if (en > tol) { tut[ei] = 1; yigin.push([a, ei], [ei, b]); }
  }
  return p.filter((_, i) => tut[i]);
}

/* ---------- Yolculuk oluşturma ---------- */
const MOLA = 45 * 60000; // bu süreden uzun duruş "gidildi" sayılır
const yuvarla = p => p.map(n => [+n[0].toFixed(5), +n[1].toFixed(5), ...n.slice(2)]);
export function yolculukKur({ id, src, p, km, tahmini = 0, bul, tag = 'is', note = '', start, end }) {
  const gecilen = [], durulan = []; let onceki;
  const say = k => { if (k != null && !gecilen.includes(k)) gecilen.push(k); };
  for (let i = 0; i < p.length; i++) {
    const k = bul(p[i][0], p[i][1]); say(k);
    if (onceki) {
      const d = mesafe(onceki[0], onceki[1], p[i][0], p[i][1]);
      if (d > 3000) for (let s = 1, n = Math.ceil(d / 3000); s < n; s++) // seyrek noktaların arası
        say(bul(onceki[0] + (p[i][0] - onceki[0]) * s / n, onceki[1] + (p[i][1] - onceki[1]) * s / n));
      if (p[i][2] - onceki[2] >= MOLA && d < 1500 && k != null && !durulan.includes(k)) durulan.push(k);
    }
    onceki = p[i];
  }
  return { id, src, start: start ?? p[0][2], end: end ?? p.at(-1)[2], km: Math.round(km * 10) / 10, tahmini: Math.round(tahmini * 10) / 10,
    from: bul(p[0][0], p[0][1]), to: bul(p.at(-1)[0], p.at(-1)[1]), gecilen, durulan, tag, note, pts: yuvarla(sadelestir(p, src === 'live' ? 12 : 25)) };
}

export const kusUcusu = (a, b) => mesafe(ILLER[a][1], ILLER[a][2], ILLER[b][1], ILLER[b][2]) / 1000;
export const tahminKm = (a, b) => Math.round(kusUcusu(a, b) * 1.3);

/* ---------- Karayolu rotası (OSRM) ---------- */
export const rotaAdresi = n => 'https://router.project-osrm.org/route/v1/driving/' + n.map(k => `${+k.lng.toFixed(5)},${+k.lat.toFixed(5)}`).join(';') + `?overview=full&geometries=polyline&steps=true&alternatives=${n.length === 2 ? 3 : 'false'}`;
export function cizgiCoz(s) { // polyline5 -> [[lat, lng]]
  const p = []; let i = 0, a = 0, b = 0;
  const oku = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { a += oku(); b += oku(); p.push([a / 1e5, b / 1e5]); }
  return p;
}
const YON = { left: 'Sola dön', right: 'Sağa dön', 'slight left': 'Hafif sola', 'slight right': 'Hafif sağa', 'sharp left': 'Keskin sola', 'sharp right': 'Keskin sağa', straight: 'Düz devam et', uturn: 'U dönüşü yap' };
export function talimat(a) {
  const m = a.maneuver || {}, y = m.modifier || 'straight', sol = y.includes('left'), yan = y === 'straight' || y === 'uturn' ? '' : sol ? 'soldan' : 'sağdan';
  switch (m.type) {
    case 'depart': return 'Yola çık';
    case 'arrive': return y === 'left' ? 'Hedefin solda' : y === 'right' ? 'Hedefin sağda' : 'Hedefine vardın';
    case 'roundabout': case 'rotary': return m.exit ? `Dönel kavşaktan ${m.exit}. çıkışa gir` : 'Dönel kavşağa gir';
    case 'merge': return 'Yola katıl';
    case 'on ramp': return yan ? `Bağlantı yoluna ${yan} gir` : 'Bağlantı yoluna gir';
    case 'off ramp': return yan ? `Çıkıştan ${yan} ayrıl` : 'Çıkıştan ayrıl';
    case 'fork': return yan ? `Yol ayrımında ${sol ? 'solda' : 'sağda'} kal` : 'Yol ayrımında düz devam et';
    default: return YON[y] || 'Düz devam et';
  }
}
const ONEMSIZ = a => /^exit r/.test(a.maneuver?.type) || ['new name', 'notification'].includes(a.maneuver?.type) && !/left|right|uturn/.test((a.maneuver?.modifier || '').replace(/slight (left|right)/, '')) || (a.maneuver?.type === 'continue' && a.maneuver?.modifier === 'straight');
// Dönüş: [{km, sn, tam, pts, gecilen, yollar, adim}], en hızlısı önce
export function rotaOku(veri, bul) {
  if (veri?.code !== 'Ok' || !Array.isArray(veri.routes)) return [];
  return veri.routes.filter(y => y.distance > 0 && y.geometry).map(y => {
    const tam = typeof y.geometry === 'string' ? cizgiCoz(y.geometry) : y.geometry.coordinates.map(([x, e]) => [e, x]);
    const t = yolculukKur({ id: '', src: 'manual', p: tam.map(n => [n[0], n[1], 0]), km: y.distance / 1000, bul }), adim = [], yol = new Map(); let m = 0, sn = 0;
    (y.legs || []).forEach((l, li) => (l.steps || []).forEach(a => {
      const ad = a.ref ? a.ref.split(/[;,]/)[0].trim() : a.name || ''; if (ad) yol.set(ad, (yol.get(ad) || 0) + a.distance);
      const son = a.maneuver?.type === 'arrive', ara = son && li < y.legs.length - 1;
      if (a.maneuver?.type !== 'depart' && !ONEMSIZ(a)) adim.push({ m, sn, ne: ara ? 'Durağa vardın' : talimat(a), yol: [a.ref && a.ref.split(/[;,]/)[0].trim(), a.name].filter(Boolean).join(' · '), yon: son ? 'varis' : /round|rotary/.test(a.maneuver?.type) ? 'kavsak' : a.maneuver?.modifier || 'straight' });
      m += a.distance; sn += a.duration;
    }));
    return { km: y.distance >= 1e5 ? Math.round(y.distance / 1000) : Math.round(y.distance / 100) / 10, m: y.distance, sn: y.duration || 0, tam, pts: t.pts, from: t.from, to: t.to, gecilen: t.gecilen, yollar: [...yol].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]), adim };
  });
}
// Seçilen rotada nerede olunduğunu izler: kalan yol, kalan süre, sıradaki dönüş, rotadan çıkma
export class Izleyici {
  constructor(r) {
    this.r = r; this.i = 0; this.disi = 0; this.d = [0];
    for (let i = 1; i < r.tam.length; i++) this.d.push(this.d[i - 1] + mesafe(...r.tam[i - 1], ...r.tam[i]));
    this.o = r.m / (this.d.at(-1) || 1);
  }
  konum(lat, lng, acc = 10) {
    const t = this.r.tam, c = Math.cos(lat * RAD), M = 111195; let en = Infinity, yer = 0, ei = 0;
    const tara = (a, b) => { for (let i = Math.max(1, a); i < Math.min(t.length, b); i++) {
      const ax = (t[i - 1][1] - lng) * c * M, ay = (t[i - 1][0] - lat) * M, dx = (t[i][1] - t[i - 1][1]) * c * M, dy = (t[i][0] - t[i - 1][0]) * M;
      const k = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), u = Math.hypot(ax + k * dx, ay + k * dy);
      if (u < en - .5) { en = u; ei = i; yer = this.d[i - 1] + k * (this.d[i] - this.d[i - 1]); }
    } };
    tara(this.i - 20, this.i + 400); if (en > 150) tara(1, t.length); // önce yakın çevre, gerekirse tüm yol
    if (en > Math.max(60, acc * 1.5)) this.disi++; else { this.disi = 0; this.i = ei; this.yer = yer * this.o; }
    const m = this.yer ?? 0, a = this.r.adim, s = a.find(x => x.m > m + 5) || a.at(-1);
    let once = { m: 0, sn: 0 }; for (const x of a) if (x.m <= m) once = x;
    const sonra = s && s.m > once.m ? s : { m: this.r.m, sn: this.r.sn }, oran = Math.max(0, Math.min(1, (m - once.m) / (sonra.m - once.m || 1)));
    return { kalanM: Math.max(0, this.r.m - m), kalanSn: Math.max(0, this.r.sn - (once.sn + oran * (sonra.sn - once.sn))), adim: s, adimM: s ? Math.max(0, s.m - m) : 0, cikti: this.disi >= 3, vardi: this.r.m - m < 60 && !this.disi };
  }
}

/* ---------- Yer arama (Photon ve Nominatim) ---------- */
export const aramaAdresi = (q, k = null) => `https://photon.komoot.io/api?q=${encodeURIComponent(q)}&limit=8` + `&lat=${(k?.lat ?? 39).toFixed(1)}&lon=${(k?.lng ?? 35).toFixed(1)}&location_bias_scale=0.4`;
export const tersAdresi = (lat, lng) => `https://nominatim.openstreetmap.org/reverse?format=geocodejson&addressdetails=1&accept-language=tr&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`;
// Yedek arama (Nominatim): yalnızca kullanıcı "Ara"ya basınca, kuralları yazarken aramaya izin vermiyor
export const yedekAdresi = q => `https://nominatim.openstreetmap.org/search?format=geocodejson&addressdetails=1&limit=8&accept-language=tr&q=${encodeURIComponent(q)}`;
const nomDuz = f => { const g = f.properties?.geocoding; return g ? { ...f, properties: { name: g.name, street: g.street, housenumber: g.housenumber, locality: g.locality, district: g.district, city: g.city, county: g.county, state: g.state, country: g.country, countrycode: (g.country_code || '').toUpperCase() } } : f; };
export function yerOku(veri) {
  const gor = new Set();
  return (veri?.features || []).map(nomDuz).map(f => {
    const p = f.properties || {}, [lng, lat] = f.geometry?.coordinates || [], sokak = [p.street, p.housenumber].filter(Boolean).join(' '), ad = p.name || sokak || p.district || p.city || p.county || p.state;
    const adr = [...new Set([p.name ? sokak : '', p.locality, p.district, p.city, p.county, p.state, p.countrycode === 'TR' ? '' : p.country].filter(x => x && x !== ad))].join(', ');
    return { ad, adr, lat, lng };
  }).filter(y => { const k = y.ad + '|' + y.adr; if (!y.ad || !Number.isFinite(y.lat) || !Number.isFinite(y.lng) || gor.has(k)) return false; gor.add(k); return true; });
}
export const sade = s => String(s).toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i' }[c])).trim();
export const ilAra = q => { const s = sade(q); return s ? ILLER.map((x, k) => x && { ad: x[0], adr: 'İl merkezi', lat: x[1], lng: x[2], il: k }).filter(x => x && sade(x.ad).startsWith(s)).slice(0, 3) : []; };

/* ---------- Dosya aktarımı ---------- */
const ARAC = /passenger.?vehicle|^in.?vehicle$|^in.?car$|^driving$|taxi|motorcycl/i;
function nokta(v) {
  if (!v) return null;
  if (typeof v === 'object') {
    if (v.latitudeE7 != null) return [v.latitudeE7 / 1e7, v.longitudeE7 / 1e7];
    if (v.latE7 != null) return [v.latE7 / 1e7, v.lngE7 / 1e7];
    return nokta(v.latLng);
  }
  const m = String(v).match(/(-?\d+(?:\.\d+)?)\D*?,\s*(-?\d+(?:\.\d+)?)/);
  return m ? [+m[1], +m[2]] : null;
}
export function googleOku(veri) {
  const gez = [], yol = [], atlanan = {}; let parca;
  if (Array.isArray(veri)) parca = veri; else parca = veri.semanticSegments || veri.timelineObjects;
  if (!Array.isArray(parca)) return null;
  let tanidik = false;
  for (const s of parca) {
    if (!s || typeof s !== 'object') continue;
    const eski = s.activitySegment, a = eski || s.activity;
    if (s.visit || s.placeVisit || a || s.timelinePath) tanidik = true;
    const t0 = Date.parse(eski ? eski.duration?.startTimestamp : s.startTime), t1 = Date.parse(eski ? eski.duration?.endTimestamp : s.endTime);
    if (Array.isArray(s.timelinePath)) for (const n of s.timelinePath) {
      const q = nokta(n.point), t = n.time ? Date.parse(n.time) : t0 + (+n.durationMinutesOffsetFromStartTime || 0) * 60000;
      if (q && t) yol.push([q[0], q[1], t]);
    }
    if (!a || !(t1 > t0)) continue;
    const tur = String(eski ? a.activityType : a.topCandidate?.type || ''), b0 = nokta(eski ? a.startLocation : a.start), b1 = nokta(eski ? a.endLocation : a.end);
    if (!ARAC.test(tur)) { const k = tur || 'bilinmeyen'; atlanan[k] = (atlanan[k] || 0) + 1; continue; }
    if (!b0 || !b1) continue;
    let ara = [];
    if (eski) {
      const ham = a.simplifiedRawPath?.points, w = a.waypointPath?.waypoints;
      if (ham?.length) ara = ham.map(n => [...nokta(n), +n.timestampMs || Date.parse(n.timestamp)]);
      else if (w?.length) ara = w.map((n, i) => [...nokta(n), t0 + (t1 - t0) * (i + 1) / (w.length + 1)]);
    }
    gez.push({ t0, t1, b0, b1, ara, m: +(eski ? a.distance : a.distanceMeters) || 0 });
  }
  if (!tanidik) return null;
  yol.sort((a, b) => a[2] - b[2]);
  const ilk = t => { let l = 0, h = yol.length; while (l < h) { const o = (l + h) >> 1; yol[o][2] < t ? l = o + 1 : h = o; } return l; };
  for (const g of gez) {
    if (!g.ara.length) for (let i = ilk(g.t0); i < yol.length && yol[i][2] <= g.t1; i++) g.ara.push(yol[i]);
    g.p = [[...g.b0, g.t0], ...g.ara.filter(n => n[2] > g.t0 && n[2] < g.t1), [...g.b1, g.t1]];
  }
  return { gez, atlanan };
}
export function googleYolculuklari(oku, bul) {
  return oku.gez.map(g => {
    let m = 0; for (let i = 1; i < g.p.length; i++) m += mesafe(g.p[i - 1][0], g.p[i - 1][1], g.p[i][0], g.p[i][1]);
    const km = (g.m || m) / 1000;
    return yolculukKur({ id: 'g' + g.t0, src: 'google', p: g.p, km, tahmini: g.m ? 0 : km, bul });
  }).filter(t => t.km >= 0.3 && t.km / Math.max((t.end - t.start) / 3600000, .01) < 250);
}
export function gpxOku(metin, bul) {
  const cikti = [];
  for (const trk of metin.match(/<trk[\s>][\s\S]*?<\/trk>/g) || []) {
    const k = new Kayit(), p = [];
    for (const m of trk.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
      const lat = +m[1].match(/lat="([^"]+)"/)?.[1], lng = +m[1].match(/lon="([^"]+)"/)?.[1], t = Date.parse(m[2].match(/<time>([^<]+)</)?.[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && t) p.push([lat, lng, t]);
    }
    for (const n of p) k.ekle({ lat: n[0], lng: n[1], t: n[2], acc: 10 });
    if (k.p.length > 1) cikti.push(yolculukKur({ id: 'x' + k.p[0][2], src: 'gpx', p: k.p, km: k.m / 1000, tahmini: k.tahminiM / 1000, bul }));
  }
  return cikti;
}
// Var olan kayıtlarla zamanı çakışanları ayırır; aynı yol iki kez sayılmasın
export function yenileriSec(mevcut, gelen) {
  const idler = new Set(mevcut.map(t => t.id)), gun = t => gunAnahtari(t.start);
  const zamanli = mevcut.filter(t => t.src !== 'manual').sort((a, b) => a.start - b.start), elle = mevcut.filter(t => t.src === 'manual');
  const yeni = [], ayni = [], cakisan = [];
  for (const g of gelen) {
    if (idler.has(g.id)) { ayni.push(g); continue; }
    const sure = Math.max(1, g.end - g.start);
    const c = zamanli.some(t => t.src !== g.src && Math.min(t.end, g.end) - Math.max(t.start, g.start) > sure * .5)
      || elle.some(t => gun(t) === gun(g) && t.from === g.from && t.to === g.to && t.from !== t.to);
    if (c) cakisan.push(g); else { yeni.push(g); idler.add(g.id); }
  }
  return { yeni, ayni, cakisan };
}

/* ---------- Özetler ---------- */
export const gunAnahtari = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
// Her yer için: gidilen günler, geçilen yolculuklar, son tarih
export function yerler(trips, isaret = []) {
  const y = new Map(), al = k => { if (!y.has(k)) y.set(k, { k, gunler: new Set(), yolculuk: 0, son: 0, elle: false }); return y.get(k); };
  const s = [...trips].sort((a, b) => a.start - b.start);
  const git = (k, t) => { if (k == null) return; const o = al(k); o.gunler.add(gunAnahtari(t)); };
  const zamanli = s.filter(t => t.src !== 'manual');
  zamanli.forEach((t, i) => {
    const sonra = zamanli[i + 1], once = zamanli[i - 1];
    if (!sonra || sonra.start - t.end >= MOLA) git(t.to, t.end);
    if (!once || t.start - once.end >= MOLA) git(t.from, t.start);
    (t.durulan || []).forEach(k => git(k, t.start));
  });
  for (const t of s) {
    if (t.src === 'manual') { git(t.from, t.start); git(t.to, t.end); }
    for (const k of new Set([t.from, ...t.gecilen, t.to])) if (k != null) { const o = al(k); o.yolculuk++; o.son = Math.max(o.son, t.end); }
  }
  for (const k of isaret) al(k).elle = true;
  for (const o of y.values()) o.gidildi = o.gunler.size > 0 || o.elle;
  return y;
}
export function ozet(trips) {
  const o = { km: 0, tahmini: 0, adet: trips.length, gun: 0, sure: 0, is: 0, ozel: 0, enUzun: null, rotalar: [], yillar: {}, aylar: {} };
  const gunler = new Set(), rota = new Map();
  for (const t of trips) {
    o.km += t.km; o.tahmini += t.tahmini || 0; o[t.tag === 'ozel' ? 'ozel' : 'is'] += t.km;
    if (t.src !== 'manual') o.sure += t.end - t.start;
    gunler.add(gunAnahtari(t.start));
    if (!o.enUzun || t.km > o.enUzun.km) o.enUzun = t;
    const d = new Date(t.start), y = d.getFullYear(); o.yillar[y] = (o.yillar[y] || 0) + t.km;
    (o.aylar[y] ??= Array(12).fill(0))[d.getMonth()] += t.km;
    if (t.from != null && t.to != null && t.from !== t.to) {
      const a = [t.from, t.to].sort((x, z) => String(x).localeCompare(String(z))), k = a.join('|'), r = rota.get(k) || { a, adet: 0, km: 0 };
      r.adet++; r.km += t.km; rota.set(k, r);
    }
  }
  o.gun = gunler.size; o.rotalar = [...rota.values()].sort((a, b) => b.adet - a.adet || b.km - a.km); return o;
}
export function csv(trips, ad, arac = () => ['', '']) {
  const g = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const sa = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const sat = [['Tarih', 'Başlangıç', 'Bitiş', 'Nereden', 'Nereye', 'Km', 'Tahmini km', 'Tür', 'Plaka', 'Araç', 'Not', 'Kaynak']];
  for (const t of [...trips].sort((a, b) => a.start - b.start)) sat.push([new Date(t.start).toLocaleDateString('tr-TR'), t.src === 'manual' ? '' : sa(t.start), t.src === 'manual' ? '' : sa(t.end),
    [t.yerA, ad(t.from)].filter(Boolean).join(', '), [t.yerB, ad(t.to)].filter(Boolean).join(', '), String(t.km).replace('.', ','), String(t.tahmini || 0).replace('.', ','), t.tag === 'ozel' ? 'Özel' : 'İş', ...arac(t), t.note, { live: 'Canlı kayıt', google: 'Google', manual: 'Elle', gpx: 'GPX' }[t.src]]);
  return '\ufeff' + sat.map(r => r.map(g).join(';')).join('\r\n');
}
