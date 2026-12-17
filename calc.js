// Logica de calcul pentru lichidare (fără DOM, ca să poată fi testată separat).
// Toate datele sunt obiecte Date la ora 12:00 locală, ca să evităm problemele cu ora de vară.

export const day = (y, m, d) => new Date(y, m, d, 12);
export const key = (dt) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
export const addDays = (dt, n) => day(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
export const isWeekend = (dt) => dt.getDay() === 0 || dt.getDay() === 6;

// Paștele ortodox (algoritmul Meeus pentru calendarul iulian, +13 zile; valabil 1900–2099)
export function orthodoxEaster(y) {
  const a = y % 4, b = y % 7, c = y % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31) - 1; // 0-based
  const dd = ((d + e + 114) % 31) + 1;
  return addDays(day(y, month, dd), 13);
}

// Sărbătorile legale din Codul muncii, art. 139 (6 și 7 ianuarie sunt libere din 2024)
export function legalHolidays(y) {
  const easter = orthodoxEaster(y);
  const list = [
    [day(y, 0, 1), 'Anul Nou'],
    [day(y, 0, 2), 'A doua zi de Anul Nou'],
  ];
  if (y >= 2024) {
    list.push([day(y, 0, 6), 'Boboteaza'], [day(y, 0, 7), 'Sfântul Ioan Botezătorul']);
  }
  list.push(
    [day(y, 0, 24), 'Ziua Unirii Principatelor Române'],
    [addDays(easter, -2), 'Vinerea Mare'],
    [easter, 'Paștele'],
    [addDays(easter, 1), 'A doua zi de Paște'],
    [day(y, 4, 1), 'Ziua Muncii'],
    [day(y, 5, 1), 'Ziua Copilului'],
    [addDays(easter, 49), 'Rusaliile'],
    [addDays(easter, 50), 'A doua zi de Rusalii'],
    [day(y, 7, 15), 'Adormirea Maicii Domnului'],
    [day(y, 10, 30), 'Sfântul Andrei'],
    [day(y, 11, 1), 'Ziua Națională a României'],
    [day(y, 11, 25), 'Crăciunul'],
    [day(y, 11, 26), 'A doua zi de Crăciun'],
  );
  const map = new Map();
  for (const [dt, name] of list) {
    const k = key(dt);
    map.set(k, map.has(k) ? `${map.get(k)} / ${name}` : name);
  }
  return map;
}

const holidayCache = new Map();
export function holidayName(dt) {
  const y = dt.getFullYear();
  if (!holidayCache.has(y)) holidayCache.set(y, legalHolidays(y));
  return holidayCache.get(y).get(key(dt)) || null;
}

// Zi lucrătoare = luni–vineri și nu e sărbătoare legală
export const isWorkday = (dt) => !isWeekend(dt) && !holidayName(dt);

export function workdaysInMonth(y, m) {
  let n = 0;
  for (let d = 1; d <= daysInMonth(y, m); d++) if (isWorkday(day(y, m, d))) n++;
  return n;
}

export function workdaysBetween(from, to) {
  let n = 0;
  for (let dt = from; dt <= to; dt = addDays(dt, 1)) if (isWorkday(dt)) n++;
  return n;
}

const dayOfYear = (dt) => Math.round((dt - day(dt.getFullYear(), 0, 1)) / 86400000) + 1;
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// ---------- Taxe pe salariu (Codul fiscal) ----------
// Salariul minim brut pe țară (HG 1506/2024: 4.050 lei din ian. 2025; HG 146/2026: 4.325 lei din 1 iulie 2026).
// Pentru 2027 nu există încă o hotărâre: se folosește ultima valoare cunoscută.
export function minWage(y, m) {
  const t = y * 12 + m;
  if (t >= 2026 * 12 + 6) return 4325;
  if (t >= 2025 * 12) return 4050;
  if (t >= 2024 * 12 + 6) return 3700;
  return 3300;
}
// Suma netaxabilă la salariul minim (fără impozit și contribuții), aplicată până la 31 dec. 2026.
export function minWageExempt(y, m) {
  const t = y * 12 + m;
  if (t >= 2027 * 12) return 0;
  if (t >= 2026 * 12 + 6) return 200;
  if (t >= 2025 * 12) return 300;
  return 200;
}
const DEP_PCT = [20, 25, 30, 35, 45]; // 0, 1, 2, 3, 4+ persoane în întreținere

// Deducerea personală (art. 77): procent din salariul minim, care scade cu 0,5 puncte
// la fiecare tranșă de 50 lei peste minim, până la minim + 2.000 lei.
export function personalDeduction(gross, y, m, o = {}) {
  const min = minWage(y, m);
  if (gross > min + 2000) return { base: 0, young: 0, kids: 0, total: 0 };
  const dep = Math.min(4, Math.max(0, o.dependents | 0));
  let pct = DEP_PCT[dep];
  if (gross > min) pct -= 0.5 * Math.ceil((gross - min) / 50);
  const base = Math.max(0, (pct / 100) * min);
  const young = o.under26 ? 0.15 * min : 0;
  const kids = 100 * Math.max(0, o.kids | 0);
  return { base, young, kids, total: base + young + kids };
}

const r2 = (x) => Math.round(x * 100) / 100;

/** Taxele pe venitul brut dintr-o lună: CAS 25%, CASS 10%, impozit 10% pe (brut − CAS − CASS − deducere). */
export function salaryTaxes(gross, y, m, o = {}) {
  const exempt = o.atMinWage ? minWageExempt(y, m) * (o.fraction ?? 1) : 0;
  const base = Math.max(0, gross - exempt);
  const cas = r2(base * 0.25);
  const cass = r2(base * 0.1);
  const dp = personalDeduction(gross, y, m, o);
  const taxable = Math.max(0, base - cas - cass - dp.total);
  const tax = r2(taxable * 0.1);
  return { gross, exempt, cas, cass, dp, taxable, tax, net: gross - cas - cass - tax };
}

/** Brutul care dă un anumit net într-o lună întreagă (căutare binară). */
export function grossFromNet(net, y, m, o = {}) {
  let lo = net, hi = net * 3 + 1000;
  const f = (g) => salaryTaxes(g, y, m, { ...o, atMinWage: Math.abs(g - minWage(y, m)) < 0.5 }).net;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    f(mid) < net ? (lo = mid) : (hi = mid);
  }
  const g = Math.round(hi);
  // dacă netul cerut e exact netul de la salariul minim, întoarce minimul
  return Math.abs(f(minWage(y, m)) - net) < 1 ? minWage(y, m) : g;
}

/**
 * Calculează lichidarea.
 * @param {object} p
 * @param {number} p.salary       salariul lunar introdus (lei)
 * @param {'net'|'gross'} p.salaryType  dacă salariul introdus e net sau brut
 * @param {number} p.dependents   persoane în întreținere (0–4+)
 * @param {boolean} p.under26     salariat sub 26 de ani
 * @param {number} p.kids         copii înscriși la școală (deducere 100 lei/copil)
 * @param {Date}   p.end          ultima zi de contract (data încetării)
 * @param {Date?}  p.start        data angajării (opțional)
 * @param {number} p.annualDays   zile de concediu pe an
 * @param {number} p.takenDays    zile de concediu luate în anul încetării
 * @param {number} p.carryDays    zile rămase din anii anteriori
 * @param {number?} p.remainingOverride  dacă e completat, folosim direct aceste zile rămase
 * @param {string[]} p.unpaid     zile libere neplătite din luna finală (chei YYYY-MM-DD)
 * @param {boolean} p.prevUnpaid  salariul pe luna anterioară nu a fost încă plătit (manual)
 * @param {number?} p.compSalaries  număr de salarii compensatorii (un salariu = salariul lunar de bază, fără bonusuri și sporuri)
 * @param {number?} p.payday      ziua lunii în care se plătește salariul (1–31); dacă e dat, decide automat
 * @param {'next'|'same'} p.payMonth  'next': în ziua de salariu primești banii pe luna anterioară (ex. pe 10);
 *                                    'same': primești banii pe luna curentă (ex. pe 28)
 */
export function compute(p) {
  const y = p.end.getFullYear(), m = p.end.getMonth();
  const taxOpts = { dependents: p.dependents, under26: p.under26, kids: p.kids };

  // 0) Salariul brut lunar (legea calculează totul pe brut)
  const gross = p.salaryType === 'gross' ? p.salary : grossFromNet(p.salary, y, m, taxOpts);
  const atMinWage = Math.abs(gross - minWage(y, m)) < 0.5;

  // Perioada pentru care se calculează ultimul salariu: luna calendaristică sau,
  // dacă firma lucrează așa, intervalul dintre două zile de salariu (ex. 29 nov.–28 dec.).
  const pdValid = Number.isInteger(p.payday) && p.payday >= 1 && p.payday <= 31;
  const periodMode = p.payMonth === 'period' && pdValid;
  const pdOf = (yy, mm) => { const d = new Date(yy, mm, 1, 12); return day(d.getFullYear(), d.getMonth(), Math.min(p.payday, daysInMonth(d.getFullYear(), d.getMonth()))); };
  let periodStart = day(y, m, 1), periodEnd = day(y, m, daysInMonth(y, m));
  if (periodMode) {
    if (p.end <= pdOf(y, m)) { periodStart = addDays(pdOf(y, m - 1), 1); periodEnd = pdOf(y, m); }
    else { periodStart = addDays(pdOf(y, m), 1); periodEnd = pdOf(y, m + 1); }
  }
  const from = p.start && p.start > periodStart ? p.start : periodStart;

  // 1) Salariul pentru luna încetării, proporțional cu zilele lucrătoare
  const monthWorkdays = workdaysBetween(periodStart, periodEnd);
  const unpaidSet = new Set(p.unpaid || []);
  let workedDays = 0, unpaidDays = 0;
  for (let dt = from; dt <= p.end; dt = addDays(dt, 1)) {
    if (!isWorkday(dt)) continue;
    if (unpaidSet.has(key(dt))) unpaidDays++;
    else workedDays++;
  }
  const finalGross = monthWorkdays ? (gross * workedDays) / monthWorkdays : 0;

  // 2) Salariul pe luna anterioară, dacă nu a fost plătit încă.
  //    Cu ziua de salariu: dacă pleci înainte de ziua de plată din luna plecării, salariul
  //    pe luna anterioară nu ți-a fost încă plătit și intră în lichidare.
  const pm = new Date(y, m - 1, 1, 12);
  const py = pm.getFullYear(), pmm = pm.getMonth();
  const prevStart = day(py, pmm, 1);
  const prevEnd = day(py, pmm, daysInMonth(py, pmm));
  const workedPrevMonth = !p.start || p.start <= prevEnd;
  const paydayValid = Number.isInteger(p.payday) && p.payday >= 1 && p.payday <= 31;
  const paydayThisMonth = paydayValid ? Math.min(p.payday, daysInMonth(y, m)) : null;
  const prevAuto = paydayValid;
  // Dacă salariul se plătește în aceeași lună, luna anterioară a fost plătită în ziua ei de salariu,
  // deci înainte de plecare; salariul pe luna plecării intră oricum în lichidare.
  const sameMonth = p.payMonth === 'same';
  // cu perioada dintre zilele de salariu, perioada anterioară s-a plătit în ziua ei de salariu, înainte de plecare
  const prevOwed = workedPrevMonth && (paydayValid ? !sameMonth && !periodMode && p.end.getDate() < paydayThisMonth : !!p.prevUnpaid);
  let prevGross = 0, prevWorked = 0, prevWorkdays = 0, prevTaxes = null;
  if (prevOwed) {
    prevWorkdays = workdaysInMonth(py, pmm);
    const pFrom = p.start && p.start > prevStart ? p.start : prevStart;
    prevWorked = workdaysBetween(pFrom, prevEnd);
    prevGross = (gross * prevWorked) / prevWorkdays;
    prevTaxes = salaryTaxes(prevGross, py, pmm, { ...taxOpts, atMinWage, fraction: prevWorked / prevWorkdays });
  }

  // 3) Concediul cuvenit pe anul încetării, proporțional cu perioada lucrată
  const yearStart = day(y, 0, 1);
  const accrualFrom = p.start && p.start > yearStart ? p.start : yearStart;
  const daysInYear = isLeap(y) ? 366 : 365;
  const calendarDaysWorked = Math.max(0, dayOfYear(p.end) - dayOfYear(accrualFrom) + 1);
  const accruedExact = (p.annualDays * calendarDaysWorked) / daysInYear;
  const accrued = Math.round(accruedExact);
  const computedRemaining = accrued + (p.carryDays || 0) - (p.takenDays || 0);
  const useOverride = p.remainingOverride != null && !Number.isNaN(p.remainingOverride);
  const remaining = Math.max(0, useOverride ? p.remainingOverride : computedRemaining);

  // 4) Indemnizația zilnică = media zilnică (brută) din ultimele 3 luni anterioare lunii încetării (art. 150)
  const months = [];
  for (let i = 3; i >= 1; i--) {
    const d = new Date(y, m - i, 1, 12);
    months.push({ y: d.getFullYear(), m: d.getMonth(), workdays: workdaysInMonth(d.getFullYear(), d.getMonth()) });
  }
  const totalWorkdays3 = months.reduce((s, x) => s + x.workdays, 0);
  const dailyRateGross = (3 * gross) / totalWorkdays3;
  const leaveGross = dailyRateGross * remaining;

  // 4b) Salariile compensatorii (din contractul individual sau colectiv de muncă):
  //     fiecare = un salariu lunar brut de bază. Sunt venituri asimilate salariilor
  //     (CAS, CASS și impozit) și se plătesc odată cu lichidarea.
  const compSalaries = Math.max(0, Number(p.compSalaries) || 0);
  const compGross = gross * compSalaries;

  // 5) Taxele: salariul pe ultima lună, compensarea concediului și salariile compensatorii
  //    se plătesc împreună, în statul de plată al lunii încetării, deci se impozitează împreună.
  const paidTogether = finalGross + leaveGross + compGross;
  const finalTaxes = salaryTaxes(paidTogether, y, m, {
    ...taxOpts, atMinWage, fraction: monthWorkdays ? workedDays / monthWorkdays : 0,
  });
  const share = (part) => (paidTogether > 0 ? (finalTaxes.net * part) / paidTogether : 0);
  const finalMonthPay = share(finalGross);
  const leavePay = share(leaveGross);
  const compPay = share(compGross);
  const prevMonthPay = prevTaxes ? prevTaxes.net : 0;

  const totalGross = finalGross + leaveGross + compGross + prevGross;
  const total = finalMonthPay + leavePay + compPay + prevMonthPay;
  const monthlyTaxes = salaryTaxes(gross, y, m, { ...taxOpts, atMinWage });

  return {
    gross, monthlyNet: monthlyTaxes.net, monthlyTaxes, atMinWage, minWage: minWage(y, m),
    monthWorkdays, workedDays, unpaidDays, finalGross, finalMonthPay, periodMode, periodStart, periodEnd,
    prevMonthPay, prevGross, prevTaxes, prevOwed, prevAuto, sameMonth, prevWorked, prevWorkdays, paydayThisMonth,
    prevMonth: { y: py, m: pmm },
    calendarDaysWorked, daysInYear, accruedExact, accrued,
    computedRemaining, remaining, useOverride,
    months, totalWorkdays3, dailyRateGross, dailyRate: remaining ? leavePay / remaining : dailyRateGross * (monthlyTaxes.net / gross || 0),
    leaveGross, leavePay, compSalaries, compGross, compPay, finalTaxes,
    totalGross, total, totalTaxes: totalGross - total,
  };
}
