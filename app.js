function $(id) { return document.getElementById(id); }
function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; }
function act(label, fn, cls) { var b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', function () { fn(b); }); return b; }
function link(label, href, cls) { var a = el('a', 'btn ' + (cls || ''), label); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; }
function when(ms) { return new Date(ms).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
/** מונע שבירת מספר רישוי בין שורות */
function nice(s) { return s.replace(/(\d)-(?=\d)/g, '$1-\u2060'); }
function two(n) { return ('0' + n).slice(-2); }
function sure(label, ask, fn) { return act(label, function (b) { if (b.dataset.sure) fn(b); else { b.dataset.sure = 1; b.textContent = ask; } }); }
var BASE = location.href.split('#')[0];

// ---- שמירה במכשיר ----
var DB = {
  get: function (k, d) { try { return JSON.parse(localStorage.getItem('rsm.' + k)) || d; } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem('rsm.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
var owner = DB.get('owner', {}), recs = DB.get('recs', []); // רשומה: {x: טקסט החוזה, r: חתימת הלקוח}
function saveRecs() { return DB.set('recs', recs); }
function ownerReady() { return OWNER.every(function (f) { return !f.must || owner[f.k]; }); }

function view(id) {
  ['home', 'fill', 'ready', 'settings', 'doc', 'sign', 'state'].forEach(function (v) { $(v).hidden = v !== id; });
  $('gear').hidden = id !== 'home'; $('back').hidden = id === 'home' || id === 'sign' || id === 'state';
  if (id === 'home') show();
  window.scrollTo(0, 0);
}
function state(h, p, acts) { $('stH').textContent = h; $('stP').textContent = p; $('stActs').textContent = ''; (acts || []).forEach(function (a) { $('stActs').append(a); }); view('state'); }
$('back').addEventListener('click', function () { view('home'); });
$('gear').addEventListener('click', openSettings);

// ---- שאלון ----
function field(f, value) {
  var lab = el('label', 'f', f.label), i = el(f.type === 'area' ? 'textarea' : 'input'), t = f.type;
  i.dataset.k = f.k; i.maxLength = t === 'area' ? 400 : 120;
  if (t === 'area') i.rows = 4; else i.type = t === 'date' || t === 'time' || t === 'tel' ? t : 'text';
  if (t === 'tel') i.dir = 'ltr';
  if (t === 'num' || t === 'money' || t === 'plate') i.inputMode = 'numeric';
  if (f.hint) i.placeholder = f.hint;
  if (value) i.value = value;
  lab.append(i);
  if (t === 'money' || f.k === 'km') i.addEventListener('input', function () { liveCommas(i); });
  if (t === 'plate') { // במקלדת הספרות של אייפון אין מקף
    var dash = act('–', function () { i.focus(); i.setRangeText('-', i.selectionStart, i.selectionEnd, 'end'); i.dispatchEvent(new Event('input')); }, 'dash');
    dash.setAttribute('aria-label', 'הוספת מקף'); dash.addEventListener('pointerdown', function (e) { e.preventDefault(); }); // משאיר את המקלדת פתוחה
    i.addEventListener('blur', function () { i.value = dashes(i.value.trim()); });
    i.dir = 'ltr'; var wrap = el('span', 'with'); i.replaceWith(wrap); wrap.append(i, dash);
  }
  return lab;
}
/** פסיקים תוך כדי הקלדה, בלי להקפיץ את הסמן */
function liveCommas(i) {
  var after = i.value.slice(i.selectionEnd).replace(/\D/g, '').length, v = commas(i.value), at = v.length;
  if (v === i.value) return;
  while (after && at) if (/\d/.test(v[--at])) after--;
  i.value = v; i.setSelectionRange(at, at);
}
var cur = '', memory = {}, batch = null, warned = false;
Object.keys(FORMS).forEach(function (k) {
  $('picks').append(act(FORMS[k].title, function () { memory = {}; batch = null; if (ownerReady()) openFill(k); else { openSettings(); $('setMsg').textContent = 'לפני החוזה הראשון צריך למלא את הפרטים שלך, פעם אחת.'; } }, 'pick'));
});
function inp(k) { return document.querySelector('#inputs [data-k="' + k + '"]'); }
function openFill(k) {
  var now = new Date(), box = $('inputs'); cur = k; warned = false; box.textContent = ''; $('fillMsg').textContent = ''; $('fillH').textContent = FORMS[k].title; $('make').textContent = 'הכנת החוזה לשליחה';
  FORMS[k].groups.forEach(function (g) {
    box.append(el('h2', '', g[0]));
    g[1].forEach(function (f) {
      var v = memory[f.k] || (!f.now ? '' : f.type === 'time' ? two(now.getHours()) + ':' + two(now.getMinutes()) : now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()));
      var lab = field(f, v), i = lab.querySelector('input,textarea'); box.append(lab);
      i.addEventListener('input', function () { i.dataset.mine = i.value ? '1' : ''; warned = false; $('make').textContent = 'הכנת החוזה לשליחה'; auto(f.k); });
    });
  });
  if (memory.price) auto('price'); if (memory.buyer) auto('buyer');
  view('fill');
}
/** ממלא לבד מה שנגזר מפרט אחר, כל עוד לא שינו אותו ידנית */
function auto(k) {
  function set(t, v) { var i = inp(t); if (i && !i.dataset.mine) i.value = v; }
  if (k === 'price' || k === 'fee') { var n = digits(inp('price').value); set('words', n ? words(n) + ' שקלים חדשים' : '');
    set('total', n ? commas(String(n + (inp('fee') ? digits(inp('fee').value) : 0))) : ''); }
  if (k === 'buyer') set('transferTo', inp('buyer').value);
}
$('form').addEventListener('submit', function (e) {
  e.preventDefault();
  var v = {}, raw = {}, empty = [], m = $('fillMsg'); m.textContent = '';
  FORMS[cur].groups.forEach(function (g) {
    g[1].forEach(function (f) {
      var x = inp(f.k).value.trim(); raw[f.k] = x;
      if (!x) { if (!f.opt) empty.push(f.label); return; }
      v[f.k] = clean(f.type === 'date' ? x.split('-').reverse().join('/') : f.type === 'money' && digits(x) ? commas(x) + ' ₪' : f.type === 'area' ? x.replace(/\s*\n+\s*/g, ', ') : x, 400);
    });
  });
  if (!raw.buyer) { m.textContent = 'צריך למלא את שם הקונה.'; inp('buyer').focus(); return; }
  if (empty.length && !warned) { warned = true; m.textContent = 'נשארו ריקים: ' + empty.join(', ') + '. אפשר להשלים, או ללחוץ שוב כדי להמשיך בלעדיהם.'; $('make').textContent = 'להמשיך בכל זאת'; return; }
  var docs = batch ? batch.d.concat(cur) : [cur], f = Object.assign({}, batch ? batch.f : {}, v), id = '';
  if (batch) recs = recs.filter(function (r) { return parseText(r.x).i !== batch.i; }); // המסמך השני מצטרף לאותו קישור
  // רק הפרטים של הסוכנות שמופיעים במסמכים האלה נכנסים לקישור
  OWNER.forEach(function (o) { if (owner[o.k] && (o.k === 'oPhone' || docs.some(function (k) { return CONTRACTS[k].fields.some(function (x) { return x.k === o.k; }); }))) f[o.k] = owner[o.k]; });
  crypto.getRandomValues(new Uint8Array(10)).forEach(function (b) { id += (b % 36).toString(36); });
  batch = { i: id, t: Date.now(), d: docs, f: f, s: docs.indexOf('sale') >= 0 ? owner.sig || '' : '' };
  batch = parseText(packText(batch)); memory = Object.assign({}, memory, raw);
  recs.unshift({ x: packText(batch) });
  if (!saveRecs()) { m.textContent = 'אין מקום לשמור במכשיר. מחקו חוזים ישנים ונסו שוב.'; recs.shift(); return; }
  ready();
});
function ready() {
  var p = batch, A = $('readyActs'), many = p.d.length > 1; A.textContent = '';
  $('readyH').textContent = many ? 'שני החוזים מוכנים' : 'החוזה מוכן';
  $('readyP').textContent = p.d.map(function (k) { return FORMS[k].title; }).join(' + ') + ' עבור ' + p.f.buyer + '. עדיין לא נשלח ללקוח.';
  A.append(link(many ? 'שליחת שניהם בוואטסאפ' : 'שליחה בוואטסאפ', sendUrl(p), 'primary big'));
  if (!many) { var other = cur === 'sale' ? 'disclosure' : 'sale'; A.append(act('הוספת ' + FORMS[other].title + ' עם אותם פרטים', function () { openFill(other); }, 'big')); }
  A.append(act('בדיקה לפני שליחה', function () { openDoc(p); }, 'big'));
  view('ready');
}

// ---- וואטסאפ ----
function waPhone(s) { s = String(s || '').replace(/\D/g, ''); return s.indexOf('00') === 0 ? s.slice(2) : s.indexOf('0') === 0 ? '972' + s.slice(1) : s; }
function wa(phone, txt) { return 'https://wa.me/' + waPhone(phone) + '?text=' + encodeURIComponent(txt); }
function signLink(p) { return BASE + '#c=' + zip(packText(p)); }
function sendUrl(p) { return wa(p.f.phone, 'שלום ' + p.f.buyer + ', ' + (p.d.length > 1 ? 'אלה המסמכים' : 'זה המסמך') + ' לקריאה ולחתימה (' + p.d.map(function (k) { return FORMS[k].title; }).join(', ') + '):\n' + signLink(p)); }
async function copy(txt, btn) {
  var ok = false;
  try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { var t = el('textarea'); t.value = txt; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
  var was = btn.textContent; btn.textContent = ok ? 'הועתק' : 'ההעתקה נכשלה'; setTimeout(function () { btn.textContent = was; }, 1800);
}

// ---- רשימה ----
function show() {
  var L = $('list'); L.textContent = '';
  if (!recs.length) L.append(el('p', 'soft', 'כאן יופיעו החוזים ששלחת ומי כבר חתם.'));
  recs.forEach(function (rec) {
    var p = parseText(rec.x), row = el('div', 'row'), top = el('div', 'top'), info = el('div'), acts = el('div', 'acts');
    info.append(el('b', '', p.f.buyer), el('small', '', p.d.map(function (k) { return FORMS[k].title; }).join(' + ') + (p.f.plate ? ' · ' + nice(p.f.plate) : '')), el('small', '', rec.r ? 'נחתם ' + when(rec.r.t) : 'הוכן ' + when(p.t)));
    top.append(info, el('span', 'st' + (rec.r ? ' signed' : ''), rec.r ? 'נחתם' : 'ממתין')); row.append(top);
    if (rec.r) acts.append(act('פתיחת החוזה החתום', function () { openDoc(p, rec.r); }, 'primary'));
    else acts.append(link('שליחה בוואטסאפ', sendUrl(p), 'primary'), act('צפייה', function () { openDoc(p); }), act('העתקת קישור', function (b) { copy(signLink(p), b); }));
    acts.append(sure('מחיקה', 'למחוק? לחצו שוב', function () { recs.splice(recs.indexOf(rec), 1); saveRecs(); show(); }));
    row.append(acts); L.append(row);
  });
}

// ---- צפייה ושמירת PDF ----
async function savePdf(bytes, name) {
  var file = new File([bytes], name.replace(/[\\\/:*?"<>|]+/g, '-') + '.pdf', { type: 'application/pdf' });
  if (/Android|iPhone|iPad/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  var a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
}
function pdfName(k, p, r) { return docTitle(k, p) + ' - ' + p.f.buyer + (r ? ' - חתום' : ''); }
async function saveButtons(p, r) {
  var out = [];
  for (var k of p.d) { let kk = k, bytes = await makePdf(k, p, r); out.push(act('שמירת ' + FORMS[k].title + ' כ-PDF', function () { savePdf(bytes, pdfName(kk, p, r)); })); }
  return out;
}
async function openDoc(p, r, note, bad) {
  $('docH').textContent = r ? 'נחתם על ידי ' + r.n : 'החוזה של ' + p.f.buyer;
  $('docP').textContent = note || (r ? 'נחתם ' + when(r.t) + '.' : 'כך הלקוח יראה את החוזה. עוד לא נחתם.'); $('docP').className = note ? 'note' + (bad ? ' bad' : '') : '';
  $('docActs').textContent = ''; $('docPages').textContent = 'מכין את המסמך…'; view('doc');
  try {
    var btns = await saveButtons(p, r); $('docPages').textContent = '';
    btns.forEach(function (b, i) { if (r && !i) b.classList.add('primary'); $('docActs').append(b); });
    for (var k of p.d) { $('docPages').append(el('h2', '', nice(docTitle(k, p)))); await renderPdf(await makePdf(k, p, r), $('docPages')); }
  } catch (e) { console.error(e); $('docPages').textContent = 'לא הצלחנו להציג את המסמך. סגרו את האפליקציה ופתחו שוב.'; }
}

// ---- חתימה שחזרה ----
function receive(code) {
  var got = parseReturn(code), txt = packText(got.p), rec = recs.find(function (x) { return parseText(x.x).i === got.p.i; });
  if (!rec) {
    if (!ownerReady()) return openDoc(got.p, got.r, 'החוזה נחתם. כדאי לשמור אותו כ-PDF.'); // נפתח בדפדפן אחר או במכשיר אחר
    recs.unshift({ x: txt, r: got.r }); saveRecs();
    return openDoc(got.p, got.r, 'החוזה המקורי לא שמור במכשיר הזה, ולכן אי אפשר להשוות אוטומטית. ודאו שהפרטים והסכומים הם מה ששלחתם.', true);
  }
  if (rec.x !== txt) return openDoc(got.p, got.r, 'שימו לב: הפרטים בחוזה שחזר שונים ממה ששלחתם. החוזה לא סומן כנחתם.', true);
  if (!rec.r) { rec.r = got.r; saveRecs(); }
  openDoc(got.p, rec.r, 'החתימה נקלטה. פרטי החוזה זהים למה ששלחת.');
}
$('pasteGo').addEventListener('click', function () {
  var m = /#([rs])=([\w-]+)/.exec($('paste').value); $('pasteMsg').textContent = '';
  try { if (!m) throw 0; if (m[1] === 'r') receive(m[2]); else importSettings(m[2]); $('paste').value = ''; } catch (e) { $('pasteMsg').textContent = 'לא מצאנו כאן קישור תקין. העתיקו את כל ההודעה מהלקוח.'; }
});

// ---- הגדרות ----
var draftSig = '';
function openSettings(values) {
  var v = Object.assign({}, owner, values && !values.type ? values : {}); draftSig = v.sig || ''; $('setMsg').textContent = ''; $('setInputs').textContent = '';
  OWNER.forEach(function (f) { $('setInputs').append(field(f, v[f.k])); }); paintSig(); view('settings');
}
function paintSig() { $('ownSig').textContent = ''; if (draftSig) $('ownSig').append(sigSvg(draftSig)); else $('ownSig').append(el('p', 'soft', 'תשובץ בהסכם מכירת הרכב. בלעדיה מקום המוכר יישאר ריק.')); $('sigBtn').textContent = draftSig ? 'החלפת החתימה' : 'הוספת החתימה שלי'; }
function importSettings(code) {
  var a = unzip(code).split(SEP), v = {}; OWNER.forEach(function (f, i) { var x = clean(a[i]); if (x) v[f.k] = x; });
  openSettings(v); $('setMsg').textContent = 'הפרטים מולאו מהקישור. בדקו אותם, השלימו מה שחסר ולחצו שמירה.';
}
$('sigBtn').addEventListener('click', function () { openPad(function (s) { draftSig = s; paintSig(); }); });
$('setForm').addEventListener('submit', function (e) {
  e.preventDefault(); var v = {}, miss = null;
  OWNER.forEach(function (f) { var i = document.querySelector('#setInputs [data-k="' + f.k + '"]'); v[f.k] = clean(i.value); if (f.must && !v[f.k] && !miss) miss = i; });
  if (miss) { $('setMsg').textContent = 'חסר: ' + miss.parentNode.firstChild.textContent; miss.focus(); return; }
  if (!/^\d{9,15}$/.test(waPhone(v.oPhone))) { $('setMsg').textContent = 'מספר הטלפון לא נראה תקין.'; return; }
  v.sig = draftSig; if (!DB.set('owner', v)) { $('setMsg').textContent = 'הדפדפן לא מאפשר שמירה. צאו ממצב גלישה פרטית ונסו שוב.'; return; }
  owner = v; view('home');
});

// ---- לוח חתימה ----
var strokes = [], line = null, onSig = null, pad = $('pad'), g = pad.getContext('2d');
function openPad(cb) { onSig = cb; $('padMsg').textContent = ''; $('padDlg').showModal(); resetPad(); }
function resetPad() { strokes = []; line = null; pad.width = pad.clientWidth * 2; pad.height = pad.clientHeight * 2; g.setTransform(2, 0, 0, 2, 0, 0); g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#12306b'; }
function pt(e) { var r = pad.getBoundingClientRect(); return [e.clientX - r.left - 2, e.clientY - r.top - 2]; }
function ink(p) { var a = line[line.length - 1]; line.push(p); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(p[0], p[1]); g.stroke(); }
pad.addEventListener('pointerdown', function (e) { if (line) return; e.preventDefault(); $('padMsg').textContent = ''; pad.setPointerCapture(e.pointerId); line = [pt(e)]; strokes.push(line); });
pad.addEventListener('pointermove', function (e) { if (!line) return; var all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (all.length ? all : [e]).forEach(function (v) { ink(pt(v)); }); });
['pointerup', 'pointercancel'].forEach(function (n) { pad.addEventListener(n, function () { if (line && line.length === 1) ink([line[0][0] + 0.5, line[0][1]]); line = null; }); });
$('padClear').addEventListener('click', resetPad);
$('padX').addEventListener('click', function () { $('padDlg').close(); });
$('padOk').addEventListener('click', function () { var s = packSig(strokes); if (!s) { $('padMsg').textContent = 'חתמו בתוך המסגרת.'; return; } $('padDlg').close(); onSig(s); });

// ---- הלקוח ----
var spots = [], sig = '', deal = null;
function left() { return spots.filter(function (s) { return !s.done; }); }
function bar() { var n = left().length; $('next').textContent = n === 0 ? 'סיום ושליחה' : n === 1 ? 'למקום החתימה' : 'למקום החתימה הבא (נשארו ' + n + ')'; }
function stamp(s) { s.done = true; s.el.className = 'sig done'; s.el.textContent = ''; s.el.setAttribute('aria-label', 'נחתם. לחצו לשינוי החתימה'); s.el.append(sigSvg(sig)); }
async function openSign(p) {
  deal = p; $('hello').textContent = 'שלום ' + p.f.buyer + ', קראו את המסמכים ולחצו על החלון הירוק כדי לחתום.'; $('name').value = p.f.buyer; $('next').disabled = true; $('next').textContent = 'טוען…'; view('sign');
  for (var k of p.d) {
    if (p.d.length > 1) $('pages').append(el('h2', '', nice(docTitle(k, p))));
    var pages = await renderPdf(await makePdf(k, p), $('pages'));
    CONTRACTS[k].fields.forEach(function (f) {
      if (f.s !== 'client') return;
      var s = { el: el('button', 'sig', 'לחצו לחתימה'), done: false }; placeBox(s.el, pages[f.p].vp, f); pages[f.p].el.append(s.el); spots.push(s);
      s.el.addEventListener('click', function () {
        if (sig && !s.done) { stamp(s); bar(); return; }
        openPad(function (x) { sig = x; spots.forEach(function (o) { if (o.done || o === s) stamp(o); }); bar(); });
      });
    });
  }
  $('next').disabled = false; bar();
}
$('next').addEventListener('click', function () { var n = left()[0]; if (n) { n.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); n.el.focus({ preventScroll: true }); } else $('endDlg').showModal(); });
$('ok').addEventListener('change', function () { $('endMsg').textContent = ''; });
$('endX').addEventListener('click', function () { $('endDlg').close(); });
$('send').addEventListener('click', function () {
  var n = clean($('name').value, 80);
  if (!n) { $('endMsg').textContent = 'צריך למלא שם מלא.'; return; }
  if (!$('ok').checked) { $('endMsg').textContent = 'סמנו שקראתם את המסמכים ואתם מסכימים.'; return; }
  var ua = navigator.userAgent, r = { n: n, t: Date.now(), g: sig, u: (/iPhone|iPad|Android|Windows|Macintosh|Linux/.exec(ua) || ['?'])[0] + ', ' + (/Edg|SamsungBrowser|CriOS|Chrome|Firefox|Safari/.exec(ua) || ['?'])[0] };
  var url = wa(deal.f.oPhone, 'חתמתי על ' + deal.d.map(function (k) { return FORMS[k].title; }).join(' ועל ') + '. לפתיחת החוזה החתום:\n' + BASE + '#r=' + packReturn(deal, r));
  $('endDlg').close();
  state('נשאר רק לשלוח', 'בוואטסאפ שנפתח לחצו על כפתור השליחה. רק אז החתימה מגיעה לסוכנות.', [link('פתיחת וואטסאפ שוב', url, 'primary big')]);
  saveButtons(deal, r).then(function (b) { b.forEach(function (x) { x.classList.add('big'); $('stActs').append(x); }); });
  window.open(url, '_blank', 'noopener');
});

// ---- פתיחה ----
window.addEventListener('hashchange', function () { if (location.hash.length > 1) location.reload(); });
(function () {
  var m = /^#([crs])=([\w-]+)/.exec(location.hash);
  if (!m) { view('home'); return; }
  try {
    if (m[1] === 'c') { openSign(parseText(unzip(m[2]))).catch(function (e) { console.error(e); state('לא הצלחנו לפתוח את המסמך', 'נסו לפתוח את הקישור בדפדפן Chrome או Safari מעודכן.'); }); return; }
    if (m[1] === 'r') receive(m[2]); else importSettings(m[2]);
    history.replaceState(null, '', BASE);
  } catch (e) { state('הקישור לא שלם', 'כנראה חלק מהקישור נחתך. בקשו שישלחו אותו שוב, ולחצו עליו ישירות מההודעה.'); }
})();
