import { compute, day, key, daysInMonth, isWeekend, holidayName, legalHolidays } from './calc.js?v=202612171955';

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
const state = { leaveMode: 'direct', salaryType: 'net', unpaid: new Set() };

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!s) return false;
    for (const id of ['net', 'payday', 'dependents', 'kids', 'end', 'start', 'annual', 'taken', 'carry', 'remaining', 'comp']) if (s[id] != null) $(id).value = s[id];
    $('prevUnpaid').checked = !!s.prevUnpaid;
    $('under26').checked = !!s.under26;
    if (s.taxOpen) $('tax-fold').open = true;
    if (s.calOpen) $('cal-fold').open = true;
    if (s.compOpen) $('comp-fold').open = true;
    if (['same', 'next', 'period'].includes(s.paymonth)) $('paymonth').value = s.paymonth;
    state.salaryType = s.salaryType === 'gross' ? 'gross' : 'net';
    state.leaveMode = s.leaveMode === 'calc' ? 'calc' : 'direct';
    // acceptăm din stocare doar date valide (AAAA-LL-ZZ)
    state.unpaid = new Set((Array.isArray(s.unpaid) ? s.unpaid : []).filter((k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && parseDate(k)));
    return true;
  } catch { return false; }
}
function save() {
  try {
    const s = { leaveMode: state.leaveMode, salaryType: state.salaryType, unpaid: [...state.unpaid], prevUnpaid: $('prevUnpaid').checked, under26: $('under26').checked, taxOpen: $('tax-fold').open, calOpen: $('cal-fold').open, compOpen: $('comp-fold').open, paymonth: $('paymonth').value };
    for (const id of ['net', 'payday', 'dependents', 'kids', 'end', 'start', 'annual', 'taken', 'carry', 'remaining', 'comp']) s[id] = $(id).value;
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
}


// ---------- Calendar în stil iOS (zz.ll.aaaa) ----------
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('ro-RO', { month: 'long' }));
const picker = document.createElement('div');
picker.className = 'picker'; picker.hidden = true;
picker.setAttribute('role', 'dialog'); picker.setAttribute('aria-label', 'Alege data');
document.body.append(picker);
const pk = { id: null, btn: null, y: 0, m: 0, view: 'days' };

function openPicker(btn) {
  if (pk.btn === btn && !picker.hidden) return closePicker();
  closePicker();
  pk.btn = btn; pk.id = btn.dataset.for; pk.view = 'days';
  const cur = parseDate($(pk.id).value) || (pk.id === 'start' ? parseDate($('end').value) : null) || new Date();
  pk.y = cur.getFullYear(); pk.m = cur.getMonth();
  btn.setAttribute('aria-expanded', 'true');
  picker.hidden = false;
  renderPicker();
  placePicker();
}
function closePicker() {
  if (pk.btn) pk.btn.setAttribute('aria-expanded', 'false');
  picker.hidden = true; pk.btn = null;
}
function placePicker() {
  const r = pk.btn.getBoundingClientRect();
  const w = picker.offsetWidth;
  let left = r.right + scrollX - w;
  left = Math.max(scrollX + 12, Math.min(left, scrollX + document.documentElement.clientWidth - w - 12));
  picker.style.left = `${left}px`;
  picker.style.top = `${r.bottom + scrollY + 8}px`;
}
function choose(dt) {
  $(pk.id).value = dt ? key(dt) : '';
  syncDateText(pk.id);
  const btn = pk.btn;
  closePicker();
  update();
  btn.focus();
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function iconBtn(sym, label, fn) {
  const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', label);
  b.innerHTML = `<svg class="sym"><use href="#${sym}" /></svg>`;
  b.addEventListener('click', fn); return b;
}
function renderPicker() {
  picker.textContent = '';
  const head = el('div', 'pk-head');
  const title = el('button', 'pk-title'); title.type = 'button';
  title.setAttribute('aria-expanded', String(pk.view === 'months'));
  const label = pk.view === 'months' ? String(pk.y) : `${MONTHS[pk.m]} ${pk.y}`;
  title.append(label[0].toUpperCase() + label.slice(1));
  title.insertAdjacentHTML('beforeend', '<svg class="sym"><use href="#i-chev-r" /></svg>');
  title.addEventListener('click', () => { pk.view = pk.view === 'days' ? 'months' : 'days'; renderPicker(); });
  const step = (d) => () => {
    if (pk.view === 'months') pk.y += d;
    else { const n = new Date(pk.y, pk.m + d, 1); pk.y = n.getFullYear(); pk.m = n.getMonth(); }
    renderPicker();
  };
  const nav = el('div', 'pk-nav');
  nav.append(iconBtn('i-chev-l', pk.view === 'months' ? 'Anul anterior' : 'Luna anterioară', step(-1)),
             iconBtn('i-chev-r', pk.view === 'months' ? 'Anul următor' : 'Luna următoare', step(1)));
  head.append(title, nav);
  picker.append(head);

  const selected = $(pk.id).value;
  if (pk.view === 'months') {
    const grid = el('div', 'pk-months');
    MONTHS.forEach((name, i) => {
      const b = el('button', '', name.slice(0, 3)); b.type = 'button';
      b.setAttribute('aria-label', `${name} ${pk.y}`);
      if (selected && parseDate(selected).getFullYear() === pk.y && parseDate(selected).getMonth() === i) b.setAttribute('aria-selected', 'true');
      b.addEventListener('click', () => { pk.m = i; pk.view = 'days'; renderPicker(); });
      grid.append(b);
    });
    picker.append(grid);
  } else {
    const grid = el('div', 'pk-grid');
    ['L', 'Ma', 'Mi', 'J', 'V', 'S', 'D'].forEach((d) => grid.append(el('div', 'pk-dow', d)));
    const offset = (new Date(pk.y, pk.m, 1).getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) grid.append(el('div'));
    const t = new Date(); const todayKey = key(day(t.getFullYear(), t.getMonth(), t.getDate()));
    for (let d = 1; d <= daysInMonth(pk.y, pk.m); d++) {
      const dt = day(pk.y, pk.m, d), k = key(dt), hol = holidayName(dt);
      const b = el('button', 'pk-day', d); b.type = 'button';
      if (isWeekend(dt)) b.classList.add('weekend');
      if (hol) { b.classList.add('holiday'); b.title = hol; }
      if (k === todayKey) b.classList.add('today');
      if (k === selected) b.setAttribute('aria-selected', 'true');
      b.setAttribute('aria-label', dt.toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (hol ? `, ${hol}` : ''));
      b.addEventListener('click', () => choose(dt));
      grid.append(b);
    }
    picker.append(grid);
  }
  const foot = el('div', 'pk-foot');
  const today = el('button', '', 'Azi'); today.type = 'button';
  today.addEventListener('click', () => { const n = new Date(); choose(day(n.getFullYear(), n.getMonth(), n.getDate())); });
  foot.append(today);
  if (pk.id === 'start') {
    const clear = el('button', 'pk-clear', 'Șterge'); clear.type = 'button';
    clear.addEventListener('click', () => choose(null));
    foot.append(clear);
  }
  picker.append(foot);
}
document.querySelectorAll('.cal-btn').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openPicker(b); }));
document.addEventListener('pointerdown', (e) => {
  if (!picker.hidden && !picker.contains(e.target) && !e.target.closest('.cal-btn')) closePicker();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !picker.hidden) { const b = pk.btn; closePicker(); b?.focus(); } });
addEventListener('resize', () => { if (!picker.hidden) placePicker(); });

// ---------- Calcul + afișare ----------
function update() {
  const net = toNum($('net').value);
  const end = parseDate($('end').value);
  let start = parseDate($('start').value);
  if (start && end && start > end) start = null;

  $('leave-calc').hidden = state.leaveMode !== 'calc';
  $('leave-direct').hidden = state.leaveMode !== 'direct';
  $('leave-note').textContent = state.leaveMode === 'direct'
    ? 'Zilele rămase le găsești pe fluturașul de salariu sau la HR. Dacă nu le știi, alege „Calculează-le”.'
    : 'Concediul pe anul în care pleci se calculează proporțional cu perioada lucrată. Minimul legal e de 20 de zile lucrătoare pe an.';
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
    $('cal-fold-sum').textContent = '';
    return;
  }

  // rezumatul secțiunii „Impozit și deduceri” (vizibil când e închisă)
  {
    const dep = Math.max(0, Math.round(toNum($('dependents').value) || 0));
    const kids = Math.max(0, Math.round(toNum($('kids').value) || 0));
    const parts = [];
    if (dep) parts.push(dep === 1 ? '1 persoană în întreținere' : `${dep} persoane în întreținere`);
    if (kids) parts.push(kids === 1 ? '1 copil la școală' : `${kids} copii la școală`);
    if ($('under26').checked) parts.push('sub 26 de ani');
    $('tax-sum').textContent = parts.length ? parts.join(', ') : 'fără deduceri suplimentare';
  }
  const compN = Math.min(36, Math.max(0, toNum($('comp').value) || 0));
  $('comp-sum').textContent = compN ? (compN === 1 ? '1 salariu' : `${num1.format(compN)} salarii`) : 'fără';
  const r = compute({
    salary: net, salaryType: state.salaryType, end, start,
    dependents: Math.max(0, Math.round(toNum($('dependents').value) || 0)),
    kids: Math.max(0, Math.round(toNum($('kids').value) || 0)),
    under26: $('under26').checked,
    compSalaries: compN,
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
  $('cal-fold-sum').textContent = `${r.workedDays} din ${r.monthWorkdays} zile` + (r.unpaidDays ? ` · ${r.unpaidDays} neplătit${r.unpaidDays === 1 ? 'ă' : 'e'}` : '');
  $('cal-sub').textContent = r.periodMode
    ? `${r.workedDays} lucrate din ${r.monthWorkdays} (${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)})`
    : `${r.workedDays} lucrate din ${r.monthWorkdays} zile lucrătoare`;

  $('b-final').textContent = `${lei.format(r.finalMonthPay)} lei`;
  $('b-final-detail').textContent = `${plural(r.workedDays, 'zi lucrată', 'zile lucrate')} din ${r.monthWorkdays} lucrătoare${r.periodMode ? ` (${shortDate(r.periodStart)} – ${shortDate(r.periodEnd)})` : ''}` +
    (r.unpaidDays ? `, ${plural(r.unpaidDays, 'zi neplătită', 'zile neplătite')}` : '');
  $('b-prev-row').hidden = !r.prevMonthPay;
  $('b-prev-label').textContent = `Salariu pe ${pmName}`;
  $('b-prev-detail').textContent = r.prevWorked < r.prevWorkdays
    ? `neplătit încă · ${r.prevWorked} din ${r.prevWorkdays} zile` : 'neplătit încă';
  $('b-prev').textContent = `${lei.format(r.prevMonthPay)} lei`;
  $('b-leave').textContent = `${lei.format(r.leavePay)} lei`;
  $('b-leave-detail').textContent = `${plural(r.remaining, 'zi', 'zile')} × ${lei.format(r.dailyRateGross)} lei brut`;
  $('b-final-gross').textContent = `brut ${lei.format(r.finalGross)} lei`;
  $('b-prev-gross').textContent = `brut ${lei.format(r.prevGross)} lei`;
  $('b-leave-gross').textContent = `brut ${lei.format(r.leaveGross)} lei`;
  $('b-comp-row').hidden = !r.compSalaries;
  $('b-comp').textContent = `${lei.format(r.compPay)} lei`;
  $('b-comp-detail').textContent = `${r.compSalaries === 1 ? '1 salariu' : `${num1.format(r.compSalaries)} salarii`} × ${lei.format(r.gross)} lei brut`;
  $('b-comp-gross').textContent = `brut ${lei.format(r.compGross)} lei`;
  $('t-net').textContent = `${lei.format(r.total)} lei`;

  $('s-worked').textContent = r.workedDays;
  $('s-leave').textContent = num1.format(r.remaining);
  $('s-rate').textContent = Math.round(r.dailyRate).toLocaleString('ro-RO');
  $('s-rate-gross').textContent = `brut ${Math.round(r.dailyRateGross).toLocaleString('ro-RO')}`;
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
  );
  if (r.compSalaries) steps.push(
    `Salarii compensatorii: ${num1.format(r.compSalaries)} × ${lei.format(r.gross)} lei (salariul lunar de bază) = <b>${lei.format(r.compGross)} lei brut</b>.`,
  );
  steps.push(
    `Salariul pe ${endMonth}${r.compSalaries ? ', concediul și salariile compensatorii' : ' și concediul'} se plătesc împreună: ${lei.format(ft.gross)} lei brut. ` +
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
  rows.push(['Salarii compensatorii', dash(v('comp'))]);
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
let howWasOpen = false, pageTitle = document.title;
addEventListener('beforeprint', () => {
  buildPrintSummary();
  // numele propus pentru fișierul PDF
  pageTitle = document.title;
  const endTxt = $('end-text').value;
  document.title = `Calculul lichidarii${endTxt ? ` - ${endTxt}` : ''}`;
  howWasOpen = $('how').open;
  $('how').open = true;
});
addEventListener('afterprint', () => { $('how').open = howWasOpen; document.title = pageTitle; });
$('print').addEventListener('click', () => {
  try { window.print(); }
  catch { $('print-hint').textContent = 'Printarea nu e disponibilă aici. Deschide site-ul direct în browser.'; }
});

$('tax-fold').addEventListener('toggle', save);
$('cal-fold').addEventListener('toggle', save);
$('comp-fold').addEventListener('toggle', save);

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
  state.unpaid.clear(); state.leaveMode = 'direct'; state.salaryType = 'net';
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
