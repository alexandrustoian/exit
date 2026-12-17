import { compute, day, key, daysInMonth, isWeekend, holidayName, legalHolidays } from './calc.js';

const $ = (id) => document.getElementById(id);
const STORE = 'exit-calculator-v1';

const lei = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num1 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 1 });
const monthName = (y, m) => new Date(y, m, 1).toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
const shortDate = (dt) => dt.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });
const plural = (n, one, many) => `${num1.format(n)} ${n === 1 ? one : many}`;

const parseDate = (v) => {
  if (!v) return null;
  const [y, m, d] = v.split('-').map(Number);
  return y && m && d ? day(y, m - 1, d) : null;
};
const toNum = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(',', '.')));

// ---------- Stare ----------
const state = { leaveMode: 'calc', salaryType: 'net', unpaid: new Set() };

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!s) return false;
    for (const id of ['net', 'payday', 'dependents', 'kids', 'end', 'start', 'annual', 'taken', 'carry', 'remaining']) if (s[id] != null) $(id).value = s[id];
    $('prevUnpaid').checked = !!s.prevUnpaid;
    $('under26').checked = !!s.under26;
    if (['same', 'next', 'period'].includes(s.paymonth)) $('paymonth').value = s.paymonth;
    state.salaryType = s.salaryType === 'gross' ? 'gross' : 'net';
    state.leaveMode = s.leaveMode === 'direct' ? 'direct' : 'calc';
    state.unpaid = new Set(s.unpaid || []);
    return true;
  } catch { return false; }
}
function save() {
  try {
    const s = { leaveMode: state.leaveMode, salaryType: state.salaryType, unpaid: [...state.unpaid], prevUnpaid: $('prevUnpaid').checked, under26: $('under26').checked, paymonth: $('paymonth').value };
    for (const id of ['net', 'payday', 'dependents', 'kids', 'end', 'start', 'annual', 'taken', 'carry', 'remaining']) s[id] = $(id).value;
    localStorage.setItem(STORE, JSON.stringify(s));
  } catch { /* stocarea poate lipsi (mod privat) */ }
}

// ---------- Calendar ----------
function renderCalendar(end, start) {
  const cal = $('cal');
  cal.innerHTML = '';
  ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].forEach((d) => {
    const el = document.createElement('div');
    el.className = 'dow'; el.textContent = d; cal.append(el);
  });
  if (!end) {
    $('cal-title').textContent = 'Alege data plecării';
    $('cal-sub').textContent = '';
    const p = document.createElement('div');
    p.className = 'cal-empty'; p.textContent = 'Calendarul apare după ce alegi ultima zi de contract.';
    cal.append(p);
    $('holiday-list').innerHTML = '';
    return;
  }
  const y = end.getFullYear(), m = end.getMonth();
  $('cal-title').textContent = monthName(y, m);
  const offset = (new Date(y, m, 1).getDay() + 6) % 7; // luni = 0
  for (let i = 0; i < offset; i++) { const e = document.createElement('div'); e.className = 'empty'; cal.append(e); }

  const prefix = `${y}-${String(m + 1).padStart(2, '0')}-`;
  // păstrăm doar zilele neplătite din luna curentă și din perioada lucrată
  for (const k of [...state.unpaid]) {
    const dt = parseDate(k);
    if (!k.startsWith(prefix) || dt > end || (start && dt < start)) state.unpaid.delete(k);
  }

  for (let d = 1; d <= daysInMonth(y, m); d++) {
    const dt = day(y, m, d), k = key(dt);
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = d;
    const hol = holidayName(dt);
    const outside = dt > end || (start && dt < start);
    let label = shortDate(dt);
    if (outside) { b.className = 'weekend'; b.disabled = true; label += ', în afara contractului'; }
    else if (hol) { b.className = 'holiday'; b.disabled = true; b.title = hol; label += `, sărbătoare legală: ${hol}`; }
    else if (isWeekend(dt)) { b.className = 'weekend'; b.disabled = true; label += ', weekend'; }
    else if (state.unpaid.has(k)) { b.className = 'unpaid'; b.setAttribute('aria-pressed', 'true'); label += ', zi liberă neplătită'; }
    else { b.className = 'worked'; b.setAttribute('aria-pressed', 'false'); label += ', zi lucrată'; }
    if (+dt === +end) { b.classList.add('end'); label += ', ultima zi'; }
    b.setAttribute('aria-label', label);
    if (!b.disabled) {
      b.addEventListener('click', () => {
        state.unpaid.has(k) ? state.unpaid.delete(k) : state.unpaid.add(k);
        update();
        cal.querySelector(`[data-k="${k}"]`)?.focus();
      });
      b.dataset.k = k;
    }
    cal.append(b);
  }

  // sărbătorile legale din luna asta
  const list = $('holiday-list');
  list.innerHTML = '';
  for (const [k, name] of legalHolidays(y)) {
    if (!k.startsWith(prefix)) continue;
    const dt = parseDate(k);
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = shortDate(dt);
    li.append(b, `${name}${isWeekend(dt) ? ' (pică în weekend)' : ''}`);
    list.append(li);
  }
}

// zile de luni până vineri din luna datei și sărbătorile legale care pică în ele
function weekdayCount(dt) {
  let n = 0;
  for (let d = 1; d <= daysInMonth(dt.getFullYear(), dt.getMonth()); d++) if (!isWeekend(day(dt.getFullYear(), dt.getMonth(), d))) n++;
  return n;
}
function holidaysOnWeekdays(dt) {
  const out = [];
  for (let d = 1; d <= daysInMonth(dt.getFullYear(), dt.getMonth()); d++) {
    const x = day(dt.getFullYear(), dt.getMonth(), d);
    if (!isWeekend(x) && holidayName(x)) out.push(`${d} ${x.toLocaleDateString('ro-RO', { month: 'long' })}`);
  }
  return out;
}

function periodHolidays(a, b) {
  const out = [];
  for (let x = a; x <= b; x = day(x.getFullYear(), x.getMonth(), x.getDate() + 1)) {
    if (!isWeekend(x) && holidayName(x)) out.push(shortDate(x));
  }
  return out;
}

// ---------- Câmpuri de dată zz.ll.aaaa ----------
const pad = (n) => String(n).padStart(2, '0');
const isoToRo = (v) => { const d = parseDate(v); return d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : ''; };
function roToIso(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo - 1) || y < 2000 || y > 2099) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}
function syncDateText(id) { const t = $(`${id}-text`); t.value = isoToRo($(id).value); t.removeAttribute('aria-invalid'); }
for (const id of ['end', 'start']) {
  const text = $(`${id}-text`), native = $(id);
  text.addEventListener('input', (e) => {
    // punctele se pun singure (18122026 → 18.12.2026); merge și scris cu puncte (1.3.2027)
    if (!String(e.inputType || '').startsWith('delete')) {
      const raw = text.value.replace(/[^\d.]/g, '');
      const t = raw.split('.');
      let out;
      if (t.length === 1) {
        const d = t[0].slice(0, 8);
        out = d.length > 4 ? `${d.slice(0, 2)}.${d.slice(2, 4)}.${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}.${d.slice(2)}` : d;
        if (d.length === 2 || d.length === 4) out += '.';
      } else if (t.length === 2) {
        const rest = t[1];
        out = `${t[0].slice(0, 2)}.${rest.length > 2 ? `${rest.slice(0, 2)}.${rest.slice(2, 6)}` : rest}`;
        if (rest.length === 2) out += '.';
      } else {
        out = `${t[0].slice(0, 2)}.${t[1].slice(0, 2)}.${t.slice(2).join('').slice(0, 4)}`;
      }
      text.value = out;
    }
    const iso = roToIso(text.value);
    if (iso) { native.value = iso; text.removeAttribute('aria-invalid'); }
    else if (text.value === '') { native.value = ''; text.removeAttribute('aria-invalid'); }
    else { text.setAttribute('aria-invalid', String(text.value.length >= 8)); return; }
  });
  text.addEventListener('blur', () => { if (roToIso(text.value)) syncDateText(id); });
  native.addEventListener('input', () => syncDateText(id));
  native.addEventListener('change', () => { syncDateText(id); update(); });
}

// ---------- Calcul + afișare ----------
function update() {
  const net = toNum($('net').value);
  const end = parseDate($('end').value);
  let start = parseDate($('start').value);
  if (start && end && start > end) start = null;

  $('leave-calc').hidden = state.leaveMode !== 'calc';
  $('leave-direct').hidden = state.leaveMode !== 'direct';
  document.querySelectorAll('#salary-mode button').forEach((b) =>
  b.addEventListener('click', () => { state.salaryType = b.dataset.mode; update(); }),
);
document.querySelectorAll('#leave-mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.leaveMode)));
  document.querySelectorAll('#salary-mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.salaryType)));
  const isGross = state.salaryType === 'gross';
  $('salary-label').textContent = isGross ? 'Salariu brut lunar' : 'Salariu net lunar';

  renderCalendar(end, start);
  save();

  const ready = net > 0 && end;
  $('print').hidden = $('print-hint').hidden = !(net > 0 && end);
  $('breakdown').hidden = $('stats').hidden = $('how').hidden = $('mobile-total').hidden = $('tax-box').hidden = $('gross-line').hidden = !ready;
  if (!ready) {
    $('total').textContent = '—';
    $('total-sub').textContent = !(net > 0) ? 'Completează salariul și data plecării.' : 'Alege ultima zi de contract.';
    $('salary-hint').textContent = 'din contract, fără bonusuri';
    $('cal-sub').textContent = '';
    return;
  }

  const r = compute({
    salary: net, salaryType: state.salaryType, end, start,
    dependents: Math.max(0, Math.round(toNum($('dependents').value) || 0)),
    kids: Math.max(0, Math.round(toNum($('kids').value) || 0)),
    under26: $('under26').checked,
    annualDays: Math.max(0, toNum($('annual').value) || 0),
    takenDays: Math.max(0, toNum($('taken').value) || 0),
    carryDays: Math.max(0, toNum($('carry').value) || 0),
    remainingOverride: state.leaveMode === 'direct' ? Math.max(0, toNum($('remaining').value) || 0) : null,
    unpaid: [...state.unpaid],
    prevUnpaid: $('prevUnpaid').checked,
    payday: $('payday').value === '' ? null : Math.round(toNum($('payday').value)),
    payMonth: $('paymonth').value,
  });

  // comutatorul urmează ziua de salariu, când e completată
  const sw = $('prevUnpaid');
  sw.disabled = r.prevAuto;
  $('prev-row').classList.toggle('auto', r.prevAuto);
  if (r.prevAuto) sw.checked = r.prevOwed;
  const pmName = new Date(r.prevMonth.y, r.prevMonth.m, 1).toLocaleDateString('ro-RO', { month: 'long' });
  const endMonthName = end.toLocaleDateString('ro-RO', { month: 'long' });
  $('paymonth-row').hidden = !r.prevAuto;
  $('payday-note').textContent = !r.prevAuto
    ? 'Completează ziua de salariu și alege pe ce lună primești banii atunci. Comutatorul se setează singur.'
    : r.periodMode
      ? `Salariul se calculează pe perioada dintre două zile de salariu. Ultima ta perioadă: ${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)}, cu ${r.monthWorkdays} zile lucrătoare. Perioada anterioară ți s-a plătit deja.`
      : r.sameMonth
      ? `Primești salariul pe luna curentă, deci pe ${pmName} l-ai luat deja (pe ${r.paydayThisMonth} ${pmName}). Salariul pe ${endMonthName} intră în lichidare.`
      : r.prevOwed
        ? `Pleci pe ${end.getDate()}, înainte de ziua de salariu (${r.paydayThisMonth}), deci salariul pe ${pmName} nu l-ai primit încă și intră în lichidare.`
        : `Pleci pe ${end.getDate()}, după ziua de salariu (${r.paydayThisMonth}), deci salariul pe ${pmName} l-ai primit deja.`;

  $('salary-hint').textContent = isGross
    ? `≈ ${lei.format(r.monthlyNet)} lei net pe lună`
    : `≈ ${lei.format(r.gross)} lei brut pe lună`;
  $('total').innerHTML = `${lei.format(r.total)}<span class="cur">lei</span>`;
  $('gross-line').textContent = `${lei.format(r.totalGross)} lei brut, din care ${lei.format(r.totalTaxes)} lei taxe`;
  const allTaxes = [r.finalTaxes, r.prevTaxes].filter(Boolean);
  const sum = (f) => allTaxes.reduce((a, t) => a + f(t), 0);
  $('t-gross').textContent = `${lei.format(r.totalGross)} lei`;
  $('t-contrib').textContent = `−${lei.format(sum((t) => t.cas + t.cass))} lei`;
  $('t-tax').textContent = `−${lei.format(sum((t) => t.tax))} lei`;
  const dpTotal = sum((t) => t.dp.total);
  $('t-dp').textContent = dpTotal ? `după deducere personală de ${lei.format(dpTotal)} lei` : 'fără deducere personală (brut peste plafon)';
  $('mobile-total-value').textContent = `${lei.format(r.total)} lei`;
  $('total-sub').textContent = `la plecarea din ${shortDate(end)} ${end.getFullYear()}`;
  $('cal-sub').textContent = r.periodMode
    ? `${r.workedDays} lucrate din ${r.monthWorkdays} (${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)})`
    : `${r.workedDays} lucrate din ${r.monthWorkdays} zile lucrătoare`;

  $('b-final').textContent = `${lei.format(r.finalMonthPay)} lei`;
  $('b-final-detail').textContent = `brut ${lei.format(r.finalGross)} · ${plural(r.workedDays, 'zi lucrată', 'zile lucrate')} din ${r.monthWorkdays} lucrătoare${r.periodMode ? ` (${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)})` : ''}` +
    (r.unpaidDays ? `, ${plural(r.unpaidDays, 'zi neplătită', 'zile neplătite')}` : '');
  $('b-prev-row').hidden = !r.prevMonthPay;
  $('b-prev-label').textContent = `Salariu pe ${pmName}`;
  $('b-prev-detail').textContent = r.prevWorked < r.prevWorkdays
    ? `brut ${lei.format(r.prevGross)} · ${r.prevWorked} din ${r.prevWorkdays} zile` : `brut ${lei.format(r.prevGross)} · neplătit încă`;
  $('b-prev').textContent = `${lei.format(r.prevMonthPay)} lei`;
  $('b-leave').textContent = `${lei.format(r.leavePay)} lei`;
  $('b-leave-detail').textContent = `brut ${lei.format(r.leaveGross)} · ${plural(r.remaining, 'zi', 'zile')} × ${lei.format(r.dailyRateGross)} lei brut`;

  $('s-worked').textContent = r.workedDays;
  $('s-leave').textContent = num1.format(r.remaining);
  $('s-rate').textContent = Math.round(r.dailyRate).toLocaleString('ro-RO');
  const ft = r.finalTaxes;
  const endMonth = end.toLocaleDateString('ro-RO', { month: 'long' });

  // explicația pas cu pas
  const mNames = r.months.map((x) => new Date(x.y, x.m, 1).toLocaleDateString('ro-RO', { month: 'long' }));
  const steps = [
    isGross
      ? `Pornim de la salariul brut de <b>${lei.format(r.gross)} lei</b> (≈ ${lei.format(r.monthlyNet)} lei net pe o lună întreagă).`
      : `Salariul net de ${lei.format(net)} lei corespunde unui brut de <b>${lei.format(r.gross)} lei</b>. Legea calculează totul pe brut.`,
    r.periodMode
      ? `Salariul se calculează pe perioada dintre două zile de salariu, ${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)}, care are <b>${r.monthWorkdays}</b> zile lucrătoare (fără weekenduri${periodHolidays(r.periodStart, r.periodEnd).length ? ` și sărbătorile legale din ${periodHolidays(r.periodStart, r.periodEnd).join(', ')}` : ''}). Ai lucrat <b>${r.workedDays}</b>, deci brutul pe ultima perioadă e ${lei.format(r.gross)} × ${r.workedDays} / ${r.monthWorkdays} = <b>${lei.format(r.finalGross)} lei</b>.`
      : `Salariul se calculează pe luna calendaristică (1–${daysInMonth(end.getFullYear(), end.getMonth())} ${endMonth}), indiferent de ziua de plată. ${endMonth[0].toUpperCase() + endMonth.slice(1)} are <b>${r.monthWorkdays}</b> zile lucrătoare: ${weekdayCount(end)} zile de luni până vineri${holidaysOnWeekdays(end).length ? `, minus ${holidaysOnWeekdays(end).length === 1 ? 'sărbătoarea legală' : 'sărbătorile legale'} din ${holidaysOnWeekdays(end).join(' și ')}` : ''}. Ai lucrat <b>${r.workedDays}</b>, deci brutul pe ultima lună e ${lei.format(r.gross)} × ${r.workedDays} / ${r.monthWorkdays} = <b>${lei.format(r.finalGross)} lei</b>.`,
  ];
  if (r.prevMonthPay) steps.push(
    (r.prevAuto ? `Pleci înainte de ziua de salariu (${r.paydayThisMonth}), deci se adaugă salariul pe ${pmName}` : `Se adaugă salariul pe ${pmName}, neplătit încă`) +
    (r.prevWorked < r.prevWorkdays ? ` (${r.prevWorked} din ${r.prevWorkdays} zile lucrătoare)` : '') + `: ${lei.format(r.prevGross)} lei brut, adică <b>${lei.format(r.prevMonthPay)} lei net</b> după taxele din ${pmName}.`);
  if (r.useOverride) {
    steps.push(`Ai indicat direct <b>${plural(r.remaining, 'zi', 'zile')}</b> de concediu rămase neluate.`);
  } else {
    steps.push(
      `Concediul cuvenit pe ${end.getFullYear()}: ${toNum($('annual').value) || 0} zile × ${r.calendarDaysWorked} / ${r.daysInYear} zile lucrate din an = ${num1.format(r.accruedExact)}, rotunjit la <b>${r.accrued}</b>. ` +
      `Plus ${toNum($('carry').value) || 0} reportate, minus ${toNum($('taken').value) || 0} luate = <b>${num1.format(r.computedRemaining)}</b>.` +
      (r.computedRemaining < 0 ? ' <span class="warn">Ai luat mai multe zile decât îți reveneau proporțional, așa că nu ai concediu de compensat. Întreabă la HR dacă diferența se reține.</span>' : ''),
    );
  }
  steps.push(
    `Media zilnică brută din ${mNames.join(', ')}: 3 × ${lei.format(r.gross)} / ${r.totalWorkdays3} zile lucrătoare (${r.months.map((x) => x.workdays).join(' + ')}) = <b>${lei.format(r.dailyRateGross)} lei/zi</b>.`,
    `Compensare concediu: ${num1.format(r.remaining)} × ${lei.format(r.dailyRateGross)} = <b>${lei.format(r.leaveGross)} lei brut</b>.`,
    `Salariul pe ${endMonth} și concediul se plătesc împreună: ${lei.format(ft.gross)} lei brut. ` +
      (ft.exempt ? `Din ei, ${lei.format(ft.exempt)} lei sunt netaxabili (facilitatea pentru salariul minim). ` : '') +
      `CAS ${lei.format(ft.cas)}, CASS ${lei.format(ft.cass)}, deducere personală ${lei.format(ft.dp.total)}, impozit 10% × ${lei.format(ft.taxable)} = ${lei.format(ft.tax)}. ` +
      `Rămân <b>${lei.format(ft.net)} lei net</b>.`,
  );
  $('how-list').innerHTML = steps.map((s) => `<li>${s}</li>`).join('');
}

// ---------- PDF / printare ----------
function buildPrintSummary() {
  const dash = (x) => (!x || Number(x) === 0 ? '-' : x);
  const v = (id) => $(id).value;
  const isGross = state.salaryType === 'gross';
  const payMode = { next: 'luna trecută', same: 'luna curentă', period: 'perioada dintre salarii' }[v('paymonth')];
  const rows = [
    [isGross ? 'Salariu brut lunar' : 'Salariu net lunar', `${lei.format(toNum(v('net')) || 0)} lei`],
    ['Echivalent', $('salary-hint').textContent.replace('≈ ', '≈ ')],
    ['Ziua de salariu', v('payday') ? `${v('payday')} (se plătește ${payMode})` : '-'],
    ['Salariul pe luna trecută restant', $('prevUnpaid').checked ? 'da' : '-'],
    ['Persoane în întreținere', dash(v('dependents'))],
    ['Copii înscriși la școală', dash(v('kids'))],
    ['Sub 26 de ani', $('under26').checked ? 'da' : '-'],
    ['Data angajării', $('start-text').value || '-'],
    ['Ultima zi de contract', $('end-text').value || '-'],
  ];
  if (state.leaveMode === 'direct') rows.push(['Zile de concediu rămase', v('remaining') || '0']);
  else rows.push(['Zile de concediu pe an', v('annual') || '0'], ['Zile luate în anul curent', v('taken') || '0'], ['Zile reportate din anii trecuți', v('carry') || '0']);
  const unpaid = [...state.unpaid].sort().map((k) => shortDate(parseDate(k)));
  rows.push(['Zile libere neplătite marcate', unpaid.length ? unpaid.join(', ') : '-']);

  const box = $('print-summary');
  box.textContent = '';
  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = `Calcul generat pe ${new Date().toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })}, ${new Date().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}. Estimare orientativă, fără valoare juridică.`;
  const h = document.createElement('h2'); h.textContent = 'Datele introduse';
  const table = document.createElement('table');
  for (const [k, val] of rows) {
    const tr = table.insertRow();
    tr.insertCell().textContent = k;
    tr.insertCell().textContent = val;
  }
  box.append(meta, h, table);
}
let howWasOpen = false;
addEventListener('beforeprint', () => {
  buildPrintSummary();
  howWasOpen = $('how').open;
  $('how').open = true;
});
addEventListener('afterprint', () => { $('how').open = howWasOpen; });
$('print').addEventListener('click', () => {
  try { window.print(); }
  catch { $('print-hint').textContent = 'Printarea nu e disponibilă aici. Deschide site-ul direct în browser.'; }
});

// ---------- Evenimente ----------
// la click sau Tab într-o căsuță cu cifre, se selectează tot, ca ce scrii să înlocuiască valoarea veche
document.querySelectorAll('.row input[type="number"], .row input.date-text').forEach((el) => {
  let justFocused = false;
  el.addEventListener('focus', () => {
    justFocused = true;
    try { el.select(); } catch {}
  });
  // pe unele browsere, click-ul care dă focus anulează selecția: o păstrăm
  el.addEventListener('mouseup', (e) => { if (justFocused) { e.preventDefault(); justFocused = false; } });
  el.addEventListener('blur', () => { justFocused = false; });
});
if (!load()) {
  const t = new Date();
  $('end').value = key(day(t.getFullYear(), t.getMonth(), t.getDate()));
}
syncDateText('end'); syncDateText('start');
$('form').addEventListener('input', update);
$('form').addEventListener('submit', (e) => e.preventDefault());
document.querySelectorAll('#salary-mode button').forEach((b) =>
  b.addEventListener('click', () => { state.salaryType = b.dataset.mode; update(); }),
);
document.querySelectorAll('#leave-mode button').forEach((b) =>
  b.addEventListener('click', () => { state.leaveMode = b.dataset.mode; update(); }),
);
$('clear-data').addEventListener('click', () => {
  try { localStorage.removeItem(STORE); } catch {}
  HTMLFormElement.prototype.reset.call($('form'));
  state.unpaid.clear(); state.leaveMode = 'calc'; state.salaryType = 'net';
  const t = new Date();
  $('end').value = key(day(t.getFullYear(), t.getMonth(), t.getDate()));
  syncDateText('end'); syncDateText('start');
  update();
});
// ascundem bara de jos când cardul cu rezultatul e pe ecran
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => $('mobile-total').classList.toggle('away', e.isIntersecting), { threshold: 0.25 })
    .observe($('result'));
}
update();
