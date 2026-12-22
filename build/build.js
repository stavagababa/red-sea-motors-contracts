// מפיק contracts.js (חוזים ריקים כ-PDF, מיקומי השדות ואותיות לכתיבה) ומעתיק את הספריות והגופנים.
const fs = require('fs'), path = require('path'), opentype = require('opentype.js'), { chromium } = require('playwright');
process.chdir(path.join(__dirname, '..'));
const rd = f => fs.readFileSync(f, 'utf8'), b64 = f => fs.readFileSync(f).toString('base64'), nm = 'node_modules/';
const strip = s => s.replace(/\/\/# sourceMappingURL.*$/m, '');
fs.writeFileSync('lib/pdf-lib.js', strip(rd(nm + 'pdf-lib/dist/pdf-lib.min.js')));
fs.writeFileSync('lib/pdf.js', strip(rd(nm + 'pdfjs-dist/build/pdf.min.js')));
fs.writeFileSync('lib/pdf.worker.js', strip(rd(nm + 'pdfjs-dist/build/pdf.worker.min.js')));
fs.writeFileSync('lib/fflate.js', strip(rd(nm + 'fflate/umd/index.js')));
for (const s of ['hebrew', 'latin']) for (const w of [400, 700]) fs.copyFileSync(`${nm}@fontsource/heebo/files/heebo-${s}-${w}-normal.woff2`, `fonts/heebo-${s}-${w}.woff2`);

const font = s => { const b = fs.readFileSync(`${nm}@fontsource/heebo/files/heebo-${s}-400-normal.woff`); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const fonts = [font('latin'), font('hebrew')], glyphs = {};
let chars = '\u05f3\u05f4–—’”·₪€'; for (let i = 32; i < 127; i++) chars += String.fromCharCode(i); for (let i = 0x5d0; i <= 0x5ea; i++) chars += String.fromCharCode(i);
for (const ch of chars) {
  const f = fonts.find(f => f.charToGlyphIndex(ch) > 0); if (!f) continue;
  const g = f.charToGlyph(ch); glyphs[ch] = [Math.round(g.advanceWidth * 1000 / f.unitsPerEm), g.getPath(0, 0, 1000).toPathData(0)];
}
const david = ['hebrew', 'latin'].map(s => [400, 700].map(w => `@font-face{font-family:"David Libre";font-weight:${w};src:url(data:font/woff2;base64,${b64(`${nm}@fontsource/david-libre/files/david-libre-${s}-${w}-normal.woff2`)});unicode-range:${s === 'hebrew' ? 'U+590-5FF,U+20AA' : 'U+0-2FF,U+2000-20A9'}}`).join('')).join('');
async function contract(page, name) {
  await page.setContent(`<html lang="he" dir="rtl"><style>${david}${rd('build/contracts/style.css')}</style><body>${rd(`build/contracts/${name}.html`)}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  const { fields, over } = await page.evaluate(() => {
    const fields = [], sheets = [...document.querySelectorAll('.sheet')], r = n => Math.round(n * 75) / 100;
    sheets.forEach((s, p) => {
      const o = s.getBoundingClientRect();
      s.querySelectorAll('[data-k],[data-s]').forEach(e => {
        const b = e.getBoundingClientRect();
        fields.push({ k: e.dataset.k, s: e.dataset.s, multi: e.classList.contains('multi') || undefined, p, x: r(b.left - o.left), y: r(297 / 25.4 * 96 - (b.bottom - o.top)), w: r(b.width), h: r(b.height) });
      });
    });
    return { fields, over: sheets.some(s => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) };
  });
  if (over) throw new Error(name + ': התוכן גולש מהעמוד');
  const thin = fields.find(f => f.w < 54); if (thin) throw new Error(name + ': שדה צר מדי ' + (thin.k || thin.s));
  return { fields, pdf: (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('base64') };
}
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' }), page = await br.newPage();
  const out = { sale: await contract(page, 'sale'), disclosure: await contract(page, 'disclosure') };
  fs.writeFileSync('contracts.js', '// נוצר אוטומטית על ידי npm run build\nvar CONTRACTS = ' + JSON.stringify(out) + ';\nvar GLYPHS = ' + JSON.stringify(glyphs) + ';\n');
  for (const n of [180, 192, 512]) {
    await page.setViewportSize({ width: n, height: n });
    await page.setContent(`<body style="margin:0;background:#0f5937"><svg viewBox="0 0 100 100" width="${n}" height="${n}"><path d="M31 21h27l13 13v45H31z" fill="#fff"/><path d="M58 21v13h13" fill="#cfe5d8"/><path d="M38 43h26M38 51h26" stroke="#b9c6bf" stroke-width="3"/><path d="M37 68c5-12 9-12 9-3s4 5 7-1 4 3 7 1 3-2 5-2" fill="none" stroke="#b8892b" stroke-width="3.6" stroke-linecap="round"/></svg>`);
    await page.screenshot({ path: `icon-${n}.png` });
  }
  await br.close(); console.log('built', fs.statSync('contracts.js').size);
})();
