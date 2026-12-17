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
const state = { leaveMode: 'calc', unpaid: new Set() };

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!s) return false;
    for (const id of ['net', 'payday', 'end', 'start', 'annual', 'taken', 'carry', 'remaining']) if (s[id] != null) $(id).value = s[id];
    $('prevUnpaid').checked = !!s.prevUnpaid;
    state.leaveMode = s.leaveMode === 'direct' ? 'direct' : 'calc';
    state.unpaid = new Set(s.unpaid || []);
    return true;
  } catch { return false; }
}
function save() {
  try {
    const s = { leaveMode: state.leaveMode, unpaid: [...state.unpaid], prevUnpaid: $('prevUnpaid').checked };
    for (const id of ['net', 'payday', 'end', 'start', 'annual', 'taken', 'carry', 'remaining']) s[id] = $(id).value;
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

// ---------- Calcul + afișare ----------
function update() {
  const net = toNum($('net').value);
  const end = parseDate($('end').value);
  let start = parseDate($('start').value);
  if (start && end && start > end) start = null;

  $('leave-calc').hidden = state.leaveMode !== 'calc';
  $('leave-direct').hidden = state.leaveMode !== 'direct';
  document.querySelectorAll('#leave-mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.leaveMode)));

  renderCalendar(end, start);
  save();

  const ready = net > 0 && end;
  $('breakdown').hidden = $('stats').hidden = $('how').hidden = $('mobile-total').hidden = !ready;
  if (!ready) {
    $('total').textContent = '—';
    $('total-sub').textContent = !(net > 0) ? 'Completează salariul net și data plecării.' : 'Alege ultima zi de contract.';
    $('cal-sub').textContent = '';
    return;
  }

  const r = compute({
    net, end, start,
    annualDays: Math.max(0, toNum($('annual').value) || 0),
    takenDays: Math.max(0, toNum($('taken').value) || 0),
    carryDays: Math.max(0, toNum($('carry').value) || 0),
    remainingOverride: state.leaveMode === 'direct' ? Math.max(0, toNum($('remaining').value) || 0) : null,
    unpaid: [...state.unpaid],
    prevUnpaid: $('prevUnpaid').checked,
    payday: $('payday').value === '' ? null : Math.round(toNum($('payday').value)),
  });

  // comutatorul urmează ziua de salariu, când e completată
  const sw = $('prevUnpaid');
  sw.disabled = r.prevAuto;
  $('prev-row').classList.toggle('auto', r.prevAuto);
  if (r.prevAuto) sw.checked = r.prevOwed;
  const pmName = new Date(r.prevMonth.y, r.prevMonth.m, 1).toLocaleDateString('ro-RO', { month: 'long' });
  $('payday-note').textContent = r.prevAuto
    ? (r.prevOwed
      ? `Pleci pe ${end.getDate()}, înainte de ziua de salariu (${r.paydayThisMonth}), deci salariul pe ${pmName} intră în lichidare.`
      : `Pleci pe ${end.getDate()}, după ziua de salariu (${r.paydayThisMonth}), deci salariul pe ${pmName} l-ai primit deja.`)
    : 'Dacă pleci înainte de ziua de salariu, banii pe luna trecută nu i-ai primit încă și intră în lichidare. Completează ziua și comutatorul se setează singur.';

  $('total').innerHTML = `${lei.format(r.total)}<span class="cur">lei</span>`;
  $('mobile-total-value').textContent = `${lei.format(r.total)} lei`;
  $('total-sub').textContent = `la plecarea din ${shortDate(end)} ${end.getFullYear()}`;
  $('cal-sub').textContent = `${r.workedDays} din ${r.monthWorkdays} zile lucrătoare`;

  $('b-final').textContent = `${lei.format(r.finalMonthPay)} lei`;
  $('b-final-detail').textContent = `${plural(r.workedDays, 'zi lucrată', 'zile lucrate')} din ${r.monthWorkdays}` +
    (r.unpaidDays ? `, ${plural(r.unpaidDays, 'zi neplătită', 'zile neplătite')}` : '');
  $('b-prev-row').hidden = !r.prevMonthPay;
  $('b-prev-label').textContent = `Salariu pe ${pmName}`;
  $('b-prev-detail').textContent = r.prevWorked < r.prevWorkdays
    ? `neplătit încă, ${r.prevWorked} din ${r.prevWorkdays} zile` : 'neplătit încă';
  $('b-prev').textContent = `${lei.format(r.prevMonthPay)} lei`;
  $('b-leave').textContent = `${lei.format(r.leavePay)} lei`;
  $('b-leave-detail').textContent = `${plural(r.remaining, 'zi', 'zile')} × ${lei.format(r.dailyRate)} lei`;

  $('s-worked').textContent = r.workedDays;
  $('s-leave').textContent = num1.format(r.remaining);
  $('s-rate').textContent = Math.round(r.dailyRate).toLocaleString('ro-RO');

  // explicația pas cu pas
  const mNames = r.months.map((x) => new Date(x.y, x.m, 1).toLocaleDateString('ro-RO', { month: 'long' }));
  const steps = [
    `Luna plecării are <b>${r.monthWorkdays}</b> zile lucrătoare (fără weekenduri și sărbători legale). Ai lucrat <b>${r.workedDays}</b>, deci primești ${lei.format(net)} × ${r.workedDays} / ${r.monthWorkdays} = <b>${lei.format(r.finalMonthPay)} lei</b>.`,
  ];
  if (r.prevMonthPay) steps.push(
    (r.prevAuto ? `Pleci înainte de ziua de salariu (${r.paydayThisMonth}), deci se adaugă salariul pe ${pmName}` : `Se adaugă salariul pe ${pmName}, neplătit încă`) +
    (r.prevWorked < r.prevWorkdays ? ` (${r.prevWorked} din ${r.prevWorkdays} zile lucrătoare)` : '') + `: <b>${lei.format(r.prevMonthPay)} lei</b>.`);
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
    `Media zilnică din ${mNames.join(', ')}: 3 × ${lei.format(net)} / ${r.totalWorkdays3} zile lucrătoare (${r.months.map((x) => x.workdays).join(' + ')}) = <b>${lei.format(r.dailyRate)} lei/zi</b>.`,
    `Compensare concediu: ${num1.format(r.remaining)} × ${lei.format(r.dailyRate)} = <b>${lei.format(r.leavePay)} lei</b>.`,
  );
  $('how-list').innerHTML = steps.map((s) => `<li>${s}</li>`).join('');
}

// ---------- Evenimente ----------
if (!load()) {
  const t = new Date();
  $('end').value = key(day(t.getFullYear(), t.getMonth(), t.getDate()));
}
$('form').addEventListener('input', update);
$('form').addEventListener('submit', (e) => e.preventDefault());
document.querySelectorAll('#leave-mode button').forEach((b) =>
  b.addEventListener('click', () => { state.leaveMode = b.dataset.mode; update(); }),
);
$('reset').addEventListener('click', () => {
  try { localStorage.removeItem(STORE); } catch {}
  $('form').reset();
  state.unpaid.clear(); state.leaveMode = 'calc';
  const t = new Date();
  $('end').value = key(day(t.getFullYear(), t.getMonth(), t.getDate()));
  update();
});
// ascundem bara de jos când cardul cu rezultatul e pe ecran
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => $('mobile-total').classList.toggle('away', e.isIntersecting), { threshold: 0.25 })
    .observe($('result'));
}
update();
