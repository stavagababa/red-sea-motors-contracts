// מילוי החוזים ב-PDF, ישירות בדפדפן.

/** מסדר טקסט מעורב עברית/לועזית לסדר תצוגה מימין לשמאל. */
function visual_(str) {
  var runs = [], re = /\+?[A-Za-z0-9](?:[^\u0590-\u05FF]*[A-Za-z0-9])?%?|(?:(?!\+\d)[^A-Za-z0-9])+/g, m;
  while ((m = re.exec(str))) {
    var t = m[0];
    if (/^\+?[A-Za-z0-9]/.test(t)) runs.unshift(t);
    else runs.unshift(t.split('').reverse().join('').replace(/[()\[\]<>]/g, function (ch) {
      return { '(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<' }[ch];
    }));
  }
  return runs.join('');
}

function glyph_(ch) { return GLYPHS[ch] || GLYPHS['?']; }
function width_(str, size) {
  return str.split('').reduce(function (w, ch) { return w + glyph_(ch)[0]; }, 0) * size / 1000;
}

function text_(page, str, right, y, size, color) {
  str = visual_(String(str).replace(/[\u0591-\u05C7]/g, ''));
  var x = right - width_(str, size);
  str.split('').forEach(function (ch) {
    var g = glyph_(ch);
    if (g[1]) page.drawSvgPath(g[1], { x: x, y: y, scale: size / 1000, color: color });
    x += g[0] * size / 1000;
  });
}

function fit_(page, str, right, y, size, color, max) {
  str = String(str);
  text_(page, str, right, y, Math.min(size, size * max / Math.max(1, width_(str, size))), color);
}

/** טקסט ארוך: שובר לשורות ומקטין עד שנכנס בתיבה. */
function fillBlock_(page, str, b) {
  var size = 11.5, lines;
  for (;; size -= 0.5) {
    lines = [''];
    str.split(' ').forEach(function (w) {
      var i = lines.length - 1, next = lines[i] ? lines[i] + ' ' + w : w;
      if (lines[i] && width_(next, size) > b.w - 8) lines.push(w); else lines[i] = next;
    });
    if (lines.length * size * 1.25 <= b.h - 4 || size <= 5) break;
  }
  var lh = size * 1.25;
  lines.forEach(function (l, i) { fillText_(page, l, { x: b.x + 2, y: b.y + b.h - 2 - lh * (i + 1), w: b.w - 4, h: lh }, size); });
}

/** כותב פרט בתוך התיבה, מיושר לימין ומוקטן אם צריך. */
function fillText_(page, str, b, fixed) {
  var size = fixed || Math.min(b.h * 0.78, 16);
  size = Math.min(size, size * (b.w - 4) / Math.max(1, width_(visual_(str), size)));
  text_(page, str, b.x + b.w - 2, b.y + (b.h - size * 0.7) / 2, size, PDFLib.rgb(0.07, 0.12, 0.3));
}
/** משבץ חתימה וקטורית במרכז התיבה */
function drawSig_(page, sig, b) {
  var s = sigPath(sig), k = Math.min((b.w - 4) / s.w, (b.h - 4) / s.h);
  page.drawSvgPath(s.d, { x: b.x + (b.w - s.w * k) / 2, y: b.y + b.h - (b.h - s.h * k) / 2, scale: k, borderColor: PDFLib.rgb(0.07, 0.19, 0.42), borderWidth: s.pen, borderLineCap: PDFLib.LineCapStyle.Round });
}

function addCertificate_(doc, title, p, r, hash) {
  var W = 595, H = 842, R = W - 56, page = doc.addPage([W, H]), rgb = PDFLib.rgb;
  var ink = rgb(0.12, 0.13, 0.13), soft = rgb(0.4, 0.42, 0.41), green = rgb(0.09, 0.45, 0.27);
  page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: green });
  text_(page, 'אישור חתימה', R, H - 76, 26, ink);
  text_(page, 'עמוד זה נוצר אוטומטית ברגע החתימה וצורף למסמך.', R, H - 100, 11, soft);
  var rows = [
    ['מסמך', title], ['נשלח אל', p.f.buyer + (p.f.phone ? ', ' + p.f.phone : '')], ['שם החותם', r.n],
    ['הוכן', when_(p.t)], ['נחתם', when_(r.t) + ' (לפי שעון המכשיר)'], ['אישור', 'החותם אישר שקרא את המסמך ומסכים לחתום עליו דיגיטלית'], ['מזהה', p.i], ['מכשיר', r.u || 'לא נרשם']
  ];
  var y = H - 146;
  rows.forEach(function (r) {
    text_(page, r[0], R, y, 11, soft);
    fit_(page, r[1], R - 105, y, 12, ink, R - 105 - 56);
    page.drawLine({ start: { x: 56, y: y - 11 }, end: { x: R, y: y - 11 }, thickness: 0.5, color: rgb(0.86, 0.87, 0.86) });
    y -= 32;
  });
  y -= 6;
  text_(page, 'טביעת אצבע של פרטי החוזה כפי שנשלחו (SHA-256)', R, y, 11, soft);
  fit_(page, hash, R, y - 18, 10, ink, R - 56);
  y -= 58;
  text_(page, 'החתימה', R, y, 11, soft);
  page.drawRectangle({ x: R - 244, y: y - 124, width: 244, height: 112, borderColor: green, borderWidth: 1 });
  drawSig_(page, r.g, { x: R - 232, y: y - 116, w: 220, h: 96 });
}

function when_(ms) { return new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem' }).replace(',', ''); }
function docTitle(k, p) { return FORMS[k].title + (p.f.plate ? ' ' + p.f.plate : ''); }

/** בונה את ה-PDF של חוזה אחד. r הוא פרטי החתימה של הלקוח, אם כבר חתם. */
async function makePdf(k, p, r) {
  var doc = await PDFLib.PDFDocument.load(b64ToBytes(CONTRACTS[k].pdf)), pages = doc.getPages();
  CONTRACTS[k].fields.forEach(function (f) {
    var v = f.k && p.f[f.k];
    if (f.k === 'fee' && p.v === 1) v = '250 ₪'; // בחוזים מגרסה 1 הסכום היה חלק מהנוסח
    if (v) (f.multi ? fillBlock_ : fillText_)(pages[f.p], v, f);
    var g = f.s === 'owner' ? p.s : f.s === 'client' && r ? r.g : '';
    if (g) drawSig_(pages[f.p], g, f);
  });
  if (r) addCertificate_(doc, docTitle(k, p), p, r, await sha256(packText(p)));
  doc.setTitle(docTitle(k, p));
  return doc.save();
}

/** מצייר PDF לתוך host ומחזיר [{el, vp}] */
async function renderPdf(bytes, host) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.js';
  var pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise, out = [], width = Math.min(host.clientWidth, 820);
  for (var i = 1; i <= pdf.numPages; i++) {
    var page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 }), el = document.createElement('div'), cv = document.createElement('canvas');
    var big = page.getViewport({ scale: width / vp.width * Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 3) });
    el.className = 'page'; cv.width = big.width; cv.height = big.height; el.append(cv); host.append(el);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: big }).promise;
    out.push({ el: el, vp: vp });
  }
  return out;
}
/** ממקם אלמנט באחוזים לפי מלבן בנקודות PDF */
function placeBox(el, vp, b) {
  el.style.left = b.x / vp.width * 100 + '%'; el.style.top = (vp.height - b.y - b.h) / vp.height * 100 + '%';
  el.style.width = b.w / vp.width * 100 + '%'; el.style.height = b.h / vp.height * 100 + '%';
}
