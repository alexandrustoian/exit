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

/**
 * Calculează lichidarea.
 * @param {object} p
 * @param {number} p.net          salariul net lunar (lei)
 * @param {Date}   p.end          ultima zi de contract (data încetării)
 * @param {Date?}  p.start        data angajării (opțional)
 * @param {number} p.annualDays   zile de concediu pe an
 * @param {number} p.takenDays    zile de concediu luate în anul încetării
 * @param {number} p.carryDays    zile rămase din anii anteriori
 * @param {number?} p.remainingOverride  dacă e completat, folosim direct aceste zile rămase
 * @param {string[]} p.unpaid     zile libere neplătite din luna finală (chei YYYY-MM-DD)
 * @param {boolean} p.prevUnpaid  salariul pe luna anterioară nu a fost încă plătit (manual)
 * @param {number?} p.payday     ziua lunii în care se plătește salariul (1–31); dacă e dat, decide automat
 */
export function compute(p) {
  const y = p.end.getFullYear(), m = p.end.getMonth();
  const monthStart = day(y, m, 1);
  const from = p.start && p.start > monthStart ? p.start : monthStart;

  // 1) Salariul pentru luna încetării, proporțional cu zilele lucrătoare
  const monthWorkdays = workdaysInMonth(y, m);
  const unpaidSet = new Set(p.unpaid || []);
  let workedDays = 0, unpaidDays = 0;
  for (let dt = from; dt <= p.end; dt = addDays(dt, 1)) {
    if (!isWorkday(dt)) continue;
    if (unpaidSet.has(key(dt))) unpaidDays++;
    else workedDays++;
  }
  const finalMonthPay = monthWorkdays ? (p.net * workedDays) / monthWorkdays : 0;

  // 2) Salariul pe luna anterioară, dacă nu a fost plătit încă.
  //    Cu ziua de salariu: dacă pleci înainte de ziua de plată din luna plecării, salariul
  //    pe luna anterioară nu ți-a fost încă plătit și intră în lichidare.
  const pm = new Date(y, m - 1, 1, 12);
  const prevStart = day(pm.getFullYear(), pm.getMonth(), 1);
  const prevEnd = day(pm.getFullYear(), pm.getMonth(), daysInMonth(pm.getFullYear(), pm.getMonth()));
  const workedPrevMonth = !p.start || p.start <= prevEnd;
  const paydayValid = Number.isInteger(p.payday) && p.payday >= 1 && p.payday <= 31;
  const paydayThisMonth = paydayValid ? Math.min(p.payday, daysInMonth(y, m)) : null;
  const prevAuto = paydayValid;
  const prevOwed = workedPrevMonth && (paydayValid ? p.end.getDate() < paydayThisMonth : !!p.prevUnpaid);
  let prevMonthPay = 0, prevWorked = 0, prevWorkdays = 0;
  if (prevOwed) {
    prevWorkdays = workdaysInMonth(pm.getFullYear(), pm.getMonth());
    const pFrom = p.start && p.start > prevStart ? p.start : prevStart;
    prevWorked = workdaysBetween(pFrom, prevEnd);
    prevMonthPay = (p.net * prevWorked) / prevWorkdays;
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

  // 4) Indemnizația zilnică = media zilnică din ultimele 3 luni anterioare lunii încetării (art. 150)
  const months = [];
  for (let i = 3; i >= 1; i--) {
    const d = new Date(y, m - i, 1, 12);
    months.push({ y: d.getFullYear(), m: d.getMonth(), workdays: workdaysInMonth(d.getFullYear(), d.getMonth()) });
  }
  const totalWorkdays3 = months.reduce((s, x) => s + x.workdays, 0);
  const dailyRate = (3 * p.net) / totalWorkdays3;
  const leavePay = dailyRate * remaining;

  return {
    monthWorkdays, workedDays, unpaidDays, finalMonthPay,
    prevMonthPay, prevOwed, prevAuto, prevWorked, prevWorkdays, paydayThisMonth,
    prevMonth: { y: pm.getFullYear(), m: pm.getMonth() },
    calendarDaysWorked, daysInYear, accruedExact, accrued,
    computedRemaining, remaining, useOverride,
    months, totalWorkdays3, dailyRate, leavePay,
    total: finalMonthPay + prevMonthPay + leavePay,
  };
}
