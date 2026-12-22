// השאלון של כל חוזה. k תואם ל-data-k בקובץ החוזה. אותו k בשני החוזים = אותו פרט.
var FORMS = {
  sale: { title: 'הסכם מכירת רכב', groups: [
    ['הרכב', [
      { k: 'date', label: 'תאריך', type: 'date', now: 1 }, { k: 'plate', label: 'מספר רישוי', type: 'plate' }, { k: 'model', label: 'דגם הרכב' },
      { k: 'road', label: 'מועד עלייה לכביש', hint: 'למשל 03/2021' }, { k: 'km', label: 'ק"מ', type: 'num' }, { k: 'owners', label: 'בעלים קודמים', type: 'num' },
      { k: 'origin', label: 'מקור הרכב', hint: 'למשל ליסינג' }]],
    ['הקונה', [
      { k: 'buyer', label: 'שם הקונה' }, { k: 'buyerId', label: 'ת"ז', type: 'num' }, { k: 'address', label: 'כתובת' }, { k: 'phone', label: 'טלפון לוואטסאפ', type: 'tel', opt: 1 }]],
    ['התשלום', [
      { k: 'price', label: 'סכום הרכב בש"ח', type: 'money' }, { k: 'words', label: 'ובמילים' }, { k: 'fee', label: 'העברת בעלות בש"ח (ריק = על חשבון הסוכנות)', type: 'money', opt: 1 }, { k: 'total', label: 'סה"כ ישלם הקונה', type: 'money' }, { k: 'advance', label: 'מקדמה בש"ח', type: 'money' }]],
    ['העברה והצהרה', [
      { k: 'transferTo', label: 'הבעלות תעבור על שם' }, { k: 'fromDate', label: 'אחריות הקונה מתאריך', type: 'date', now: 1 }, { k: 'fromTime', label: 'שעה', type: 'time', now: 1 }]]
  ] },
  disclosure: { title: 'טופס גילוי נאות', groups: [
    ['הרכב', [
      { k: 'date', label: 'תאריך', type: 'date', now: 1 }, { k: 'plate', label: 'מספר רכב', type: 'plate' }, { k: 'owners', label: 'מספר הבעלים הקודמים', type: 'num' }, { k: 'km', label: 'מספר הקילומטרים', type: 'num' },
      { k: 'condition', label: 'מצב טכני ורשימת ליקויים מהותיים', type: 'area' }, { k: 'checkDate', label: 'טופס בדיקת הרכב מיום', type: 'date' }]],
    ['בעל הרכב, אם ידוע', [
      { k: 'holder', label: 'שם פרטי ומשפחה או תאגיד', opt: 1 }, { k: 'holderId', label: 'ת"ז או ח.פ', type: 'num', opt: 1 }]],
    ['חברת ליסינג, אם הייתה', [
      { k: 'leasing', label: 'שם חברת החכר או הליסינג', opt: 1 }, { k: 'leasingId', label: 'ח.פ', type: 'num', opt: 1 }]],
    ['העסקה והקונה', [
      { k: 'price', label: 'סכום העסקה בש"ח', type: 'money' }, { k: 'buyer', label: 'שם הקונה' }, { k: 'buyerId', label: 'ת"ז', type: 'num' }, { k: 'phone', label: 'טלפון לוואטסאפ', type: 'tel', opt: 1 }]]
  ] }
};
/** פרטי הסוכנות. נשמרים במכשיר של בעל הסוכנות בלבד, ולעולם לא בקוד. */
var OWNER = [
  { k: 'oPhone', label: 'הטלפון שלך לוואטסאפ (לשם חוזרת החתימה)', type: 'tel', must: 1 }, { k: 'oName', label: 'שם מלא', must: 1 }, { k: 'oId', label: 'ת"ז / עוסק מורשה', type: 'num', must: 1 },
  { k: 'oBiz', label: 'כתובת העסק' }, { k: 'oHome', label: 'הכתובת בטופס גילוי נאות' },
  { k: 'oBank', label: 'בנק' }, { k: 'oBranch', label: 'סניף', type: 'num' }, { k: 'oAcc', label: 'מספר חשבון', type: 'num' }
];
function digits(s) { s = String(s).replace(/[,\s₪]/g, ''); return /^\d{1,9}$/.test(s) ? Number(s) : 0; }
/** מוסיף מקפים למספר רכב שהוקלד בספרות בלבד. מקפים שהוקלדו ידנית לא משתנים. */
function dashes(s) { return s.replace(/^(\d{2})(\d{3})(\d{2})$/, '$1-$2-$3').replace(/^(\d{3})(\d{2})(\d{3})$/, '$1-$2-$3'); }
function commas(s) { var n = digits(s); return n ? String(n).replace(/\B(?=(\d{3})+$)/g, ',') : s; }
/** מספר במילים, בלשון זכר (שקלים) */
function words(n) {
  var U = ['', 'אחד', 'שניים', 'שלושה', 'ארבעה', 'חמישה', 'שישה', 'שבעה', 'שמונה', 'תשעה', 'עשרה'];
  var T = ['', '', 'עשרים', 'שלושים', 'ארבעים', 'חמישים', 'שישים', 'שבעים', 'שמונים', 'תשעים'];
  var H = ['', 'מאה', 'מאתיים', 'שלוש מאות', 'ארבע מאות', 'חמש מאות', 'שש מאות', 'שבע מאות', 'שמונה מאות', 'תשע מאות'];
  var K = ['', 'אלף', 'אלפיים', 'שלושת אלפים', 'ארבעת אלפים', 'חמשת אלפים', 'ששת אלפים', 'שבעת אלפים', 'שמונת אלפים', 'תשעת אלפים', 'עשרת אלפים'];
  function small(x) {
    var p = [], r = x % 100;
    if (x >= 100) p.push(H[Math.floor(x / 100)]);
    if (r > 10 && r < 20) p.push((r === 12 ? 'שנים' : U[r - 10]) + ' עשר');
    else if (r === 10) p.push(U[10]);
    else { if (r >= 20) p.push(T[Math.floor(r / 10)]); if (r % 10) p.push(U[r % 10]); }
    return p;
  }
  function join(p) { return p.map(function (w, i) { return i && i === p.length - 1 ? 'ו' + w : w; }).join(' '); }
  var out = [], m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000;
  if (m) out.push(m === 1 ? 'מיליון' : m === 2 ? 'שני מיליון' : join(small(m)) + ' מיליון');
  if (k) out.push(k <= 10 ? K[k] : join(small(k)) + ' אלף');
  return join(out.concat(small(n % 1000)));
}
