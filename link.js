// הקישורים. כל המידע נמצא אחרי ה-# בכתובת, חלק שהדפדפן לא שולח לשום שרת.
//   #c= חוזה לחתימה   #r= חתימה שחזרה מהלקוח   #s= הגדרות הסוכנות
// סדר KEYS ותוכן DICT הם חלק מהפורמט. שינוי בהם שובר קישורים שכבר נשלחו: מוסיפים רק בסוף KEYS.
var KEYS = ['date', 'plate', 'model', 'road', 'km', 'owners', 'origin', 'buyer', 'buyerId', 'address', 'phone', 'price', 'words', 'total', 'advance', 'transferTo', 'fromDate', 'fromTime',
  'condition', 'checkDate', 'holder', 'holderId', 'leasing', 'leasingId', 'oPhone', 'oName', 'oId', 'oBiz', 'oHome', 'oBank', 'oBranch', 'oAcc', 'fee'];
var DICT = 'פרטי השכרה ליסינג אוטומט ידני היברידי יונדאי קיה טויוטה מאזדה סקודה סוזוקי ניסאן רחוב שדרות דירה אילת תקין שריטה בפגוש אחורי קדמי דלת צמיגים מזגן מנוע גיר ללא ליקויים מאה ומאתיים אלפים עשרים ושלושים וארבעים וחמישים ושישים ושבעים ושמונים ותשעים אחד עשר שניים שלושה ארבעה חמישה שישה שבעה שמונה תשעה אלף וחמש מאות שקלים חדשים ₪\u001f250,000 ₪\u001f/12/2026\u001f/01/2027\u001f05';
var SEP = '\u001f';

function b64ToBytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesToUrl(u) { var s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function urlToBytes(s) { return b64ToBytes(s.replace(/-/g, '+').replace(/_/g, '/')); }
// הספרה בסוף מונעת מוואטסאפ לחתוך קישור שנגמר ב"_" או "-"
function zip(txt) { return bytesToUrl(fflate.deflateSync(new TextEncoder().encode(txt), { level: 9, dictionary: new TextEncoder().encode(DICT) })) + '0'; }
function unzip(s) {
  if (!/^[\w-]{4,20000}0$/.test(s)) throw new Error('bad link');
  return new TextDecoder('utf-8', { fatal: true }).decode(fflate.inflateSync(urlToBytes(s.slice(0, -1)), { dictionary: new TextEncoder().encode(DICT) }));
}
function clean(s, max) { return String(s || '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max || 120); }
function isSig(s) { return /^[\w-]{12,8000}$/.test(s); }

/** חוזה: {v גרסה, i מזהה, t זמן, d מסמכים, f פרטים, s חתימת המוכר} */
function packText(p) { return [p.v || 2, p.i, p.t.toString(36), p.d.map(function (k) { return k[0]; }).join(''), p.s || ''].concat(KEYS.map(function (k) { return p.f[k] || ''; })).join(SEP).replace(/\u001f+$/, ''); }
function parseText(txt) {
  var a = txt.split(SEP), f = {};
  if (!/^[12]$/.test(a[0]) || !/^[a-z0-9]{8,12}$/.test(a[1]) || !/^(s|d|sd|ds)$/.test(a[3] || '')) throw new Error('bad link');
  KEYS.forEach(function (k, i) { var v = clean(a[5 + i], k === 'condition' ? 400 : 120); if (v) f[k] = v; });
  return { v: Number(a[0]), i: a[1], t: parseInt(a[2], 36) || 0, d: a[3].split('').map(function (c) { return c === 's' ? 'sale' : 'disclosure'; }), s: isSig(a[4] || '') ? a[4] : '', f: f };
}
/** החתימה שחוזרת: {n שם החותם, t זמן, u מכשיר, g חתימה} יחד עם החוזה המלא */
function packReturn(p, r) { return zip([r.n, r.t.toString(36), r.u, r.g].join(SEP) + '\u001e' + packText(p)); }
function parseReturn(s) {
  var two = unzip(s).split('\u001e'), a = two[0].split(SEP);
  if (!isSig(a[3] || '')) throw new Error('bad link');
  return { p: parseText(two[1]), r: { n: clean(a[0], 80), t: parseInt(a[1], 36) || 0, u: clean(a[2], 60), g: a[3] } };
}
async function sha256(txt) {
  var h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)));
  return Array.from(h).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}

// ---- חתימה כקווים: לכל קו מספר נקודות ואז זוגות x,y בבתים, ברשת של 240 ----
function packSig(strokes) {
  var all = [].concat.apply([], strokes), xs = all.map(function (p) { return p[0]; }), ys = all.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(0, xs), y0 = Math.min.apply(0, ys), size = Math.max(Math.max.apply(0, xs) - x0, Math.max.apply(0, ys) - y0);
  if (all.length < 4 || size < 25) return '';
  var out = [];
  strokes.forEach(function (s) {
    s = thin(s.map(function (p) { return [(p[0] - x0) / size * 240, (p[1] - y0) / size * 240]; }), 1.1);
    for (var i = 0; i < s.length; i += 200) { var part = s.slice(i, i + 201); out.push(part.length); part.forEach(function (p) { out.push(Math.round(p[0]), Math.round(p[1])); }); }
  });
  return bytesToUrl(new Uint8Array(out.slice(0, 5000)));
}
/** מסיר נקודות מיותרות (Ramer–Douglas–Peucker) */
function thin(s, eps) {
  if (s.length < 3) return s;
  var a = s[0], b = s[s.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), far = 0, at = 0;
  for (var i = 1; i < s.length - 1; i++) {
    var d = len ? Math.abs(dx * (a[1] - s[i][1]) - dy * (a[0] - s[i][0])) / len : Math.hypot(s[i][0] - a[0], s[i][1] - a[1]);
    if (d > far) { far = d; at = i; }
  }
  return far <= eps ? [a, b] : thin(s.slice(0, at + 1), eps).slice(0, -1).concat(thin(s.slice(at), eps));
}
/** מחזיר נתיב SVG ומידות */
function sigPath(sig) {
  var u = urlToBytes(sig), d = '', i = 0, w = 1, h = 1, pen = 3.2, m = 3;
  while (i < u.length) {
    var n = u[i++], pts = [];
    while (n-- && i + 1 < u.length) { pts.push([u[i] + m, u[i + 1] + m]); w = Math.max(w, u[i]); h = Math.max(h, u[i + 1]); i += 2; }
    if (!pts.length) continue;
    d += 'M' + pts[0];
    // קו חלק שעובר דרך הנקודות
    if (pts.length === 1) d += 'L' + (pts[0][0] + 0.1) + ',' + pts[0][1];
    for (var j = 0; j < pts.length - 1; j++) {
      var a = pts[j - 1] || pts[j], b = pts[j], c = pts[j + 1], e = pts[j + 2] || c;
      d += 'C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(function (x) { return Math.round(x * 10) / 10; }).join(',');
    }
  }
  return { d: d, w: w + 2 * m, h: h + 2 * m, pen: pen };
}
function sigSvg(sig) {
  var s = sigPath(sig), ns = 'http://www.w3.org/2000/svg', v = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  v.setAttribute('viewBox', '0 0 ' + s.w + ' ' + s.h); v.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', s.d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#12306b'); p.setAttribute('stroke-width', s.pen); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  v.append(p); return v;
}
