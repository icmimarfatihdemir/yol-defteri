// Yol planlama: arama, yer kartı, yol seçenekleri, yol tarifi
import * as C from './core.js';
import { $, h, S, DB, map, bul, ad, sayi, km, sure, saat, bildir, pencere, kapat, git, yenile, levhaCiz, altCiz, izleriCiz, dolgu, kayitBaslat, takipAyarla, ayarYaz, kaydetHata, sayiOku, turSec, aracSec, secili, haritadaAc } from './app.js';

const IK = {
  ara: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', yer: '<path d="M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.5C5 14.5 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', saat: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ev: '<path d="M4 11 12 4l8 7M6 10v10h12V10"/>', is: '<path d="M4 8h16v11H4zM9 8V5h6v3"/>', konum: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', degis: '<path d="M8 4v16M8 4 4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4"/>',
  geri: '<path d="M15 5l-7 7 7 7"/>', ses: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>', sessiz: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>',
  straight: '<path d="M12 21V4M6 10l6-6 6 6"/>', right: '<path d="M6 21V11h12M13 5l6 6-6 6"/>', left: '<path d="M18 21V11H6M11 5l-6 6 6 6"/>', 'slight right': '<path d="M8 21v-9l9-8M10 4h7v7"/>', 'slight left': '<path d="M16 21v-9L7 4M14 4H7v7"/>',
  'sharp right': '<path d="M7 21V5l10 11M17 8v8H9"/>', 'sharp left': '<path d="M17 21V5L7 16M7 8v8h8"/>', uturn: '<path d="M17 21V9a5 5 0 0 0-10 0v9M3 14l4 4 4-4"/>', kavsak: '<circle cx="12" cy="10" r="5"/><path d="M12 21v-6M17 7l4-3M17 3h4v4"/>', varis: '<path d="M6 21V4h12l-3 4 3 4H6"/>'
};
export const ik = a => `<svg viewBox="0 0 24 24" aria-hidden="true">${(IK[a] || IK.straight)}</svg>`;
const uzak = m => m >= 1000 ? `${sayi(m / 1000, m < 10000 ? 1 : 0)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`;
const dk = sn => sure(sn * 1000);
const kisa = y => ({ ad: y.ad, adr: y.adr || '', lat: y.lat, lng: y.lng, ...(y.il ? { il: y.il } : {}) });
const gecerli = y => y && typeof y.ad === 'string' && Number.isFinite(y.lat) && Number.isFinite(y.lng);

async function al(u, sinir = 15000) { const a = new AbortController(), z = setTimeout(() => a.abort(), sinir); try { const r = await fetch(u, { signal: a.signal, credentials: 'omit' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(z); } }

export function konumAl() {
  if (S.son && Date.now() - S.son.t < 60000) return Promise.resolve({ ad: 'Konumum', konum: true, lat: S.son.lat, lng: S.son.lng });
  return new Promise((ok, no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(g => ok({ ad: 'Konumum', konum: true, lat: g.coords.latitude, lng: g.coords.longitude }), no, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }) : no(new Error('konum yok')));
}

/* ---------- Arama ekranı ---------- */
let photonAra = 0; const bulunan = new Map(); // aynı arama ikinci kez servise gitmesin
export function araAc(ipucu, sec, konumlu = true) {
  const d = $('arama'); let no = 0, z, liste = [];
  d.innerHTML = `<div class="arabas"><button class="yuvar duzuk" id="arageri" aria-label="Geri">${ik('geri')}</button><input id="araq" type="search" placeholder="${h(ipucu)}" aria-label="${h(ipucu)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div><div id="aral"></div>`;
  const bitir = y => { if (!y.konum) { S.ayar.son = [kisa(y), ...(S.ayar.son || []).filter(x => x.ad !== y.ad || x.adr !== (y.adr || ''))].slice(0, 8); ayarYaz(); } d.close(); sec(y); };
  const satir = (y, i, ikon) => `<button class="sonuc" data-i="${i}">${ik(ikon)}<span><b>${h(y.ad)}</b>${y.adr ? `<small>${h(y.adr)}</small>` : ''}</span>${S.son && !y.konum ? `<em>${uzak(C.mesafe(S.son.lat, S.son.lng, y.lat, y.lng))}</em>` : ''}</button>`;
  const ciz = (l, not = '') => { liste = l; $('aral').innerHTML = l.map((x, i) => satir(x.y, i, x.ikon)).join('') + (not ? `<p class="ipucu">${not}</p>` : ''); };
  const bos = () => {
    const l = []; if (konumlu) l.push({ y: { ad: 'Konumum', konum: true }, ikon: 'konum' });
    for (const [k, a] of [['ev', 'Ev'], ['isyeri', 'İş yeri']]) l.push({ y: gecerli(S.ayar[k]) ? { ...S.ayar[k], ad: a, adr: S.ayar[k].ad } : { ad: a, adr: 'Adresini ayarla', ayarla: k }, ikon: k === 'ev' ? 'ev' : 'is' });
    ciz([...l, ...(S.ayar.son || []).filter(gecerli).map(y => ({ y, ikon: 'saat' }))], 'Haritada bir noktaya basılı tutarak da yer seçebilirsin.');
    for (const b of $('aral').querySelectorAll('em')) if (b.textContent.includes('NaN')) b.remove();
  };
  $('aral').onclick = async e => {
    if (e.target.closest('#yedek')) return yedekAra($('araq').value.trim());
    const b = e.target.closest('[data-i]'); if (!b) return; const y = liste[+b.dataset.i].y;
    if (y.ayarla) { d.close(); return araAc(y.ayarla === 'ev' ? 'Ev adresini ara' : 'İş yeri adresini ara', s => { S.ayar[y.ayarla] = kisa(s); ayarYaz(); bildir(y.ayarla === 'ev' ? 'Ev adresi kaydedildi.' : 'İş yeri adresi kaydedildi.'); araAc(ipucu, sec, konumlu); }, false); }
    if (!y.konum) return bitir(y);
    try { bitir(await konumAl()); } catch { bildir('Konumun alınamadı. Konum iznini kontrol et.'); }
  };
  $('araq').oninput = () => {
    clearTimeout(z); const q = $('araq').value.trim(), n = ++no; if (!q) return bos();
    const il = C.ilAra(q).map(y => ({ y, ikon: 'yer' })); if (q.length < 3) return ciz(il);
    if (bulunan.has(q)) return goster(il, bulunan.get(q));
    ciz(il); araDugme(q); if (Date.now() < photonAra) return;
    z = setTimeout(async () => {
      try { const r = C.yerOku(await al(C.aramaAdresi(q, S.son), 5000)); if (r.length) bulunan.set(q, r); if (n === no && r.length) { goster(il, r); araDugme(q); } }
      catch { photonAra = Date.now() + 120000; } // öneri servisi yanıt vermiyor: bir süre yalnızca "ara" düğmesi
    }, 500);
  };
  const araDugme = q => $('aral').insertAdjacentHTML('beforeend', `<button class="ikinci" id="yedek">“${h(q)}” için ara</button>`);
  const goster = (il, r) => { const l = [...il, ...r.filter(y => !il.some(x => x.y.ad === y.ad && C.mesafe(x.y.lat, x.y.lng, y.lat, y.lng) < 20000)).map(y => ({ y, ikon: 'yer' }))]; ciz(l, l.length ? '' : 'Sonuç yok. İlçe veya şehir adını da yazmayı dene.'); };
  const yedekAra = async q => {
    clearTimeout(z); const n = ++no, il = C.ilAra(q).map(y => ({ y, ikon: 'yer' })); ciz(il, 'Aranıyor…');
    try { const r = C.yerOku(await al(C.yedekAdresi(q), 10000)); bulunan.set(q, r); if (n === no) goster(il, r); } catch { if (n === no) ciz(il, 'Arama yapılamadı, internetini kontrol et. İl adları internetsiz de bulunur.'); }
  };
  $('araq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const q = $('araq').value.trim(); if (!q) return; if (bulunan.has(q) || liste.some(x => C.sade(x.y.ad) === C.sade(q))) $('aral').querySelector('[data-i]')?.click(); else yedekAra(q); } };
  $('arageri').onclick = () => d.close(); bos(); if (!d.open) d.showModal(); $('araq').focus();
}

/* ---------- Haritadaki işaretler ---------- */
let kat = null, cizici = null;
function katman() { if (!kat) { map.createPane('plan').style.zIndex = 450; cizici = L.svg({ pane: 'plan', padding: .3 }); kat = L.layerGroup().addTo(map); } return kat; }
const igne = (y, c) => L.marker([y.lat, y.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'igne ' + c, iconSize: [28, 36], iconAnchor: [14, 35], html: c === 'varis' ? '<svg viewBox="0 0 28 36"><path d="M14 35S26 22 26 13A12 12 0 0 0 2 13c0 9 12 22 12 22z" fill="#d0121f" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="4.5" fill="#fff"/></svg>' : '<i></i>' }) });
function yolCiz(pts, secili_, tikla) {
  const q = pts.map(p => [p[0], p[1]]), o = { renderer: cizici, interactive: !!tikla, lineJoin: 'round', bubblingMouseEvents: false };
  const a = [L.polyline(q, { ...o, color: secili_ ? '#0b3f86' : '#59636c', weight: 9 }), L.polyline(q, { ...o, color: secili_ ? '#2f83f0' : '#a9b4bd', weight: 6 })]; if (tikla) a.forEach(l => l.on('click', tikla)); a.forEach(l => l.addTo(kat));
}
function balonYeri(y, secili_) { // seçenekler birbirine karışmasın: diğer yola en uzak nokta
  const t = y.tam; if (!secili_) return t[t.length >> 1]; let en = -1, r = t[t.length >> 1];
  for (let i = 1; i < 40; i++) { const p = t[Math.floor(t.length * i / 40)]; let d = Infinity; for (let j = 0; j < 80; j++) { const s = secili_.tam[Math.floor(secili_.tam.length * j / 80)]; d = Math.min(d, C.mesafe(p[0], p[1], s[0], s[1])); } if (d > en) { en = d; r = p; } }
  return r;
}
export function planCiz() {
  katman().clearLayers();
  if (S.rota) { yolCiz(S.rota.r.tam, true); igne(S.rota.n.at(-1), 'varis').addTo(kat); return; }
  if (S.kayit) return; const p = S.plan;
  if (p) {
    p.yollar.forEach((y, i) => i !== p.sec && yolCiz(y.tam, false, () => secYol(i))); const s = p.yollar[p.sec]; if (s) yolCiz(s.tam, true);
    if (p.yollar.length > 1) p.yollar.forEach((y, i) => { const b = balonYeri(y, i === p.sec ? p.yollar.find(x => x !== y) : s); L.marker([b[0], b[1]], { zIndexOffset: i === p.sec ? 500 : 0, icon: L.divIcon({ className: 'balon' + (i === p.sec ? ' secili' : ''), iconSize: null, html: `<span>${h(dk(y.sn))}</span>` }) }).on('click', () => secYol(i)).addTo(kat); });
    p.n.forEach((y, i) => y && igne(y, i === p.n.length - 1 ? 'varis' : 'cikis').addTo(kat));
  } else if (S.yer) igne(S.yer, 'varis').addTo(kat);
}

/* ---------- Yer kartı ---------- */
export function yerAc(y) {
  if (S.kayit) return bildir('Önce yolculuğu bitir.');
  S.odak = null; S.plan = null; S.yer = y; takipAyarla(false); git('harita'); ekran(); map.setView([y.lat, y.lng], y.il ? 10 : 15);
}
export async function uzunBas(e) {
  if (S.kayit || S.plan) return; const y = { ad: 'Seçilen nokta', adr: `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`, lat: e.latlng.lat, lng: e.latlng.lng }; yerAc(y);
  try { const r = C.yerOku(await al(C.tersAdresi(y.lat, y.lng)))[0]; if (r && S.yer === y) { Object.assign(y, { ad: r.ad, adr: r.adr }); ekran(); } } catch { /* ad bulunamazsa koordinat kalır */ }
}
function yerKart() {
  const y = S.yer;
  $('alt').innerHTML = `<div class="panel"><div class="dbas"><div><h2>${h(y.ad)}</h2><p class="ipucu" style="margin:4px 0 0">${h([y.adr, S.son ? uzak(C.mesafe(S.son.lat, S.son.lng, y.lat, y.lng)) + ' uzakta' : ''].filter(Boolean).join(' · '))}</p></div><button class="kapat" id="yerkapat" aria-label="Kapat">✕</button></div><button class="ana mavi" id="yoltarifi">Yol tarifi</button></div>`;
  $('yerkapat').onclick = planKapat; $('yoltarifi').onclick = () => planAc({ b: y });
}

/* ---------- Yol seçimi ---------- */
export function planKapat() { S.plan = S.yer = null; ekran(); map.fitBounds([[35.9, 25.9], [42.1, 44.8]], dolgu()); }
export async function planAc({ a = null, b = null, ara = [], mod = 'git', trip = null }) {
  if (S.kayit) return bildir('Önce yolculuğu bitir.');
  const p = S.plan = { n: [a, ...ara, b], yollar: [], sec: 0, mod, trip, durum: '' }; S.yer = S.odak = null; takipAyarla(false); git('harita'); ekran();
  if (!a && mod === 'git') { p.durum = 'Konumun bulunuyor…'; ekran(); try { const k = await konumAl(); if (S.plan !== p) return; if (!p.n[0]) p.n[0] = k; } catch { if (S.plan === p) bildir('Konumun alınamadı, başlangıcı elle seç.'); } p.durum = ''; }
  if (S.plan === p) hesapla();
}
function secYol(i) { S.plan.sec = i; ekran(); }
async function hesapla() {
  const p = S.plan, no = p.no = (p.no || 0) + 1; p.yollar = []; p.sec = 0; p.durum = '';
  if (p.n.some(x => !x)) { ekran(); return; }
  if (p.n.some((x, i) => i && C.mesafe(x.lat, x.lng, p.n[i - 1].lat, p.n[i - 1].lng) < 30)) { p.durum = 'Başlangıç ve varış aynı yer. Birini değiştir.'; ekran(); return; }
  p.durum = 'Yollar aranıyor…'; ekran(); let y = [], hata = false;
  try { y = C.rotaOku(await al(C.rotaAdresi(p.n)), bul); } catch (e) { hata = true; console.warn('rota', e); }
  if (S.plan !== p || p.no !== no) return; p.durum = '';
  if (!y.length) { // internet yoksa düz çizgi ve tahmini km
    let m = 0; p.n.forEach((x, i) => { if (i) m += C.mesafe(p.n[i - 1].lat, p.n[i - 1].lng, x.lat, x.lng) * 1.3; }); const tam = p.n.map(x => [x.lat, x.lng]);
    y = [{ tahmin: true, km: Math.round(m / 1000), m, sn: m / 1000 / 75 * 3600, tam, pts: tam.map(x => [...x, 0]), from: bul(...tam[0]), to: bul(...tam.at(-1)), gecilen: [...new Set(tam.map(x => bul(x[0], x[1])).filter(x => x != null))], yollar: [], adim: [] }];
    p.durum = hata ? 'Yol alınamadı, internetini kontrol et. Aşağıdaki km tahmini.' : 'Bu iki yer arasında karayolu bulunamadı. Aşağıdaki km tahmini.';
  }
  p.yollar = y; ekran(); const t = y.flatMap(x => x.tam); map.fitBounds(L.latLngBounds(t), { ...dolgu(), maxZoom: 16 });
}
function planUst() {
  const p = S.plan, son = p.n.length - 1;
  $('plust').innerHTML = `<button class="yuvar duzuk" id="plgeri" aria-label="Kapat">${ik('geri')}</button><div class="alanl">${p.n.map((y, i) => `<div><i class="${i === son ? 'v' : i ? 'd' : 'c'}"></i><button data-n="${i}">${y ? h(y.ad) : i === son ? 'Nereye?' : i ? 'Durak seç' : 'Nereden?'}</button>${i && i < son ? `<button class="cikar" data-c="${i}" aria-label="Durağı çıkar">✕</button>` : ''}</div>`).join('')}</div><button class="yuvar duzuk" id="pldegis" aria-label="Başlangıç ve varışı değiştir">${ik('degis')}</button>`;
  $('plgeri').onclick = planKapat; $('pldegis').onclick = () => { p.n.reverse(); hesapla(); };
  for (const b of $('plust').querySelectorAll('[data-n]')) b.onclick = () => araAc(+b.dataset.n === son ? 'Nereye gidiyorsun?' : +b.dataset.n ? 'Durak ara' : 'Nereden çıkıyorsun?', y => { p.n[+b.dataset.n] = y; hesapla(); });
  for (const b of $('plust').querySelectorAll('[data-c]')) b.onclick = () => { p.n.splice(+b.dataset.c, 1); hesapla(); };
}
const uzerinden = y => { const g = y.gecilen.filter(k => k !== y.from && k !== y.to).map(ad), yol = y.yollar.join(', '); return g.length ? (g.length > 4 ? [...g.slice(0, 2), '…', ...g.slice(-2)] : g).join(', ') + ' üzerinden' + (yol ? ` · ${yol}` : '') : yol ? yol + ' üzerinden' : ''; };
function planAlt() {
  const p = S.plan, s = p.yollar[p.sec], a = $('alt'), kisaKm = Math.min(...p.yollar.map(y => y.m)), q = p.n.every(Boolean) ? p.n : null, yakin = p.n[0] && (p.n[0].konum || S.son && C.mesafe(S.son.lat, S.son.lng, p.n[0].lat, p.n[0].lng) < 1500), basla = p.mod === 'git' && yakin;
  if (!p.yollar.length && !p.durum) { a.innerHTML = `<div class="panel"><p style="margin:0">${p.mod === 'gecmis' ? 'Yaptığın yolun başlangıcını ve varışını seç.' : 'Başlangıcı ve varışı seç.'}</p></div>`; return; }
  const dug = { basla: ['plbasla', 'Başlat'], ekle: ['plekle', 'Geçmiş yolculuk olarak ekle'], duzelt: ['plduzelt', 'Bu yolu kaydet'] }, sira = p.mod === 'duzelt' ? ['duzelt'] : basla ? ['basla', 'ekle'] : p.mod === 'gecmis' ? ['ekle'] : ['ekle', 'basla'];
  a.innerHTML = `<div class="panel plan">${p.durum ? `<p class="ipucu">${h(p.durum)}</p>` : ''}${p.yollar.map((y, i) => `<button class="yolsec" data-y="${i}" aria-pressed="${i === p.sec}"><span><b>${h(dk(y.sn))}</b>${p.yollar.length > 1 && !i ? '<em>En hızlı</em>' : p.yollar.length > 1 && y.m === kisaKm ? '<em>En kısa</em>' : ''}<small>${h(uzerinden(y))}</small></span><strong>${y.tahmin ? '~' : ''}${km(y.km)} km</strong></button>`).join('')}
  ${s ? `${basla ? `<p class="ipucu" style="margin:4px 0 10px">Şimdi çıkarsan ${saat(Date.now() + s.sn * 1000)} gibi varırsın. Trafik hesaba katılmaz.</p>` : ''}<div class="pldug">${sira.map((k, i) => `<button class="${i ? 'ikinci' : 'ana mavi'}" id="${dug[k][0]}">${dug[k][1]}</button>`).join('')}${p.n.length < 5 ? '<button class="ikinci" id="pldurak">Durak ekle</button>' : ''}</div>${q && p.mod === 'git' ? `<a class="gmaps" target="_blank" rel="noopener" href="${h(googleAdres(p.n))}">Google Haritalar’da aç</a>` : ''}` : ''}</div>`;
  for (const b of a.querySelectorAll('[data-y]')) b.onclick = () => secYol(+b.dataset.y);
  if ($('plbasla')) $('plbasla').onclick = () => navBaslat(s, p.n); if ($('plekle')) $('plekle').onclick = () => gecmisAc(s, p.n); if ($('plduzelt')) $('plduzelt').onclick = () => duzeltKaydet(s, p);
  if ($('pldurak')) $('pldurak').onclick = () => araAc('Durak ara', y => { p.n.splice(-1, 0, y); hesapla(); });
}
const googleAdres = n => { const k = y => `${y.lat.toFixed(6)},${y.lng.toFixed(6)}`, w = n.slice(1, -1).map(k).join('|'); return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(k(n.at(-1)))}` + (n[0].konum ? '' : `&origin=${encodeURIComponent(k(n[0]))}`) + (w ? `&waypoints=${encodeURIComponent(w)}` : ''); };
export function ekran() { altCiz(); levhaCiz(); if (S.plan) { planUst(); planAlt(); } else if (S.yer) yerKart(); izleriCiz(); planCiz(); }

/* ---------- Geçmiş yolculuk kaydetme ---------- */
const yerAdi = y => y.konum || y.il ? null : y.ad;
function gecmisAc(y, n) {
  const bugun = C.gunAnahtari(Date.now());
  pencere('Yolculuğu kaydet', `<p>${h(n[0].ad)} → ${h(n.at(-1).ad)}</p><form id="f"><div class="cift"><label>Tarih<input type="date" id="ft" value="${bugun}" max="${bugun}" required></label><label>Tek yön km<input id="fkm" inputmode="decimal" value="${String(y.km).replace('.', ',')}" required></label></div>
  <label class="onay"><input type="checkbox" id="fgd">Gidiş ve dönüş</label><label>Tür${turSec()}</label>${aracSec(secili())}<label>Not<input id="fnot" placeholder="Müşteri, şantiye, proje" maxlength="200"></label><button class="ana mavi">Kaydet</button></form>`);
  $('f').onsubmit = async e => {
    e.preventDefault(); const k = sayiOku($('fkm').value); if (!(k > 0 && k < 20000)) return bildir('Kilometreyi kontrol et.');
    const st = new Date($('ft').value + 'T12:00').getTime(), simdi = Date.now(), elle = k !== y.km;
    const kur = (ters, i) => { const d = l => ters ? [...l].reverse() : [...l], u = d(n), g = d(y.gecilen); return { id: 'm' + simdi + i, src: 'manual', start: st + i * 1000, end: st + i * 1000, km: k, tahmini: y.tahmin && !elle ? k : 0, rota: !y.tahmin && !elle, from: ters ? y.to : y.from, to: ters ? y.from : y.to, yerA: yerAdi(u[0]), yerB: yerAdi(u.at(-1)), nokta: u.map(kisa), gecilen: g, durulan: [], tag: $('ftur').value, note: $('fnot').value.trim(), arac: $('farac')?.value || null, pts: d(y.pts).map(p => [p[0], p[1], st]) }; };
    const yeni = $('fgd').checked ? [kur(false, 0), kur(true, 1)] : [kur(false, 0)];
    try { await DB.koy(yeni); } catch (x) { return kaydetHata(x); }
    S.trips.push(...yeni); S.plan = null; kapat(); ekran(); yenile(); haritadaAc(yeni[0]); bildir(yeni.length > 1 ? 'Gidiş ve dönüş eklendi.' : 'Yolculuk eklendi.');
  };
}
export function rotaDuzelt(t) {
  const il = k => ({ ad: C.ILLER[k][0], adr: 'İl merkezi', lat: C.ILLER[k][1], lng: C.ILLER[k][2], il: k }), n = Array.isArray(t.nokta) && t.nokta.length > 1 && t.nokta.every(gecerli) ? t.nokta : [il(t.from), il(t.to)];
  planAc({ a: n[0], b: n.at(-1), ara: n.slice(1, -1), mod: 'duzelt', trip: t.id });
}
async function duzeltKaydet(y, p) {
  const i = S.trips.findIndex(x => x.id === p.trip), t = S.trips[i]; if (!t) return planKapat(); const degis = t.tahmini > 0 || t.rota;
  const yeni = { ...t, from: y.from, to: y.to, yerA: yerAdi(p.n[0]), yerB: yerAdi(p.n.at(-1)), nokta: p.n.map(kisa), gecilen: y.gecilen, pts: y.pts.map(q => [q[0], q[1], t.start]), ...(degis ? { km: y.km, tahmini: y.tahmin ? y.km : 0, rota: !y.tahmin } : {}) };
  try { await DB.koy([yeni]); } catch (x) { return kaydetHata(x); } S.trips[i] = yeni; S.plan = null; ekran(); yenile(); haritadaAc(yeni); bildir(degis ? 'Yol ve km güncellendi.' : 'Yol güncellendi, yazdığın km korundu.');
}

/* ---------- Yol tarifi ---------- */
let sesli = localStorage.getItem('yd-ses') !== '0', dendi = '', yenidenT = 0;
function konus(m) { if (!sesli || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(m); u.lang = 'tr-TR'; const v = speechSynthesis.getVoices().find(x => x.lang?.replace('_', '-').startsWith('tr')); if (v) u.voice = v; speechSynthesis.speak(u); } catch { /* ses yoksa yazılı tarif yeter */ } }
function navKur(r, n) { S.rota = { r, n, z: new C.Izleyici(r), d: null }; dendi = ''; }
function navBaslat(y, n) {
  S.plan = S.yer = null; if (!y.tahmin) { navKur(y, n.map(kisa)); DB.kv('rota', { r: y, n: S.rota.n }).catch(kaydetHata); konus('Yolculuk başladı.'); }
  if (!kayitBaslat()) { S.rota = null; DB.kv('rota', null).catch(() => {}); } ekran(); if (S.son) { map.setView([S.son.lat, S.son.lng], 16); ilerle(S.son); }
}
export function navSurdur(v) { if (v?.r?.tam?.length > 1 && Array.isArray(v.n)) { navKur(v.r, v.n); planCiz(); } }
export function navBitir(t) { const r = S.rota; S.rota = null; window.speechSynthesis?.cancel?.(); DB.kv('rota', null).catch(() => {}); planCiz(); if (r && t) { const s = t.pts.at(-1), v = r.n.at(-1); if (C.mesafe(s[0], s[1], v.lat, v.lng) < 700) t.yerB = yerAdi(v); } }
export function ilerle(k) {
  const R = S.rota; if (!R || k.acc > 60) return; const d = R.d = R.z.konum(k.lat, k.lng, k.acc);
  if (d.cikti) { yenidenHesapla(k); yonCiz(); return; }
  if (d.adim) { const i = R.r.adim.indexOf(d.adim), yakin = d.adimM < 120 ? 'a' : d.adimM < 300 ? 'b' : d.adimM < 1100 && d.adimM > 700 ? 'c' : '', an = i + yakin; if (yakin && dendi !== an) { dendi = an; konus(yakin === 'a' ? d.adim.ne : `${uzak(d.adimM).replace(' km', ' kilometre').replace(' m', ' metre')} sonra ${d.adim.ne.toLocaleLowerCase('tr')}`); } }
  yonCiz();
}
async function yenidenHesapla(k) {
  if (Date.now() - yenidenT < 15000) return; yenidenT = Date.now(); const R = S.rota, m = R.z.yer || 0, gecen = R.r.adim.filter(a => a.ne === 'Durağa vardın' && a.m <= m).length, n = [{ ad: 'Konumum', lat: k.lat, lng: k.lng }, ...R.n.slice(1 + gecen)];
  try { const y = C.rotaOku(await al(C.rotaAdresi(n)), bul)[0]; if (y && S.rota === R) { navKur(y, n); DB.kv('rota', { r: y, n }).catch(kaydetHata); planCiz(); konus('Yeni yol hesaplandı.'); if (S.son) ilerle(S.son); } } catch { /* internet yoksa bir sonraki denemede */ }
}
export function yonCiz() {
  const R = S.rota, d = R?.d, e = $('yon'); if (!R) return;
  const ikon = d?.cikti ? 'straight' : d?.vardi ? 'varis' : d?.adim?.yon || 'straight';
  e.innerHTML = `${ik(ikon)}<div><b>${!d ? 'Konum bekleniyor' : d.cikti ? 'Yeni yol aranıyor' : d.vardi ? 'Hedefine vardın' : uzak(d.adimM)}</b><span>${!d || d.cikti || d.vardi ? h(R.n.at(-1).ad) : h(d.adim?.ne || '') + (d.adim?.yol ? `<small>${h(d.adim.yol)}</small>` : '')}</span></div><button id="seskap" aria-label="${sesli ? 'Sesi kapat' : 'Sesi aç'}">${ik(sesli ? 'ses' : 'sessiz')}</button>`;
  $('seskap').onclick = () => { sesli = !sesli; localStorage.setItem('yd-ses', sesli ? '1' : '0'); if (!sesli) window.speechSynthesis?.cancel?.(); yonCiz(); };
}
