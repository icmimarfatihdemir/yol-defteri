import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as C from '../core.js';
const oku = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const bul = C.yerBulucu(oku('iller.json'), oku('ulkeler.json'));
const H = 3600000, T = Date.parse('2026-03-10T08:00:00+03:00');

test('81 il merkezi kendi iline düşer', () => {
  const hata = []; for (let i = 1; i <= 81; i++) { const k = bul(C.ILLER[i][1], C.ILLER[i][2]); if (k !== i) hata.push(C.ILLER[i][0] + '->' + k); }
  assert.deepEqual(hata, []);
  for (const f of oku('iller.json').features) assert.equal(f.properties.ad, C.ILLER[f.properties.p][0]);
});
test('yurt dışı, köprü ve açık deniz', () => {
  assert.equal(bul.ad(bul(41.65, 41.64)), 'Gürcistan'); assert.equal(bul.ad(bul(42.70, 23.32)), 'Bulgaristan');
  assert.equal(bul(41.045, 29.034), 34); assert.equal(bul(43.2, 34.0), null);
});
test('mesafe: Ankara-İstanbul kuş uçuşu ~350 km', () => assert.ok(Math.abs(C.kusUcusu(6, 34) - 350) < 10));
test('canlı kayıt: düz yol, park titremesi, sıçrama', () => {
  const k = new C.Kayit(); let t = T, lat = 39.9;
  for (let i = 0; i < 600; i++) { k.ekle({ lat, lng: 32.8, acc: 8, speed: 25, t }); lat += 25 / 111195; t += 1000; }
  assert.ok(Math.abs(k.m - 599 * 25) < 60, 'km ' + k.m);
  const once = k.m;
  for (let i = 0; i < 600; i++) { k.ekle({ lat: lat + Math.sin(i * 7) * .00015, lng: 32.8 + Math.cos(i * 5) * .00015, acc: 15, speed: 0, t }); t += 1000; }
  assert.ok(k.m - once < 80, 'park ' + (k.m - once));
  const m = k.m; k.ekle({ lat: lat + 1, lng: 32.8, acc: 10, speed: 0, t: t + 1000 }); assert.equal(k.m, m);
  k.ekle({ lat: lat, lng: 33.8, acc: 500, t: t + 9e6 }); assert.equal(k.m, m);
});
test('canlı kayıt: boşluk tahmini sayılır, yeniden yükleme aynı km verir', () => {
  const k = new C.Kayit(); k.ekle({ lat: 39.9, lng: 32.8, acc: 5, t: T }); k.ekle({ lat: 40.1, lng: 32.8, acc: 5, t: T + 900000 });
  assert.ok(k.tahminiM > 0 && Math.abs(k.m - .2 * 111195 * 1.25) < 100);
  assert.equal(new C.Kayit(k.p).m, k.m);
});
const ios = [
  { startTime: '2026-03-10T08:00:00.000+03:00', endTime: '2026-03-10T12:30:00.000+03:00', activity: { start: 'geo:39.93,32.86', end: 'geo:41.02,28.96', distanceMeters: '453000.5', topCandidate: { type: 'in passenger vehicle', probability: '0.9' } } },
  { startTime: '2026-03-10T08:00:00.000+03:00', endTime: '2026-03-10T10:00:00.000+03:00', timelinePath: [{ point: 'geo:40.73,31.61', durationMinutesOffsetFromStartTime: '110' }] },
  { startTime: '2026-03-10T10:00:00.000+03:00', endTime: '2026-03-10T12:00:00.000+03:00', timelinePath: [{ point: 'geo:40.77,30.40', durationMinutesOffsetFromStartTime: '60' }] },
  { startTime: '2026-03-10T12:30:00.000+03:00', endTime: '2026-03-10T18:00:00.000+03:00', visit: { topCandidate: { placeLocation: 'geo:41.02,28.96' } } },
  { startTime: '2026-03-11T08:00:00.000+03:00', endTime: '2026-03-11T09:00:00.000+03:00', activity: { start: 'geo:41.02,28.96', end: 'geo:39.93,32.86', distanceMeters: '350000', topCandidate: { type: 'flying' } } }];
test('Google: iPhone biçimi', () => {
  const r = C.googleOku(ios), t = C.googleYolculuklari(r, bul);
  assert.equal(t.length, 1); assert.equal(t[0].km, 453); assert.equal(t[0].from, 6); assert.equal(t[0].to, 34);
  for (const il of [6, 14, 54, 41, 34]) assert.ok(t[0].gecilen.includes(il), 'il ' + il);
  assert.deepEqual(r.atlanan, { flying: 1 });
  const y = C.yerler(t); assert.ok(y.get(34).gidildi && y.get(6).gidildi && !y.get(14).gidildi);
});
test('Google: Android ve eski Takeout biçimi', () => {
  const a = C.googleOku({ semanticSegments: [{ startTime: '2026-03-10T08:00:00+03:00', endTime: '2026-03-10T09:00:00+03:00', activity: { start: { latLng: '39.93°, 32.86°' }, end: { latLng: '39.84°, 33.51°' }, distanceMeters: 75000, topCandidate: { type: 'IN_PASSENGER_VEHICLE' } } }] });
  assert.equal(C.googleYolculuklari(a, bul)[0].to, 71);
  const e = C.googleOku({ timelineObjects: [{ activitySegment: { startLocation: { latitudeE7: 399300000, longitudeE7: 328600000 }, endLocation: { latitudeE7: 398400000, longitudeE7: 335100000 }, duration: { startTimestamp: '2022-03-10T08:00:00Z', endTimestamp: '2022-03-10T09:00:00Z' }, distance: 75000, activityType: 'IN_PASSENGER_VEHICLE', waypointPath: { waypoints: [{ latE7: 399000000, lngE7: 331000000 }] } } }] });
  const t = C.googleYolculuklari(e, bul)[0]; assert.equal(t.km, 75); assert.equal(t.from, 6);
  assert.equal(C.googleOku({ baska: 1 }), null); assert.equal(C.googleOku([{ x: 1 }]), null);
});
test('tekrar aktarma ve çakışma iki kez saymaz', () => {
  const t = C.googleYolculuklari(C.googleOku(ios), bul), canli = { ...t[0], id: 'l1', src: 'live', start: t[0].start + 60000 };
  assert.equal(C.yenileriSec(t, t).ayni.length, 1); assert.equal(C.yenileriSec([canli], t).cakisan.length, 1); assert.equal(C.yenileriSec([], t).yeni.length, 1);
});
test('GPX, özet ve CSV', () => {
  const n = []; for (let i = 0; i < 100; i++) n.push(`<trkpt lat="${39.9 + i * .001}" lon="32.8"><time>${new Date(T + i * 5000).toISOString()}</time></trkpt>`);
  const t = C.gpxOku(`<gpx><trk><trkseg>${n.join('')}</trkseg></trk></gpx>`, bul); assert.equal(t.length, 1); assert.ok(Math.abs(t[0].km - 11) < .2);
  t[0].note = '=1+1;"x"'; const o = C.ozet(t); assert.equal(o.adet, 1); assert.equal(o.gun, 1); assert.ok(C.csv(t, bul.ad).includes(`"'=1+1;""x"""`));
});
const kodla = p => { let s = '', a = 0, b = 0; const y = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } s += String.fromCharCode(v + 63); }; for (const [x, z] of p) { const i = Math.round(x * 1e5), j = Math.round(z * 1e5); y(i - a); y(j - b); a = i; b = j; } return s; };
const adim = (type, modifier, distance, ref, name = '') => ({ distance, duration: distance / 20, ref, name, maneuver: { type, modifier } });
const P = [[37, 35.32], [37.97, 34.68], [38.73, 35.49], [39.75, 37.02]];
test('OSRM rotası okunur', () => {
  assert.deepEqual(C.cizgiCoz(kodla(P)), P); assert.deepEqual(C.cizgiCoz('_p~iF~ps|U_ulLnnqC'), [[38.5, -120.2], [40.7, -120.95]]);
  const y = C.rotaOku({ code: 'Ok', routes: [{ distance: 500400, duration: 20000, geometry: kodla(P), legs: [{ steps: [adim('depart', 'left', 120000, 'O-21'), adim('new name', 'straight', 80000, 'O-21'), adim('off ramp', 'slight right', 300400, 'D300; E88', 'Sivas Yolu'), adim('arrive', 'right', 0)] }] }] }, bul)[0];
  assert.equal(y.km, 500); for (const il of [1, 51, 38, 58]) assert.ok(y.gecilen.includes(il), 'il ' + il);
  assert.deepEqual(y.yollar, ['D300', 'O-21']); assert.deepEqual(y.adim.map(a => a.ne), ['Çıkıştan sağdan ayrıl', 'Hedefin sağda']); assert.equal(y.adim[0].m, 200000); assert.equal(y.adim[0].yol, 'D300 · Sivas Yolu');
  assert.deepEqual(C.rotaOku({ code: 'NoRoute' }, bul), []);
  const g = C.rotaOku({ code: 'Ok', routes: [{ distance: 1e5, geometry: kodla([[39.75, 37.02], [37.1, 35.3], [36.9, 34.9], [37, 35.32]]) }] }, bul)[0]; assert.deepEqual([g.from, g.to], [58, 1]);
  assert.match(C.rotaAdresi([{ lat: 37, lng: 35.32 }, { lat: 38.73, lng: 35.49 }, { lat: 39.75, lng: 37.02 }]), /35.32,37;35.49,38.73;37.02,39.75\?.*alternatives=false/);
});
test('izleyici: kalan yol, sıradaki dönüş, rotadan çıkma, varış', () => {
  const tam = []; for (let i = 0; i <= 100; i++) tam.push([39.9 + i * .001, 32.8]); for (let i = 1; i <= 100; i++) tam.push([40, 32.8 + i * .001]);
  const m1 = C.mesafe(39.9, 32.8, 40, 32.8), m2 = C.mesafe(40, 32.8, 40, 32.9), r = { tam, m: m1 + m2, sn: 1000, adim: [{ m: m1, sn: 500, ne: 'Sağa dön' }, { m: m1 + m2, sn: 1000, ne: 'Vardın' }] };
  const z = new C.Izleyici(r); let d = z.konum(39.95, 32.8001); assert.equal(d.adim.ne, 'Sağa dön'); assert.ok(Math.abs(d.adimM - m1 / 2) < 30 && Math.abs(d.kalanSn - 750) < 5);
  d = z.konum(40, 32.85); assert.equal(d.adim.ne, 'Vardın'); assert.ok(Math.abs(d.kalanM - m2 / 2) < 30);
  for (let i = 0; i < 3; i++) d = z.konum(40.01, 32.86); assert.ok(d.cikti); d = z.konum(40, 32.8999); assert.ok(d.vardi && !d.cikti);
});
test('yer arama sonuçları', () => {
  const y = C.yerOku({ features: [{ geometry: { coordinates: [37.01, 39.75] }, properties: { name: 'Sivas Kongre Müzesi', street: 'İnönü Bulvarı', city: 'Sivas', state: 'Sivas', countrycode: 'TR', country: 'Türkiye' } }, { geometry: {}, properties: { name: 'x' } }] });
  assert.deepEqual(y, [{ ad: 'Sivas Kongre Müzesi', adr: 'İnönü Bulvarı, Sivas', lat: 39.75, lng: 37.01 }]);
  assert.deepEqual(C.yerOku({ features: [{ geometry: { coordinates: [35.3, 37] }, properties: { geocoding: { name: 'Optimum', street: 'Girne Bulvarı', city: 'Adana', country_code: 'tr', country: 'Türkiye' } } }] }), [{ ad: 'Optimum', adr: 'Girne Bulvarı, Adana', lat: 37, lng: 35.3 }]);
  assert.equal(C.ilAra('siv')[0].il, 58); assert.equal(C.ilAra('ISP')[0].il, 32); assert.equal(C.ilAra('izm')[0].il, 35);
});
