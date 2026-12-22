const fs = require('fs'), http = require('http'), path = require('path'), { chromium } = require('playwright'), { PDFDocument } = require('pdf-lib');
process.chdir(path.join(__dirname, '..')); const S = 'test/out/'; fs.mkdirSync(S, { recursive: true });
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', webmanifest: 'application/json', png: 'image/png', woff2: 'font/woff2' }, seen = [];
const srv = http.createServer((q, r) => { seen.push(q.url); const u = q.url.replace(/\?v=\d+$/, ''), f = u === '/app/' ? 'index.html' : u.replace('/app/', ''); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', types[f.split('.').pop()] || 'text/plain'); r.end(fs.readFileSync(f)); }).listen(8124);
const U = 'http://localhost:8124/app/', check = (l, c) => { console.log(c ? 'PASS' : 'FAIL', l); if (!c) process.exitCode = 1; };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' }), errs = [];
  const phone = async () => { const c = await br.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, acceptDownloads: true }); await c.route('https://wa.me/**', r => r.fulfill({ body: 'wa' })); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); return p; };
  const scribble = async p => { const b = await p.locator('#pad').boundingBox(); for (const o of [0, 90]) { await p.mouse.move(b.x + 40 + o, b.y + 120); await p.mouse.down(); for (let i = 0; i < 60; i++) await p.mouse.move(b.x + 40 + o + i * 3, b.y + 110 + Math.sin(i / 4 + o) * 45 * (1 - i / 90)); await p.mouse.up(); } };
  const linkIn = u => /http\S+/.exec(decodeURIComponent(u.split('text=')[1]))[0];
  const ow = await phone(); await ow.goto(U); await ow.screenshot({ path: S + 'o1.png' });
  // הגדרה ראשונה מקישור
  const setup = await ow.evaluate(() => '#s=' + zip(['', 'ישראל ישראלי', '000000018', 'רחוב העסק 1, אילת', 'רחוב הבית 2 דירה 3', 'בנק לדוגמה', '99', '123456'].join(SEP)));
  await ow.goto(U + setup); await ow.waitForSelector('#settings:not([hidden])'); check('setup link prefills and leaves address bar', await ow.inputValue('#setInputs [data-k=oAcc]') === '123456' && !ow.url().includes('#'));
  const small = p => p.evaluate(() => [...document.querySelectorAll('input,textarea')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16).length);
  check('no iphone zoom: settings fields', await small(ow) === 0);
  await ow.tap('#setForm .primary'); check('owner phone required', (await ow.textContent('#setMsg')).includes('חסר'));
  await ow.fill('#setInputs [data-k=oPhone]', '050-1111111'); await ow.tap('#sigBtn'); await scribble(ow); await ow.tap('#padOk'); await ow.screenshot({ path: S + 'o2.png', fullPage: true }); await ow.tap('#setForm .primary');
  await ow.tap('.pick >> nth=0'); await ow.tap('#make'); check('buyer required', (await ow.textContent('#fillMsg')).includes('שם הקונה'));
  const set = (k, v) => ow.fill(`#inputs [data-k="${k}"]`, v), val = k => ow.inputValue(`#inputs [data-k="${k}"]`);
  for (const [k, v] of Object.entries({ plate: '000-00-000', model: 'יונדאי i20 אוטומט', road: '03/2021', km: '84500', owners: '2', origin: 'ליסינג', buyer: 'דנה כהן', buyerId: '000000000', address: 'רחוב הדוגמה 1, אילת', phone: '050-0000000', price: '62500' })) await set(k, v);
  await set('plate', ''); await ow.tap('#inputs [data-k=plate]'); await ow.keyboard.type('1234567'); await ow.tap('#inputs [data-k=model]'); const p7 = await val('plate');
  await set('plate', '12345678'); await ow.locator('[data-k=plate]').blur(); const p8 = await val('plate');
  await set('plate', ''); await ow.tap('#inputs [data-k=plate]'); await ow.keyboard.type('12'); await ow.tap('.dash'); await ow.keyboard.type('3456'); await ow.locator('[data-k=plate]').scrollIntoViewIfNeeded(); await ow.screenshot({ path: S + 'plate.png' }); await ow.locator('[data-k=plate]').blur();
  check('plate dashes: auto and by button', p7 === '12-345-67' && p8 === '123-45-678' && await val('plate') === '12-3456'); await set('plate', '000-00-000');
  await set('km', ''); await ow.tap('#inputs [data-k=km]'); await ow.keyboard.type('125000'); const k6 = await val('km'); await ow.evaluate(() => document.activeElement.setSelectionRange(1, 1)); await ow.keyboard.type('9'); const pos = await ow.evaluate(() => document.activeElement.selectionStart);
  if (pos !== 3) console.log('km', k6, await val('km'), pos);
  check('km commas while typing, cursor stays', k6 === '125,000' && await val('km') === '1,925,000' && pos === 3); await set('km', '84500');
  await ow.locator('[data-k=price]').blur(); check('no fee: total is the price, transfer name filled', await val('words') === 'שישים ושניים אלף וחמש מאות שקלים חדשים' && await val('fee') === '' && await val('total') === '62,500' && await val('transferTo') === 'דנה כהן');
  await set('fee', '250'); check('fee added to total', await val('total') === '62,750'); await set('fee', '');
  await ow.tap('#make'); check('no iphone zoom: contract fields', await small(ow) === 0); check('empty fields warned', (await ow.textContent('#fillMsg')).includes('מקדמה')); check('empty fee not flagged', !(await ow.textContent('#fillMsg')).includes('העברת בעלות')); await set('advance', '5000'); await ow.tap('#make'); await ow.waitForSelector('h1:text("החוזה מוכן")');
  const one = linkIn(await ow.locator('#ready a').first().getAttribute('href'));
  await ow.tap('button:text("הוספת טופס")'); check('details carried over', await val('buyer') === 'דנה כהן' && await val('price') === '62,500');
  await set('condition', 'שריטה בפגוש אחורי\nמזגן תקין\nצמיגים קדמיים שחוקים כ-60%, מומלץ להחליף'); await set('checkDate', '2026-12-20'); await ow.tap('#make'); await ow.waitForSelector('h1:text("שני החוזים מוכנים")'); await ow.screenshot({ path: S + 'o3.png' });
  const wa1 = await ow.locator('#ready a').first().getAttribute('href'), url = linkIn(wa1); check('whatsapp to client', wa1.startsWith('https://wa.me/972500000000?')); console.log('link length: sale', one.length, 'both', url.length);
  await ow.tap('#back'); check('second document merged into one record', await ow.locator('.row').count() === 1);
  // הלקוח
  const cl = await phone(); await cl.goto(url); await cl.waitForFunction(() => document.querySelectorAll('.sig').length === 3 && !document.getElementById('next').disabled); await cl.tap('#next'); await cl.waitForTimeout(900); await cl.screenshot({ path: S + 'c1.png' });
  await cl.locator('.sig').first().tap(); await cl.tap('#padOk'); check('empty signature rejected', (await cl.textContent('#padMsg')).length > 0); await scribble(cl); await cl.screenshot({ path: S + 'c2.png' }); await cl.tap('#padOk');
  for (let i = 1; i < 3; i++) { await cl.tap('#next'); await cl.waitForTimeout(700); await cl.locator('.sig').nth(i).tap(); } await cl.screenshot({ path: S + 'c3.png' });
  await cl.tap('#next'); await cl.tap('#send'); check('no iphone zoom: client fields', await small(cl) === 0); check('consent required', (await cl.textContent('#endMsg')).includes('סמנו')); await cl.tap('#ok'); await cl.screenshot({ path: S + 'c4.png' });
  const pop = cl.context().waitForEvent('page'); await cl.tap('#send'); await pop; const wa2 = await cl.locator('#stActs a').getAttribute('href'), back = linkIn(wa2); check('signature returns to owner whatsapp', wa2.startsWith('https://wa.me/972501111111?')); console.log('return length', back.length);
  await cl.waitForSelector('#stActs button >> nth=1'); await cl.screenshot({ path: S + 'c5.png' });
  // חזרה לבעל הסוכנות
  await ow.goto(back); await ow.waitForSelector('#docPages canvas >> nth=4'); check('matches what was sent', (await ow.textContent('#docP')).includes('זהים')); await ow.screenshot({ path: S + 'o4.png' });
  for (const i of [0, 1]) { const d = ow.waitForEvent('download'); await ow.locator('#docActs button').nth(i).tap(); await (await d).saveAs(S + `signed${i}.pdf`); }
  check('signed pdfs with certificate', (await PDFDocument.load(fs.readFileSync(S + 'signed0.pdf'))).getPageCount() === 3 && (await PDFDocument.load(fs.readFileSync(S + 'signed1.pdf'))).getPageCount() === 2);
  await ow.tap('#back'); check('listed as signed', await ow.locator('.st.signed').count() === 1); await ow.screenshot({ path: S + 'o5.png' });
  // לקוח ששינה את המחיר בקישור
  const forged = await ow.evaluate(b => { const g = parseReturn(b.split('#r=')[1]); g.p.f.price = '1 ₪'; return packReturn(g.p, g.r); }, back);
  await ow.evaluate(() => { recs[0].r = null; delete recs[0].r; saveRecs(); }); await ow.goto(U + '#r=' + forged); await ow.waitForSelector('#docP.bad'); await ow.tap('#back'); check('changed details flagged and not marked signed', await ow.locator('.st.signed').count() === 0);
  await ow.fill('#paste', 'חתמתי:\n' + back); await ow.tap('#pasteGo'); await ow.waitForSelector('#docP:text("זהים")'); check('paste import', true);
  const cmp = await ow.evaluate(async () => {
    const mk = v => ({ v, i: 'abcdefgh12', t: 1, d: ['sale'], s: '', f: { buyer: 'א', price: '62,500 ₪', total: '62,750 ₪' } }), b64 = async p => { const b = await makePdf('sale', p); let s = ''; b.forEach(x => s += String.fromCharCode(x)); return btoa(s); };
    const old = mk(1), f = mk(2); f.f.fee = '250 ₪';
    return { round: packText(parseText(packText(old))) === packText(old), old: await b64(old), fee: await b64(f), none: await b64(mk(2)) };
  }); for (const k of ['old', 'fee', 'none']) fs.writeFileSync(S + `fee-${k}.pdf`, Buffer.from(cmp[k], 'base64'));
  check('links sent before still say 250', cmp.round);
  const ot = await phone(); await ot.goto(back); await ot.waitForSelector('#docPages canvas'); check('opens on another device', true);
  await ot.goto('about:blank'); await ot.goto(url.slice(0, -40)); await ot.waitForSelector('h1:text("הקישור לא שלם")'); check('cut link explained', true);
  check('nothing private reaches the server', !seen.some(u => /#|\?(?!v=\d+$)|%D7/.test(u)));
  check('no page errors ' + errs.join('|'), !errs.length); await br.close(); srv.close();
})().catch(e => { console.log('CRASH', e); process.exit(1); });
