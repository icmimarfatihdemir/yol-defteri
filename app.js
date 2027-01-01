import * as C from './core.js';

const $ = id => document.getElementById(id);
const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sayi = (n, d = 0) => n.toLocaleString('tr-TR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const km = n => sayi(n, n < 100 ? 1 : 0);
const tarih = (t, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(t).toLocaleDateString('tr-TR', o);
const saat = t => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const sure = ms => { const d = Math.max(0, Math.round(ms / 60000)), s = Math.floor(d / 60); return s ? `${s} sa ${d % 60} dk` : `${d} dk`; };
const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const css = ad => { // light-dark() değerini gerçek renge çevirir
  const e = document.createElement('i'); e.style.color = `var(${ad})`; document.body.append(e); const r = getComputedStyle(e).color; e.remove(); return r;
};

/* ---------- Saklama: her şey yalnızca bu telefonda, IndexedDB'de ---------- */
const DB = {
  d: null,
  ac() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('yol-defteri', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('trips', { keyPath: 'id' }); r.result.createObjectStore('canli', { autoIncrement: true }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => { this.d = r.result; ok(); }; r.onerror = () => no(r.error);
    });
  },
  is(depo, mod, f) {
    if (!this.d) return Promise.reject(new Error('Kayıt alanı açılamadı'));
    return new Promise((ok, no) => { const t = this.d.transaction(depo, mod); let r; r = f(t); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
  },
  hepsi(depo) { return this.is(depo, 'readonly', t => t.objectStore(depo).getAll()); },
  koy(liste) { return this.is('trips', 'readwrite', t => { for (const x of liste) t.objectStore('trips').put(x); }); },
  sil(id) { return this.is('trips', 'readwrite', t => { t.objectStore('trips').delete(id); }); },
  nokta(p) { return this.is('canli', 'readwrite', t => { t.objectStore('canli').add(p); }); },
  kv(k, v) { return v === undefined ? this.is('kv', 'readonly', t => t.objectStore('kv').get(k)) : this.is('kv', 'readwrite', t => { t.objectStore('kv').put(v, k); }); },
  canliBitir(trip) { return this.is(['trips', 'canli', 'kv'], 'readwrite', t => { if (trip) t.objectStore('trips').put(trip); t.objectStore('canli').clear(); t.objectStore('kv').put(null, 'kayit'); }); },
  temizle() { return this.is(['trips', 'canli', 'kv'], 'readwrite', t => { for (const d of ['trips', 'canli', 'kv']) t.objectStore(d).clear(); }); }
};
const kaydetHata = e => { console.error(e); bildir('Kaydedilemedi. Telefonda boş yer kaldığından emin ol.'); };

const AYAR0 = { oncekiKm: 0, otomatik: false, isaret: [], yedek: 0, araclar: [], arac: null };
const S = { trips: [], ayar: { ...AYAR0 }, sayfa: 'harita', tag: '', ara: '', scip: 'gidilen', yil: 'tum', arac: '', sinir: 100, odak: null, kayit: null, izleme: null, son: null, takip: false, yerler: new Map() };
let bul, map, ilKatman, izKatman, canliCizgi, ben, renk;
const ad = k => k == null ? 'Bilinmeyen yer' : bul.ad(k);
const aracBul = id => S.ayar.araclar.find(a => a.id === id);
const aracAd = a => a ? [a.marka, a.model].filter(Boolean).join(' ') : '';
const aracEk = a => [a.yil, a.renk].filter(Boolean).join(', ');
const FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const fotoImg = a => FOTO.test(a?.foto || '') ? `<img class="foto" src="${a.foto}" alt="${h([a.yil, aracAd(a), a.renk].filter(Boolean).join(' '))}">` : '';
async function fotoKucult(f) { // telefondaki fotoğrafı küçültüp saklanabilir hale getirir
  const u = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = u; await i.decode(); const o = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * o); c.height = Math.round(i.naturalHeight * o); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(u); }
}
async function rotaGetir(iller) {
  const a = new AbortController(), z = setTimeout(() => a.abort(), 15000);
  try { const y = await fetch(C.rotaAdresi(iller), { signal: a.signal, credentials: 'omit' }); if (!y.ok) throw new Error(y.status); return C.rotaOku(await y.json(), bul); } finally { clearTimeout(z); }
}
// Seçilen şehirler için gerçek yolları listeler; seçilince haber verir
function rotaKutu(kutu, secildi) {
  let sira = 0;
  return async (a, b, ara) => {
    const no = ++sira; secildi(null); if (!a || !b || a === b) { kutu.innerHTML = ''; return; }
    kutu.innerHTML = '<p class="ipucu">Yollar aranıyor…</p>'; let l = [];
    try { l = await rotaGetir(ara && ara !== a && ara !== b ? [a, ara, b] : [a, b]); } catch (e) { console.warn('rota', e); }
    if (no !== sira || !kutu.isConnected) return;
    if (!l.length) { kutu.innerHTML = '<p class="ipucu">Yol bulunamadı, internet kapalı olabilir. Düz çizgiyle kaydedilir; sonra yolculuğa dokunup “Rotayı seç” ile düzeltebilirsin.</p>'; return; }
    kutu.innerHTML = `<fieldset class="rotalar"><legend>Hangi yoldan?</legend>${l.map((y, i) => { const g = y.gecilen.filter(k => k !== a && k !== b).map(ad); return `<label><input type="radio" name="rota" value="${i}"${i ? '' : ' checked'}><span>${g.length ? h(g.join(', ')) + ' üzerinden' : 'Doğrudan'}</span><b>${sayi(y.km)} km</b></label>`; }).join('')}</fieldset>`;
    kutu.onchange = e => { if (e.target.name === 'rota') secildi(l[+e.target.value]); }; secildi(l[0]);
  };
}
const secili = () => aracBul(S.ayar.arac)?.id ?? null;
const BIRIM = { Elektrik: 'kWh' };
const yakitHesap = (a, k) => { const m = k * (a.tuketim || 0) / 100; return { m, tl: m * (a.yakit || 0), b: BIRIM[a.yakitTur] || 'litre' }; };
const ayarYaz = () => DB.kv('ayar', S.ayar).catch(kaydetHata);

/* ---------- Bildirim ---------- */
let bZaman;
function bildir(m, eylem, f) {
  const b = $('bildirim'); b.innerHTML = `<span>${h(m)}</span>` + (eylem ? `<button>${h(eylem)}</button>` : ''); b.hidden = false;
  const ust = $('dlg').open ? $('dlg') : document.body; ust.append(b);
  if (eylem) b.querySelector('button').onclick = () => { b.hidden = true; f(); };
  clearTimeout(bZaman); bZaman = setTimeout(() => b.hidden = true, eylem ? 8000 : 4500);
}

/* ---------- Harita ---------- */
const TR = [[35.9, 25.9], [42.1, 44.8]];
const dolgu = () => ({ paddingTopLeft: [S.odak ? 24 : 4, S.odak ? 125 : 110], paddingBottomRight: [S.odak ? 70 : 4, $('alt').offsetHeight + (S.odak ? 60 : 40)] });
function haritaKur(geo) {
  renk = Object.fromEntries(['mavi', 'kara', 'gecilen', 'sinir', 'yol', 'deniz'].map(k => [k, css('--' + k)]));
  map = L.map('map', { zoomControl: false, minZoom: 4, maxZoom: 18, zoomSnap: .25, attributionControl: true });
  map.attributionControl.setPrefix(false).setPosition('bottomleft');
  for (const [p, z] of [['dunya', 150], ['iller', 260], ['yollar', 270], ['izler', 400]]) map.createPane(p).style.zIndex = z;
  const karo = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { minZoom: 9, maxZoom: 18, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları' }).addTo(map);
  const karoHal = v => { if (S.karo !== v) { S.karo = v; haritaBoya(); } }; // internet yoksa çizim haritası kalır
  karo.on('tileload', () => karoHal(true)).on('tileerror', () => karoHal(false));
  L.geoJSON(geo.ulkeler, { pane: 'dunya', interactive: false, renderer: L.svg({ pane: 'dunya' }), style: { color: renk.sinir, weight: .6, fillColor: renk.kara, fillOpacity: 1 } }).addTo(map);
  ilKatman = L.geoJSON(geo.iller, {
    pane: 'iller', renderer: L.svg({ pane: 'iller' }), onEachFeature: (f, l) => {
      const p = f.properties.p, i = C.ILLER[p]; l.on('click', () => { if (!S.kayit) sehirAc(p); });
      l.etiket = L.tooltip({ permanent: true, direction: 'center', className: 'iladi', interactive: false }).setLatLng([i[1], i[2]]).setContent(h(i[0]));
    }
  }).addTo(map);
  L.geoJSON(geo.yollar, { pane: 'yollar', interactive: false, renderer: L.svg({ pane: 'yollar' }), style: f => ({ color: renk.yol, weight: f.properties.o ? 1.6 : .8, opacity: .9 }) }).addTo(map);
  izKatman = L.layerGroup().addTo(map); izKatman.cizici = L.canvas({ pane: 'izler', padding: .3 });
  map.fitBounds(TR, dolgu()); map.on('zoomend', haritaBoya); map.on('dragstart', () => takipAyarla(false));
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => location.reload());
}
function haritaBoya() {
  const yakin = map.getZoom() >= 9 && S.karo;
  map.getPane('yollar').style.display = yakin ? 'none' : '';
  ilKatman.eachLayer(l => {
    const p = l.feature.properties.p, o = S.yerler.get(p), git = o?.gidildi, gec = o && !git;
    l.setStyle({ color: git && !yakin ? '#fff' : renk.sinir, weight: yakin ? 1.5 : .8, fillColor: git ? renk.mavi : gec ? renk.gecilen : renk.kara, fillOpacity: yakin ? (o ? .1 : 0) : 1 });
    const goster = !yakin && (o ? map.getZoom() >= 6 : map.getZoom() >= 7.25);
    if (goster) { l.etiket.options.className = 'iladi' + (git ? ' gidilen' : ''); if (map.hasLayer(l.etiket) && l.git === git) return; map.removeLayer(l.etiket); l.git = git; map.addLayer(l.etiket); } else map.removeLayer(l.etiket);
  });
}
function cizgi(p, kalin, kesik) {
  const q = p.map(n => [n[0], n[1]]);
  return [L.polyline(q, { renderer: izKatman.cizici, color: '#fff', weight: kalin + 2.5, opacity: .9, interactive: false }), L.polyline(q, { renderer: izKatman.cizici, color: '#d0121f', weight: kalin, dashArray: kesik ? '7 7' : null, interactive: false })];
}
function izleriCiz() {
  izKatman.clearLayers(); canliCizgi = null;
  const liste = S.odak ? [S.odak] : S.trips;
  for (const t of liste) if (t.pts?.length > 1) cizgi(t.pts, S.odak ? 4 : 2, t.pts.length === 2).forEach(l => izKatman.addLayer(l));
  if (S.kayit) { const c = cizgi(S.kayit.k.p, 5); c.forEach(l => izKatman.addLayer(l)); canliCizgi = c; }
}
function takipAyarla(v) { S.takip = v; $('konum').setAttribute('aria-pressed', v); }

/* ---------- Konum ve kayıt ---------- */
let kilit = null;
async function ekranAcik() {
  if (!S.kayit || document.hidden || !navigator.wakeLock) return;
  try { if (!kilit || kilit.released) kilit = await navigator.wakeLock.request('screen'); } catch { kilit = null; }
}
function izle(baslat = true) {
  if (S.izleme != null) { navigator.geolocation.clearWatch(S.izleme); S.izleme = null; }
  if (!baslat) return true;
  if (!navigator.geolocation) { bildir('Bu tarayıcı konum vermiyor.'); return false; }
  S.izleme = navigator.geolocation.watchPosition(konumGeldi, konumHata, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  return true;
}
function konumHata(e) {
  S.gpsHata = e.code === 1 ? 'izin' : 'sinyal';
  if (e.code === 1) {
    izle(false); localStorage.removeItem('yd-konum');
    bildir(S.kayit ? 'Konum izni kapalı. Kayıt durakladı.' : 'Konum izni verilmedi.', 'Nasıl açılır?', () => yardimAc('izin'));
    if (S.kayit && !S.kayit.k.p.length) { S.kayit = null; DB.canliBitir(null).catch(kaydetHata); }
  }
  altCiz();
}
function konumGeldi(g) {
  const ilk = !S.son, c = g.coords, n = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, speed: c.speed, t: g.timestamp > 1e12 ? Math.min(g.timestamp, Date.now()) : Date.now() };
  S.son = n; S.gpsHata = null; localStorage.setItem('yd-konum', '1');
  if (!ben) ben = L.marker([n.lat, n.lng], { icon: L.divIcon({ className: 'ben', iconSize: [22, 22] }), interactive: false, keyboard: false }).addTo(map); else ben.setLatLng([n.lat, n.lng]);
  if (S.takip) map.setView([n.lat, n.lng], ilk ? 14 : Math.max(map.getZoom(), 10), { animate: !ilk });
  if (!S.kayit && S.ayar.otomatik && n.speed > 4.5 && n.acc < 40) { kayitBaslat(true); }
  if (S.kayit) {
    const p = S.kayit.k.ekle(n);
    if (p) { DB.nokta(p).catch(kaydetHata); canliCizgi ? canliCizgi.forEach(l => l.addLatLng([p[0], p[1]])) : izleriCiz(); }
    const s = S.kayit.k.p.at(-1);
    if (S.ayar.otomatik && S.kayit.oto && s && n.t - s[2] > 20 * 60000) return kayitBitir();
  }
  altCiz();
}
function kayitBaslat(oto = false) {
  if (S.kayit) return;
  if (S.izleme == null && !izle()) return;
  S.kayit = { k: new C.Kayit(), t: Date.now(), oto, arac: secili() }; S.odak = null; takipAyarla(true);
  DB.kv('kayit', { t: S.kayit.t, oto, arac: S.kayit.arac }).then(() => navigator.storage?.persist?.()).catch(kaydetHata);
  if (S.son && Date.now() - S.son.t < 10000) { const p = S.kayit.k.ekle(S.son); if (p) DB.nokta(p).catch(kaydetHata); map.setView([S.son.lat, S.son.lng], 15); }
  izleriCiz(); ekranAcik(); levhaCiz(); altCiz();
  if (!navigator.wakeLock) bildir('Ekran kapanırsa kayıt durur. Otomatik Kilit’i kapat.', 'Nasıl?', () => yardimAc('ekran'));
}
async function kayitBitir() {
  const k = S.kayit.k; let t = null;
  if (k.p.length > 1 && k.m >= 200) t = C.yolculukKur({ id: 'l' + S.kayit.t, src: 'live', p: k.p, km: k.m / 1000, tahmini: k.tahminiM / 1000, bul });
  if (t) t.arac = S.kayit.arac;
  try { await DB.canliBitir(t); } catch (e) { return kaydetHata(e); }
  S.kayit = null; kilit?.release?.().catch(() => {}); kilit = null; takipAyarla(false); if (!S.ayar.otomatik) izle(false);
  if (!t) { bildir('200 metreden kısa olduğu için kaydedilmedi.'); yenile(); return; }
  S.trips.push(t); yenile(); yolAc(t.id);
}
setInterval(() => { if (S.kayit) altCiz(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { ekranAcik(); if (S.izleme != null) izle(); } });

function levhaCiz() {
  const top = S.trips.reduce((a, t) => a + t.km, 0) + (+S.ayar.oncekiKm || 0), n = [...S.yerler.values()].filter(y => typeof y.k === 'number' && y.gidildi).length;
  const o = S.odak;
  $('levha').innerHTML = o ? `<div><small>${h(ad(o.from))} – ${h(ad(o.to))}</small><b>${km(o.km)}<i>km</i></b></div><div class="sag"><button class="kapat" id="odakkapat" aria-label="Tüm yolculukları göster" style="color:#0b4da2;background:#fff">✕</button></div>`
    : `<div><b>${km(top)}<i>km</i></b><small>toplam yol</small></div><div class="sag"><b>${n}<i>/ 81</i></b><small>gidilen il</small></div>`;
  if (o) $('odakkapat').onclick = () => { S.odak = null; izleriCiz(); levhaCiz(); altCiz(); map.fitBounds(TR, dolgu()); };
}
let altHal = '';
function altCiz() {
  const k = S.kayit, hal = k ? 'kayit' : S.odak ? 'odak' : S.trips.length ? 'hazir' : 'bos', a = $('alt');
  if (hal !== altHal) {
    altHal = hal;
    a.innerHTML = hal === 'kayit' ? `<div class="panel"><div class="durum" id="kdurum"></div><div class="kayitta"><div><b id="kkm">0</b><span>km</span></div><div><b id="khiz">0</b><span>km/sa</span></div><div><b id="ksure">0:00</b><span>süre</span></div></div><button class="ana" id="bitir">Yolculuğu bitir</button></div>`
      : hal === 'odak' ? '' : hal === 'hazir' ? `<div id="aracsec"></div><button class="ana" id="baslat">Yolculuğu başlat</button>`
      : `<div class="panel"><p>Yola çıkarken başlat; km ve geçtiğin iller kendiliğinden yazılır. Geçmişini Google Haritalar’dan alabilirsin.</p><div id="aracsec"></div><button class="ana" id="baslat">Yolculuğu başlat</button><button class="ikinci" id="gecmis">Geçmiş yolculukları aktar</button></div>`;
    if ($('baslat')) $('baslat').onclick = () => kayitBaslat();
    if ($('gecmis')) $('gecmis').onclick = () => yardimAc('google');
    if ($('bitir')) $('bitir').onclick = kayitBitir;
  }
  if ($('aracsec')) {
    const a = aracBul(S.ayar.arac); $('aracsec').innerHTML = a ? `<button class="aracdugme" data-ac="aracsec">${fotoImg(a)}<b>${h(a.plaka)}</b><span>${h(aracAd(a))}</span>${S.ayar.araclar.length > 1 ? '<em>Değiştir</em>' : ''}</button>` : `<button class="aracdugme" data-ac="${S.ayar.araclar.length ? 'aracsec' : 'arac'}"><span>${S.ayar.araclar.length ? 'Araç seç' : 'Aracını ekle'}</span></button>`;
  }
  if (!k) return;
  const s = S.son, taze = s && Date.now() - s.t < 20000, d = $('kdurum'), iyi = taze && s.acc <= 60;
  d.className = 'durum' + (iyi ? '' : ' bekle');
  const ka = aracBul(k.arac), ek = k.k.tahminiM > 500 ? `<em>${km(k.k.tahminiM / 1000)} km’si tahmini</em>` : ka ? `<em>${h(ka.plaka)}</em>` : '';
  d.innerHTML = (S.gpsHata === 'izin' ? 'Konum izni kapalı' : !taze ? 'Konum bekleniyor' : !iyi ? 'Konum henüz net değil' : h(ad(bul(s.lat, s.lng)))) + ek;
  $('kkm').textContent = km(k.k.m / 1000); $('khiz').textContent = taze ? Math.round(k.k.hiz) : '–';
  const dk = Math.floor((Date.now() - k.t) / 60000); $('ksure').textContent = Math.floor(dk / 60) + ':' + String(dk % 60).padStart(2, '0');
}

/* ---------- Yolculuk listesi ---------- */
const sadece = t => { const q = S.ara.trim().toLocaleLowerCase('tr'); return (!S.tag || t.tag === S.tag) && (!q || [ad(t.from), ad(t.to), ...t.gecilen.map(ad), t.note, aracBul(t.arac)?.plaka, aracAd(aracBul(t.arac))].join(' ').toLocaleLowerCase('tr').includes(q)); };
function yolSatir(t) {
  const d = new Date(t.start), ara = t.gecilen.filter(k => k !== t.from && k !== t.to);
  const ust = t.from === t.to ? `${h(ad(t.from))} ${ara.length ? 'çıkışlı tur' : 'içi'}` : `${h(ad(t.from))} → ${h(ad(t.to))}`;
  const alt = [t.note, t.src === 'manual' ? 'elle girildi' : `${saat(t.start)}, ${sure(t.end - t.start)}`, t.tag === 'ozel' ? 'özel' : '', S.ayar.araclar.length > 1 ? aracBul(t.arac)?.plaka.replace(/ /g, '\u00a0') : ''].filter(Boolean).map(h).join(' · ');
  return `<button class="yol" data-yol="${h(t.id)}"><span class="g">${d.getDate()}<small>${d.toLocaleDateString('tr-TR', { weekday: 'short' })}</small></span><span><span class="r">${ust}</span><br><span class="d">${alt}</span></span><span class="k">${t.tahmini > t.km * .2 ? '~' : ''}${km(t.km)} km</span></button>`;
}
function yolListe() {
  const l = S.trips.filter(sadece), g = l.slice(0, S.sinir); let html = '', ay = '';
  const top = {}; for (const t of l) { const a = C.gunAnahtari(t.start).slice(0, 7); top[a] = (top[a] || 0) + t.km; }
  for (const t of g) { const a = C.gunAnahtari(t.start).slice(0, 7); if (a !== ay) { ay = a; html += `<h2 class="ay">${tarih(t.start, { month: 'long', year: 'numeric' })}<span>${km(top[a])} km</span></h2>`; } html += yolSatir(t); }
  if (l.length > S.sinir) html += `<p style="margin-top:16px"><button class="ikinci" id="devam" style="width:100%">Daha eski yolculukları göster (${sayi(l.length - S.sinir)})</button></p>`;
  if (!l.length) html = S.trips.length ? `<div class="bos"><h2>Eşleşen yolculuk yok</h2><p>Aramayı veya süzgeci değiştir.</p></div>` : `<div class="bos"><h2>Henüz yolculuk yok</h2><p>Haritadan kayıt başlat, geçmişini aktar ya da bir yolculuğu elle gir.</p><div><button class="duz" data-ac="google">Geçmişi aktar</button><button class="duz" data-ac="ekle">Yolculuk ekle</button></div></div>`;
  $('ylist').innerHTML = html; if ($('devam')) $('devam').onclick = () => { S.sinir += 200; yolListe(); };
}

/* ---------- Şehirler ---------- */
const yerAlt = o => !o ? 'Henüz gidilmedi' : o.gidildi ? [o.gunler.size ? `${o.gunler.size} farklı gün` : 'Elle işaretlendi', o.son ? 'son ' + tarih(o.son, { day: 'numeric', month: 'short', year: 'numeric' }) : ''].filter(Boolean).join(', ') : `${o.yolculuk} kez içinden geçildi`;
function sehirListe() {
  const il = C.ILLER.slice(1).map((x, i) => ({ k: i + 1, ad: x[0], o: S.yerler.get(i + 1) })), git = il.filter(x => x.o?.gidildi), gec = il.filter(x => x.o && !x.o.gidildi), yok = il.filter(x => !x.o);
  $('sbaslik').textContent = `${git.length} ile gittin`;
  $('scip').innerHTML = [['gidilen', 'Gidilen', git], ['gecilen', 'Geçilen', gec], ['yok', 'Kalan', yok]].map(([k, a, l]) => `<button data-c="${k}" aria-pressed="${S.scip === k}">${a} ${l.length}</button>`).join('');
  const sec = { gidilen: git, gecilen: gec, yok }[S.scip].sort((a, b) => S.scip === 'yok' ? a.k - b.k : (b.o.gunler.size - a.o.gunler.size) || (b.o.yolculuk - a.o.yolculuk) || a.k - b.k);
  const cls = { gidilen: '', gecilen: ' gec', yok: ' yok' }[S.scip];
  let html = sec.map(x => `<button class="plaka${cls}" data-sehir="${x.k}"><i>TR</i><span class="n">${String(x.k).padStart(2, '0')}</span><span class="a">${h(x.ad)}<small>${yerAlt(x.o)}</small></span></button>`).join('');
  if (!sec.length) html = `<div class="bos"><h2>${S.scip === 'yok' ? '81 ilin tamamı bitti' : 'Burası henüz boş'}</h2><p>${S.scip === 'yok' ? 'Hepsine gittin ya da içinden geçtin.' : 'Kayıt yaptıkça dolacak. Daha önce gittiğin illeri “Kalan” listesinden açıp işaretleyebilirsin.'}</p></div>`;
  const dis = [...S.yerler.values()].filter(o => typeof o.k === 'string');
  if (dis.length && S.scip !== 'yok') html += `<h2>Yurt dışı</h2>` + dis.filter(o => (S.scip === 'gidilen') === o.gidildi).map(o => `<button class="plaka${cls}" data-sehir="${h(o.k)}"><span class="a" style="padding-left:14px">${h(ad(o.k))}<small>${yerAlt(o)}</small></span></button>`).join('');
  $('slist').innerHTML = html;
}
function sehirAc(k) {
  const o = S.yerler.get(k), l = S.trips.filter(t => t.from === k || t.to === k || t.gecilen.includes(k)), isaretli = S.ayar.isaret.includes(k);
  pencere(typeof k === 'number' ? `${ad(k)} (${String(k).padStart(2, '0')})` : ad(k), `<p>${yerAlt(o)}.${l.length ? ` Bu ile dokunan ${l.length} yolculuk, toplam ${km(l.reduce((a, t) => a + t.km, 0))} km.` : ''}</p>
  ${!o?.gunler.size && typeof k === 'number' ? `<button class="ikinci" id="isaretle" style="width:100%">${isaretli ? 'Gidildi işaretini kaldır' : 'Buraya daha önce gittim'}</button>` : ''}${l.slice(0, 30).map(yolSatir).join('')}`);
  if ($('isaretle')) $('isaretle').onclick = () => { S.ayar.isaret = isaretli ? S.ayar.isaret.filter(x => x !== k) : [...S.ayar.isaret, k]; ayarYaz(); kapat(); yenile(); };
}

/* ---------- Özet ---------- */
function ozetCiz() {
  const tum = C.ozet(S.trips), yillar = Object.keys(tum.yillar).map(Number).sort((a, b) => b - a);
  if (S.yil !== 'tum' && !yillar.includes(S.yil)) S.yil = 'tum';
  $('yilcip').innerHTML = [['tum', 'Tümü'], ...yillar.map(y => [y, y])].map(([k, a]) => `<button data-y="${k}" aria-pressed="${S.yil == k}">${a}</button>`).join('');
  if (!S.trips.length) { $('olist').innerHTML = `<div class="bos"><h2>Özet için yolculuk gerekli</h2><p>İlk kaydından sonra km, aylar, güzergâhlar ve yakıt burada görünür.</p><div><button class="duz" data-ac="google">Geçmişi aktar</button></div></div>`; return; }
  const a = S.ayar; if (S.arac && !aracBul(S.arac)) S.arac = '';
  const donem = S.yil === 'tum' ? S.trips : S.trips.filter(t => new Date(t.start).getFullYear() === S.yil), l = S.arac ? donem.filter(t => t.arac === S.arac) : donem, o = C.ozet(l);
  const aracCip = a.araclar.length > 1 ? `<div class="cipler" id="araccip">${[['', 'Tüm araçlar'], ...a.araclar.map(x => [x.id, x.plaka])].map(([k, x]) => `<button data-a="${h(k)}" aria-pressed="${S.arac === k}">${h(x)}</button>`).join('')}</div>` : '';
  const cipBagla = () => { if ($('araccip')) $('araccip').onclick = e => { const b = e.target.closest('button'); if (b) { S.arac = b.dataset.a; ozetCiz(); } }; };
  if (!l.length) { $('olist').innerHTML = aracCip + `<div class="bos"><h2>Bu seçimde yolculuk yok</h2><p>Başka bir yıl veya araç seç.</p></div>` + aracBolum(donem); cipBagla(); return; }
  const once = S.yil === 'tum' && !S.arac ? +a.oncekiKm || 0 : 0, top = o.km + once, y = C.yerler(l, S.yil === 'tum' && !S.arac ? a.isaret : []);
  const ilSay = [...y.values()].filter(x => typeof x.k === 'number' && x.gidildi).length, dis = [...y.values()].filter(x => typeof x.k === 'string' && x.gidildi).length;
  const notlar = [`Dünyanın çevresinin ${sayi(top / 40075, top < 40075 ? 2 : 1)} katı.`, once ? `${sayi(once)} km’si uygulama öncesi.` : '', o.tahmini >= 1 ? `${km(o.tahmini)} km’si tahmini.` : ''].filter(Boolean).join(' ');
  const yilBazli = S.yil === 'tum' && yillar.length > 1, yy = S.yil === 'tum' ? yillar[0] : S.yil;
  const gr = yilBazli ? [...yillar].reverse().slice(-12).map(v => [String(v), o.yillar[v] || 0, String(v)]) : (o.aylar[yy] || Array(12).fill(0)).map((v, i) => [AYLAR[i], v, `${AYLAR[i]} ${yy}`]);
  const en = Math.max(...gr.map(g => g[1]));
  let html = aracCip + `<div class="dev"><b>${sayi(top)}<i>km</i></b><p>${notlar}</p></div><dl class="olcu">
  ${[['Gidilen il', `${ilSay} / 81`], dis ? ['Gidilen ülke', dis] : 0, ['Yolculuk', sayi(o.adet)], ['Yolda geçen gün', sayi(o.gun)], o.sure ? ['Direksiyon başında', `${sayi(o.sure / 3600000)} saat`] : 0, ['Yolculuk başına', `${km(o.km / o.adet)} km`], ['İş için', `${km(o.is)} km`], ['Özel', `${km(o.ozel)} km`]].filter(Boolean).map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>
  <h2>${yilBazli ? 'Yıllara göre km' : `${yy} içinde aylara göre km`}</h2>
  <div class="sutun">${gr.map(([, v, uz]) => `<button data-g="${h(uz)}: ${km(v)} km" aria-label="${h(uz)}: ${km(v)} km">${v === en && v ? `<span>${sayi(v)}</span>` : ''}<i style="height:${en ? v / en * 84 : 0}%"></i></button>`).join('')}</div>
  <div class="sutunalt">${gr.map(g => `<span>${g[0]}</span>`).join('')}</div><p class="grafiknot" id="gnot">Ayrıntı için bir sütuna dokun.</p>`;
  const sik = [...y.values()].filter(x => x.gunler.size).sort((p, q) => q.gunler.size - p.gunler.size).slice(0, 6), cub = (t, d, w) => `<div class="cubuk"><strong>${t}</strong><span>${d}</span><i style="--w:${w}%"></i></div>`;
  if (sik.length) html += `<h2>En çok bulunduğun yerler</h2>` + sik.map(x => cub(h(ad(x.k)), `${x.gunler.size} gün`, x.gunler.size / sik[0].gunler.size * 100)).join('');
  if (o.rotalar.length) html += `<h2>En sık güzergâhların</h2>` + o.rotalar.slice(0, 5).map(r => cub(r.a.map(k => h(ad(k))).join(' – '), `${r.adet} kez, ${km(r.km)} km`, r.adet / o.rotalar[0].adet * 100)).join('');
  html += `<h2>En uzun yolculuk</h2>` + yolSatir(o.enUzun).replace('class="d">', `class="d">${tarih(o.enUzun.start)} · `);
  html += aracBolum(donem);
  html += `<h2>Rapor</h2><p class="aciklama">Seçili dönemin yolculuklarını Excel’de açılan bir tablo olarak al. Masraf ve km beyanı için kullanabilirsin.</p><button class="ikinci" id="csv">Excel tablosunu al (${S.yil === 'tum' ? 'tümü' : S.yil})</button>`;
  $('olist').innerHTML = html; cipBagla();
  $('csv').onclick = () => dosyaVer(`yol-defteri-${S.yil === 'tum' ? 'tumu' : S.yil}.csv`, C.csv(l, ad, t => { const x = aracBul(t.arac); return x ? [x.plaka, aracAd(x)] : ['', '']; }), 'text/csv');
  $('olist').querySelectorAll('[data-g]').forEach(b => b.onclick = b.onmouseenter = () => { $('gnot').textContent = b.dataset.g; });
}

/* ---------- Araçlar ---------- */
function aracBolum(liste) {
  const bosta = liste.filter(t => !aracBul(t.arac)).length, tl = S.ayar.araclar.reduce((s, a) => s + yakitHesap(a, liste.reduce((x, t) => x + (t.arac === a.id ? t.km : 0), 0)).tl, 0);
  return `<h2>Araçlarım</h2>${tl ? `<p>Bu dönemde yaklaşık yakıt tutarı <b>${sayi(tl)} ₺</b>.</p>` : ''}<div class="araclar">${S.ayar.araclar.map(a => {
    const l = liste.filter(t => t.arac === a.id), k = l.reduce((s, t) => s + t.km, 0), y = yakitHesap(a, k);
    return `<button class="arac" data-arac="${h(a.id)}">${fotoImg(a)}<span class="plaka tek"><i>TR</i><span class="n">${h(a.plaka)}</span></span><span class="ab"><strong>${h(aracAd(a))}</strong><small>${h(aracEk(a))}${aracEk(a) ? '<br>' : ''}${[l.length ? `${sayi(l.length)} yolculuk` : 'Yolculuk yok', y.m >= 1 ? `yaklaşık ${sayi(y.m)} ${y.b}` : '', y.tl ? `${sayi(y.tl)} ₺` : ''].filter(Boolean).join(', ')}</small></span><span class="k">${km(k)} km</span></button>`;
  }).join('')}</div>${S.ayar.araclar.length && bosta ? `<p class="ipucu">${sayi(bosta)} yolculuğun aracı seçilmemiş. Araca dokunup tarih aralığıyla topluca bağlayabilirsin.</p>` : ''}<button class="ikinci" data-ac="arac">Araç ekle</button>`;
}
const MARKALAR = ['Alfa Romeo', 'Audi', 'BMW', 'BYD', 'Chery', 'Chevrolet', 'Citroën', 'Cupra', 'Dacia', 'DS', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Isuzu', 'Iveco', 'Jeep', 'Kia', 'Land Rover', 'Lexus', 'Mazda', 'Mercedes-Benz', 'MG', 'Mini', 'Mitsubishi', 'Nissan', 'Opel', 'Peugeot', 'Porsche', 'Renault', 'Seat', 'Skoda', 'SsangYong', 'Subaru', 'Suzuki', 'Tesla', 'Togg', 'Toyota', 'Volkswagen', 'Volvo'];
const plakaDuzelt = v => { const s = String(v).replace(/[ıİi]/g, 'I').toUpperCase().replace(/[^A-Z0-9]/g, ''), m = s.match(/^(\d{2})([A-Z]{1,3})(\d{2,5})$/); return m ? m.slice(1).join(' ') : s; };
function aracAc(id) {
  const a = aracBul(id), b = a || { marka: '', model: '', plaka: '', yakitTur: '', tuketim: null, yakit: null, yil: '', renk: '', foto: '', fotoKaynak: '' }, bosta = S.trips.filter(t => !aracBul(t.arac)), v = x => x ? h(String(x).replace('.', ',')) : '';
  pencere(a ? `${a.plaka}` : 'Araç ekle', `<form id="f"><div><div id="vonizle"></div><button type="button" class="ikinci" id="vfotos" style="width:100%"></button><input type="file" id="vfoto" accept="image/*" hidden><p class="ipucu" id="vkaynak" style="margin:6px 0 0"></p></div><div class="cift"><label>Marka<input id="vmarka" list="markalar" value="${h(b.marka)}" maxlength="40" autocomplete="off" required></label><label>Model<input id="vmodel" value="${h(b.model)}" maxlength="40" autocomplete="off" required></label></div><datalist id="markalar">${MARKALAR.map(m => `<option value="${m}">`).join('')}</datalist>
  <label>Plaka<input id="vplaka" class="plakagir" value="${h(b.plaka)}" placeholder="34 ABC 123" maxlength="14" autocapitalize="characters" autocomplete="off" required></label>
  <div class="cift"><label>Model yılı<input id="vyil" inputmode="numeric" value="${h(b.yil)}" maxlength="4" placeholder="İsteğe bağlı"></label><label>Renk<input id="vrenk" value="${h(b.renk)}" maxlength="40" placeholder="İsteğe bağlı"></label></div>
  <label>Yakıt türü<select id="vtur">${['', 'Benzin', 'Dizel', 'LPG', 'Hibrit', 'Elektrik'].map(t => `<option value="${t}"${t === b.yakitTur ? ' selected' : ''}>${t || 'Seçilmedi'}</option>`).join('')}</select></label>
  <div class="cift"><label><span id="vtl"></span><input id="vtuk" inputmode="decimal" value="${v(b.tuketim)}" placeholder="İsteğe bağlı"></label><label><span id="vfl"></span><input id="vfiy" inputmode="decimal" value="${v(b.yakit)}" placeholder="İsteğe bağlı"></label></div>
  <button class="ana mavi">${a ? 'Kaydet' : 'Aracı ekle'}</button></form>
  ${a && S.ayar.arac !== id ? '<button class="ikinci" id="vsec" style="width:100%;margin-top:10px">Şu an bu aracı kullanıyorum</button>' : ''}
  ${a && bosta.length ? `<div class="grup"><h3>Aracı seçilmemiş yolculuklar</h3><p class="ipucu">Seçtiğin tarihler arasındaki yolculuklar bu araca bağlanır.</p><div class="cift"><label>İlk gün<input type="date" id="vt1" value="${C.gunAnahtari(Math.min(...bosta.map(t => t.start)))}"></label><label>Son gün<input type="date" id="vt2" value="${C.gunAnahtari(Math.max(...bosta.map(t => t.start)))}"></label></div><button class="ikinci" id="vbagla" style="width:100%;margin-top:12px">Bu araca bağla</button></div>` : ''}
  ${a ? '<button class="sil" id="vsil" style="width:100%;margin-top:14px">Aracı sil</button>' : ''}`);
  const et = () => { const e = $('vtur').value === 'Elektrik'; $('vtl').textContent = e ? 'Tüketim (kWh/100 km)' : 'Tüketim (L/100 km)'; $('vfl').textContent = e ? 'Fiyat (₺/kWh)' : 'Fiyat (₺/L)'; }; et(); $('vtur').onchange = et;
  let foto = b.foto || '', kaynak = b.fotoKaynak || '';
  const fc = () => { $('vonizle').innerHTML = fotoImg({ ...b, foto }); $('vfotos').textContent = foto ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'; $('vkaynak').textContent = foto ? kaynak : ''; }; fc();
  $('vfotos').onclick = () => $('vfoto').click();
  $('vfoto').onchange = async e => { const d = e.target.files[0]; e.target.value = ''; if (!d) return; try { foto = await fotoKucult(d); kaynak = ''; fc(); } catch { bildir('Bu fotoğraf açılamadı.'); } };
  $('vplaka').onblur = () => { $('vplaka').value = plakaDuzelt($('vplaka').value); };
  $('f').onsubmit = async e => {
    e.preventDefault(); const plaka = plakaDuzelt($('vplaka').value), marka = $('vmarka').value.trim(), model = $('vmodel').value.trim(), s = x => { const n = sayiOku($(x).value); return n > 0 && n < 10000 ? n : null; };
    if (!marka || !model || plaka.length < 4) return bildir('Marka, model ve plakayı doldur.');
    if (S.ayar.araclar.some(x => x.plaka === plaka && x.id !== id)) return bildir('Bu plaka zaten kayıtlı.');
    const y = { id: id || 'a' + Date.now(), marka, model, plaka, yakitTur: $('vtur').value, tuketim: s('vtuk'), yakit: s('vfiy'), yil: /^(19|20)\d\d$/.test($('vyil').value.trim()) ? $('vyil').value.trim() : '', renk: $('vrenk').value.trim(), foto, fotoKaynak: kaynak };
    S.ayar.araclar = a ? S.ayar.araclar.map(x => x.id === id ? y : x) : [...S.ayar.araclar, y]; if (!secili()) S.ayar.arac = y.id;
    await ayarYaz(); kapat(); yenile(); bildir(a ? 'Araç güncellendi.' : `${plaka} eklendi.`);
  };
  if ($('vsec')) $('vsec').onclick = () => { S.ayar.arac = id; ayarYaz(); kapat(); yenile(); bildir(`Yeni kayıtlar ${a.plaka} ile yapılacak.`); };
  if ($('vbagla')) $('vbagla').onclick = async () => {
    const t1 = $('vt1').value, t2 = $('vt2').value, l = bosta.filter(t => { const g = C.gunAnahtari(t.start); return g >= t1 && g <= t2; }).map(t => ({ ...t, arac: id }));
    if (!l.length) return bildir('Bu tarihler arasında yolculuk yok.');
    try { await DB.koy(l); } catch (x) { return kaydetHata(x); } const m = new Map(l.map(t => [t.id, t])); S.trips = S.trips.map(t => m.get(t.id) || t); kapat(); yenile(); bildir(`${sayi(l.length)} yolculuk ${a.plaka} aracına bağlandı.`);
  };
  if ($('vsil')) $('vsil').onclick = () => {
    const once = { l: S.ayar.araclar, s: S.ayar.arac }; S.ayar.araclar = once.l.filter(x => x.id !== id); if (S.ayar.arac === id) S.ayar.arac = S.ayar.araclar[0]?.id ?? null; ayarYaz(); kapat(); yenile();
    bildir('Araç silindi, yolculukları duruyor.', 'Geri al', () => { S.ayar.araclar = once.l; S.ayar.arac = once.s; ayarYaz(); yenile(); });
  };
}
function aracSecAc() {
  pencere('Hangi araçlasın?', `<div class="araclar">${S.ayar.araclar.map(a => `<button class="arac" data-kullan="${h(a.id)}">${fotoImg(a)}<span class="plaka tek"><i>TR</i><span class="n">${h(a.plaka)}</span></span><span class="ab"><strong>${h(aracAd(a))}</strong></span><span class="k">${a.id === S.ayar.arac ? 'Seçili' : ''}</span></button>`).join('')}</div><button class="ikinci" data-ac="arac" style="width:100%">Araç ekle</button>`);
  $('dlgic').querySelectorAll('[data-kullan]').forEach(b => b.onclick = () => { S.ayar.arac = b.dataset.kullan; ayarYaz(); kapat(); yenile(); });
}

/* ---------- Pencereler ---------- */
const dlg = $('dlg');
function pencere(baslik, html) {
  $('dlgic').innerHTML = `<div class="dbas"><h2>${h(baslik)}</h2><button class="kapat" id="kapat" aria-label="Kapat">✕</button></div>` + html;
  $('kapat').onclick = kapat; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
}
function kapat() { if (dlg.open) dlg.close(); }
dlg.addEventListener('close', () => document.body.append($('bildirim')));
dlg.addEventListener('click', e => { if (e.target === dlg) kapat(); });
const ilSec = (id, v, bos) => `<select id="${id}"${bos ? '' : ' required'}><option value="">${bos || 'Seç'}</option>${C.ILLER.slice(1).map((x, i) => [i + 1, x[0]]).sort((a, b) => a[1].localeCompare(b[1], 'tr')).map(([k, a]) => `<option value="${k}"${k === v ? ' selected' : ''}>${h(a)}</option>`).join('')}</select>`;
const turSec = v => `<select id="ftur"><option value="is"${v !== 'ozel' ? ' selected' : ''}>İş</option><option value="ozel"${v === 'ozel' ? ' selected' : ''}>Özel</option></select>`;
const aracSec = v => S.ayar.araclar.length ? `<label>Araç<select id="farac"><option value="">Seçilmedi</option>${S.ayar.araclar.map(a => `<option value="${h(a.id)}"${a.id === v ? ' selected' : ''}>${h(a.plaka)} ${h(aracAd(a))}</option>`).join('')}</select></label>` : '';
const sayiOku = v => { let s = String(v).trim().replace(/\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return s === '' ? NaN : +s; };

function yolAc(id) {
  const t = S.trips.find(x => x.id === id); if (!t) return;
  const ara = t.gecilen.filter(k => k !== t.from && k !== t.to).map(ad), rotali = t.src === 'manual' && typeof t.from === 'number' && typeof t.to === 'number' && t.from !== t.to;
  pencere(t.from === t.to ? ad(t.from) : `${ad(t.from)} → ${ad(t.to)}`, `<p>${tarih(t.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${t.src === 'manual' ? '' : `, ${saat(t.start)}–${saat(t.end)} (${sure(t.end - t.start)}). Ortalama ${sayi(t.km / Math.max((t.end - t.start) / 3600000, .01))} km/sa`}.</p>
  ${ara.length ? `<p>Geçilen: ${h(ara.join(', '))}.</p>` : ''}${t.tahmini >= 1 ? `<p class="ipucu">${km(t.tahmini)} km’si tahmini${rotali ? '. Gittiğin yolu seçersen km de düzelir' : ': bu bölümde konum kaydı yok'}.</p>` : ''}
  <form id="f"><div class="cift"><label>Kilometre<input id="fkm" inputmode="decimal" value="${String(t.km).replace('.', ',')}" required></label><label>Tür${turSec(t.tag)}</label></div>${aracSec(t.arac)}
  <label>Not<input id="fnot" value="${h(t.note)}" placeholder="Müşteri, şantiye, proje" maxlength="200"></label><button class="ana mavi">Kaydet</button></form>
  <div class="dugmeler" style="margin-top:10px">${t.pts?.length > 1 ? '<button class="ikinci" id="goster">Haritada göster</button>' : ''}${rotali ? `<button class="ikinci" id="rotasec">${t.rota ? 'Rotayı değiştir' : 'Rotayı seç'}</button>` : ''}<button class="sil" id="sil">Yolculuğu sil</button></div>`);
  $('f').onsubmit = async e => {
    e.preventDefault(); const k = sayiOku($('fkm').value); if (!(k > 0 && k < 20000)) return bildir('Kilometreyi kontrol et.');
    const y = { ...t, km: k, tahmini: k === t.km ? t.tahmini : 0, rota: k === t.km ? t.rota : undefined, tag: $('ftur').value, note: $('fnot').value.trim(), arac: $('farac') ? $('farac').value || null : t.arac ?? null };
    try { await DB.koy([y]); } catch (x) { return kaydetHata(x); } S.trips[S.trips.findIndex(x => x.id === id)] = y; kapat(); yenile();
  };
  if ($('goster')) $('goster').onclick = () => { kapat(); haritadaAc(S.trips.find(x => x.id === id)); };
  if ($('rotasec')) $('rotasec').onclick = () => rotaAc(id);
  $('sil').onclick = async () => {
    try { await DB.sil(id); } catch (x) { return kaydetHata(x); } S.trips = S.trips.filter(x => x.id !== id); if (S.odak?.id === id) S.odak = null; kapat(); yenile();
    bildir('Yolculuk silindi.', 'Geri al', async () => { try { await DB.koy([t]); S.trips.push(t); yenile(); } catch (x) { kaydetHata(x); } });
  };
}
function rotaAc(id) {
  const t = S.trips.find(x => x.id === id), kmDegis = t.tahmini > 0 || t.rota; let y = null;
  pencere(`${ad(t.from)} → ${ad(t.to)}`, `<form id="f"><label>Üzerinden${ilSec('fara', null, 'Farketmez')}<small>Gittiğin yol listede yoksa geçtiğin bir ili seç.</small></label><div id="frota"></div>${kmDegis ? '' : '<p class="ipucu">Yazdığın km korunur, yalnızca haritadaki çizgi değişir.</p>'}<button class="ana mavi" id="fkaydet" disabled>Bu yolu kaydet</button></form>`);
  const ara = rotaKutu($('frota'), v => { y = v; $('fkaydet').disabled = !v; }); $('fara').onchange = () => ara(t.from, t.to, +$('fara').value); ara(t.from, t.to, 0);
  $('f').onsubmit = async e => {
    e.preventDefault(); if (!y) return;
    const yeni = { ...t, pts: y.pts.map(p => [p[0], p[1], t.start]), gecilen: y.gecilen, ...(kmDegis ? { km: y.km, tahmini: 0, rota: true } : {}) };
    try { await DB.koy([yeni]); } catch (x) { return kaydetHata(x); } S.trips[S.trips.findIndex(x => x.id === id)] = yeni; kapat(); yenile(); haritadaAc(yeni);
  };
}
function haritadaAc(t) { S.odak = t; git('harita'); izleriCiz(); levhaCiz(); altCiz(); map.fitBounds(t.pts.map(p => [p[0], p[1]]), { ...dolgu(), maxZoom: 15 }); }
function ekleAc() {
  pencere('Yolculuk ekle', `<form id="f"><label>Tarih<input type="date" id="ft" value="${C.gunAnahtari(Date.now())}" max="${C.gunAnahtari(Date.now())}" required></label>
  <div class="cift"><label>Nereden${ilSec('fa')}</label><label>Nereye${ilSec('fb')}</label></div>
  <label>Üzerinden${ilSec('fara', null, 'Farketmez')}</label><div id="frota"></div>
  <label class="onay"><input type="checkbox" id="fgd">Gidiş ve dönüş</label>
  <div class="cift"><label>Tek yön km<input id="fkm" inputmode="decimal" required></label><label>Tür${turSec()}</label></div>${aracSec(secili())}<p class="ipucu" id="fip">Seçtiğin yolun km’si yazılır. Aracın göstergesini biliyorsan değiştir.</p>
  <label>Not<input id="fnot" placeholder="Müşteri, şantiye, proje" maxlength="200"></label><button class="ana mavi">Ekle</button></form>`);
  let elle = false, yol = null; const A = () => +$('fa').value, B = () => +$('fb').value;
  const kmYaz = () => { if (!elle && A() && B()) $('fkm').value = A() === B() ? '' : yol ? yol.km : C.tahminKm(A(), B()); };
  const ara = rotaKutu($('frota'), v => { yol = v; kmYaz(); }); $('fa').onchange = $('fb').onchange = $('fara').onchange = () => ara(A(), B(), +$('fara').value); $('fkm').oninput = () => { elle = !!$('fkm').value; };
  $('f').onsubmit = async e => {
    e.preventDefault(); const a = +$('fa').value, b = +$('fb').value, k = sayiOku($('fkm').value); if (!(k > 0 && k < 20000)) return bildir('Kilometreyi kontrol et.');
    const st = new Date($('ft').value + 'T12:00').getTime(), simdi = Date.now(), kur = (x, y, i) => ({ id: 'm' + simdi + i, src: 'manual', start: st + i * 1000, end: st + i * 1000, km: k, tahmini: elle || yol ? 0 : k, rota: !!yol && !elle, from: x, to: y, gecilen: yol ? (i ? [...yol.gecilen].reverse() : yol.gecilen) : [x, y].filter((v, j, d) => d.indexOf(v) === j), durulan: [], tag: $('ftur').value, note: $('fnot').value.trim(), arac: $('farac')?.value || null, pts: x === y ? [] : yol ? (i ? [...yol.pts].reverse() : yol.pts).map(p => [p[0], p[1], st]) : [[C.ILLER[x][1], C.ILLER[x][2], st], [C.ILLER[y][1], C.ILLER[y][2], st]] });
    const yeni = $('fgd').checked ? [kur(a, b, 0), kur(b, a, 1)] : [kur(a, b, 0)];
    try { await DB.koy(yeni); } catch (x) { return kaydetHata(x); } S.trips.push(...yeni); kapat(); yenile(); bildir(yeni.length > 1 ? 'Gidiş ve dönüş eklendi.' : 'Yolculuk eklendi.');
  };
}
function yardimAc(k) {
  const m = {
    google: ['Geçmiş yolculukları aktar', `<p>Google Haritalar’da Zaman Çizelgesi açıksa, araçla yaptığın yollar dosya olarak alınabilir. Ekran kapalıyken de kayıt tuttuğu için bundan sonra da işine yarar.</p><ol class="adim"><li>iPhone’da Google Haritalar’ı aç, sağ üstteki profil resmine dokun.</li><li><b>Ayarlar → Kişisel içerik</b>’e gir. Sende <b>Konum ve gizlilik</b> yazabilir.</li><li><b>Zaman Çizelgesi verilerini dışa aktar</b>’a dokun, <b>Dosyalar’a Kaydet</b>’i seç. Dosyanın adı <b>location-history.json</b> olur.</li><li>Buraya dönüp o dosyayı seç.</li></ol><p class="ipucu">Yalnızca araç yolculukları alınır. Aynı dosyayı tekrar seçersen kayıtlar ikilenmez. Dosya telefonundan çıkmaz. Menü adları Google sürümüne göre değişebilir.</p><button class="ana mavi" id="dsec">Dosyayı seç</button>`],
    izin: ['Konum iznini aç', `<ol class="adim"><li>iPhone’da <b>Ayarlar → Gizlilik ve Güvenlik → Konum Servisleri</b>’ni aç.</li><li><b>Safari Web Siteleri</b>’ne gir, <b>Uygulamayı Kullanırken</b>’i seç ve <b>Tam Konum</b>’u aç.</li><li>Yol Defteri’ne dönüp yeniden başlat.</li></ol>`],
    ekran: ['Ekranı açık tut', `<p>iPhone, ekran kapanınca web uygulamalarına konum vermez.</p><ol class="adim"><li><b>Ayarlar → Ekran ve Parlaklık → Otomatik Kilit → Hiçbir Zaman</b>’ı seç.</li><li>Telefonu araç tutucusunda ve şarjda bırak.</li><li>Yolculuk bitince ayarı geri al.</li></ol>`]
  }[k];
  pencere(...m); if ($('dsec')) $('dsec').onclick = () => $('dosya').click();
}
function ayarAc() {
  const a = S.ayar;
  pencere('Ayarlar', `<form id="f"><label>Uygulamadan önceki km<input id="aon" inputmode="numeric" value="${h(a.oncekiKm || '')}"><small>Kaydı olmayan eski yolların toplamı. Genel toplama eklenir.</small></label>
  <label class="onay"><input type="checkbox" id="aot"${a.otomatik ? ' checked' : ''}><span>Uygulama açıkken araç hareket edince kendisi başlasın<br><small>20 dakika durunca kendisi bitirir.</small></span></label><button class="ana mavi">Kaydet</button></form>
  <div class="grup"><h3>Geçmiş ve dosyalar</h3><p class="ipucu">Google Zaman Çizelgesi veya GPX dosyası alınabilir.</p><button class="ikinci" id="agoogle" style="width:100%">Geçmiş yolculukları aktar</button></div>
  <div class="grup"><h3>Yedek</h3><p class="ipucu">Kayıtların yalnızca bu telefonda durur. Uygulamayı silersen kayıtlar da silinir; ayda bir yedek al. ${a.yedek ? `Son yedek: ${tarih(a.yedek)}.` : 'Henüz yedek alınmadı.'}</p><div class="dugmeler"><button class="ikinci" id="ayedek">Yedek al</button><button class="ikinci" id="ayukle">Yedeği geri yükle</button></div></div>
  <div class="grup"><h3>Yardım</h3><div class="dugmeler"><button class="ikinci" id="aizin">Konum izni</button><button class="ikinci" id="aekran">Ekranı açık tutma</button></div></div>
  <div class="grup"><h3>Tüm kayıtları sil</h3><label>Onaylamak için SİL yaz<input id="asil" autocomplete="off" autocapitalize="characters"></label><button class="sil" id="asilb">Hepsini sil</button><p class="ipucu">Sınır ve yol verisi: Natural Earth. Yakın harita: OpenStreetMap; yakınlaştırdığında yalnızca baktığın bölgenin görüntüsü istenir. Elle eklediğin yolun çizimi: OSRM; yalnızca seçtiğin illerin merkez konumu gönderilir.</p></div>`);
  $('f').onsubmit = e => {
    e.preventDefault(); const s = (id, v) => { const x = sayiOku($(id).value); return x >= 0 ? x : v; };
    Object.assign(a, { oncekiKm: s('aon', 0), otomatik: $('aot').checked });
    ayarYaz(); if (a.otomatik && S.izleme == null) izle(); if (!a.otomatik && !S.kayit) izle(false); kapat(); yenile(); bildir('Ayarlar kaydedildi.');
  };
  $('agoogle').onclick = () => yardimAc('google'); $('ayukle').onclick = () => $('dosya').click(); $('aizin').onclick = () => yardimAc('izin'); $('aekran').onclick = () => yardimAc('ekran');
  $('ayedek').onclick = async () => { const ok = await dosyaVer(`yol-defteri-yedek-${C.gunAnahtari(Date.now())}.json`, JSON.stringify({ uygulama: 'yol-defteri', surum: 1, trips: S.trips, ayar: S.ayar }), 'application/json'); if (ok) { a.yedek = Date.now(); ayarYaz(); } };
  $('asilb').onclick = async () => {
    if ($('asil').value.trim().toLocaleUpperCase('tr') !== 'SİL') return bildir('Önce kutuya SİL yaz.');
    try { await DB.temizle(); } catch (x) { return kaydetHata(x); } S.trips = []; S.ayar = { ...AYAR0, isaret: [], araclar: [] }; S.odak = S.kayit = null; izle(false); kapat(); yenile(); bildir('Tüm kayıtlar silindi.');
  };
}

/* ---------- Dosya alma ve verme ---------- */
async function dosyaVer(ad, metin, tur) {
  const f = new File([metin], ad, { type: tur });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = ad; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}
const yolGecerli = t => t && typeof t.id === 'string' && ['live', 'google', 'manual', 'gpx'].includes(t.src) && Number.isFinite(t.start) && Number.isFinite(t.end) && Number.isFinite(t.km) && Array.isArray(t.gecilen) && Array.isArray(t.pts) && t.pts.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
async function dosyaAl(dosyalar) {
  for (const f of dosyalar) try {
    bildir('Dosya okunuyor…'); await new Promise(r => setTimeout(r, 50));
    const m = await f.text(); let gelen, atl = 0;
    if (/^\s*</.test(m)) { gelen = C.gpxOku(m, bul); if (!gelen.length) { bildir('Bu GPX dosyasında saat bilgisi olan bir yol yok.'); continue; } }
    else {
      const j = JSON.parse(m);
      if (j.uygulama === 'yol-defteri') {
        gelen = (Array.isArray(j.trips) ? j.trips : []).filter(yolGecerli); const var_ = new Set(S.trips.map(t => t.id)), yeni = gelen.filter(t => !var_.has(t.id));
        await DB.koy(yeni); S.trips.push(...yeni);
        const ya = j.ayar || {}, isaret = [...new Set([...S.ayar.isaret, ...(Array.isArray(ya.isaret) ? ya.isaret : []).filter(x => x >= 1 && x <= 81)])];
        if (!var_.size) { if (ya.oncekiKm >= 0) S.ayar.oncekiKm = +ya.oncekiKm; S.ayar.otomatik = ya.otomatik === true; }
        const ar = (Array.isArray(ya.araclar) ? ya.araclar : []).filter(x => x && typeof x.id === 'string' && typeof x.plaka === 'string' && !aracBul(x.id)); S.ayar.araclar = [...S.ayar.araclar, ...ar]; const ayniPlaka = new Set(S.ayar.araclar.slice(0, S.ayar.araclar.length - ar.length).map(x => x.plaka)); S.ayar.araclar = S.ayar.araclar.filter(x => !ar.includes(x) || !ayniPlaka.has(x.plaka)); if (!secili()) S.ayar.arac = (ar.find(x => x.id === ya.arac) || S.ayar.araclar[0])?.id ?? null;
        S.ayar.isaret = isaret; await DB.kv('ayar', S.ayar); kapat(); yenile(); bildir([yeni.length || !ar.length ? `${sayi(yeni.length)} yolculuk` : '', ar.length ? `${ar.map(x => x.plaka).join(', ')}` : ''].filter(Boolean).join(' ve ') + ' yüklendi.'); continue;
      }
      const g = C.googleOku(j); if (!g) { bildir('Bu dosya tanınmadı. Google Zaman Çizelgesi, GPX veya Yol Defteri yedeği seç.'); continue; }
      gelen = C.googleYolculuklari(g, bul); atl = Object.values(g.atlanan).reduce((a, b) => a + b, 0);
    }
    $('bildirim').hidden = true;
    const { yeni, ayni, cakisan } = C.yenileriSec(S.trips, gelen);
    if (yeni.length) { await DB.koy(yeni); S.trips.push(...yeni); navigator.storage?.persist?.(); } yenile(); S.odak = null;
    pencere(yeni.length ? 'Aktarma bitti' : 'Yeni yolculuk bulunamadı', `<dl class="olcu">${[['Eklenen yolculuk', sayi(yeni.length)], ['Eklenen yol', km(yeni.reduce((a, t) => a + t.km, 0)) + ' km'], ayni.length ? ['Zaten kayıtlı', sayi(ayni.length)] : 0, cakisan.length ? ['Başka kayıtla çakışan', sayi(cakisan.length)] : 0, atl ? ['Araç dışı, alınmadı', sayi(atl)] : 0].filter(Boolean).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="ipucu">Aktarılanlar “İş” olarak işaretlendi. Özel olanları yolculuğa dokunup değiştirebilirsin.${S.ayar.araclar.length ? ' Hangi araçla yapıldıklarını Özet’te Araçlarım bölümünden topluca seçebilirsin.' : ''}</p><button class="ana mavi" id="tamam">Haritada gör</button>`);
    $('tamam').onclick = () => { kapat(); git('harita'); map.fitBounds(TR, dolgu()); };
  } catch (e) { console.error(e); bildir(e instanceof SyntaxError ? 'Dosya bozuk ya da desteklenmiyor.' : 'Dosya alınamadı.'); }
}

/* ---------- Gezinme ---------- */
const CIZ = { yolculuklar: yolListe, sehirler: sehirListe, ozet: ozetCiz };
function git(s) {
  S.sayfa = s; for (const x of document.querySelectorAll('.sayfa')) x.hidden = x.id !== s;
  for (const b of document.querySelectorAll('nav button')) b.dataset.s === s ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (s === 'harita') map.invalidateSize(); else CIZ[s]();
}
function yenile() {
  S.trips.sort((a, b) => b.start - a.start); S.yerler = C.yerler(S.trips, S.ayar.isaret);
  haritaBoya(); izleriCiz(); levhaCiz(); altCiz(); CIZ[S.sayfa]?.();
}
document.querySelector('nav').onclick = e => { const b = e.target.closest('button'); if (b) git(b.dataset.s); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-yol],[data-sehir],[data-arac],[data-ac]'); if (!b) return;
  if (b.dataset.yol) yolAc(b.dataset.yol); else if (b.dataset.sehir) sehirAc(/^\d+$/.test(b.dataset.sehir) ? +b.dataset.sehir : b.dataset.sehir);
  else if (b.dataset.arac) aracAc(b.dataset.arac);
  else ({ arac: () => aracAc(), aracsec: aracSecAc, ekle: ekleAc, ayarlar: ayarAc, google: () => yardimAc('google') })[b.dataset.ac]();
});
$('ara').oninput = () => { S.ara = $('ara').value; S.sinir = 100; yolListe(); };
$('tagcip').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.tag = b.dataset.t; for (const x of $('tagcip').children) x.setAttribute('aria-pressed', x === b); yolListe(); };
$('scip').onclick = e => { const b = e.target.closest('button'); if (b) { S.scip = b.dataset.c; sehirListe(); } };
$('yilcip').onclick = e => { const b = e.target.closest('button'); if (b) { S.yil = b.dataset.y === 'tum' ? 'tum' : +b.dataset.y; ozetCiz(); } };
$('dosya').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await dosyaAl(f); };
$('konum').onclick = () => { takipAyarla(true); if (S.izleme == null) izle(); if (S.son) map.setView([S.son.lat, S.son.lng], 14); else bildir('Konum aranıyor…'); };
$('sigdir').onclick = () => { takipAyarla(false); map.fitBounds(TR, dolgu()); };

/* ---------- iPhone ana ekran yüksekliği ---------- */
function boyAyarla() { // iOS, ana ekrandan açılınca yüksekliği durum çubuğu kadar eksik verebiliyor
  if (!navigator.standalone) return;
  const tam = innerWidth > innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height), eksik = tam - innerHeight;
  document.documentElement.style.height = eksik > 0 && eksik <= 80 ? tam + 'px' : ''; map?.invalidateSize();
}
addEventListener('resize', boyAyarla);

/* ---------- Açılış ---------- */
(async () => {
  const al = async f => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f); return r.json(); };
  const [iller, ulkeler, yollar] = await Promise.all(['iller.json', 'ulkeler.json', 'yollar.json'].map(al));
  bul = C.yerBulucu(iller, ulkeler); haritaKur({ iller, ulkeler, yollar });
  try {
    await DB.ac(); S.trips = await DB.hepsi('trips'); S.ayar = { ...AYAR0, ...(await DB.kv('ayar') || {}) };
    const k = await DB.kv('kayit');
    if (k) { S.kayit = { k: new C.Kayit(await DB.hepsi('canli')), t: k.t, oto: k.oto, arac: k.arac ?? null }; takipAyarla(true); izle(); ekranAcik(); bildir('Yarım kalan yolculuk kaydı sürüyor.'); }
    else if (S.ayar.otomatik && localStorage.getItem('yd-konum')) izle();
  } catch (e) { console.error(e); bildir('Kayıt alanı açılamadı. Özel sekmede kayıt tutulamaz.'); }
  boyAyarla(); yenile(); if (!S.kayit) map.fitBounds(TR, dolgu());
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})().catch(e => { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<p style="padding:60px 20px">Uygulama açılamadı. İnternete bağlanıp yeniden dene.</p>'); });
