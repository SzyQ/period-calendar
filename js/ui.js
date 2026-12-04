// Calculator page behaviour: reads the form, shows the results and a month calendar. Runs in the browser only.
import { validate, parseISO, formatISO, predictCycles, dayType, addDays, diffDays, compare, monthGrid } from './calc.js';

const root = document.getElementById('calc-root');
const t = JSON.parse(document.getElementById('i18n').textContent);
const mode = root.dataset.mode; // 'ovulation' | 'period'
const form = root.querySelector('form');
const out = document.getElementById('out');
const errors = document.getElementById('errors');
const fmtMonth = new Intl.DateTimeFormat(t.intl, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtWeekday = new Intl.DateTimeFormat(t.intl, { weekday: 'short', timeZone: 'UTC' });
const fmtWeekdayLong = new Intl.DateTimeFormat(t.intl, { weekday: 'long', timeZone: 'UTC' });
const toDate = (d) => new Date(Date.UTC(d.y, d.m - 1, d.d));
const fLong = new Intl.DateTimeFormat(t.intl, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fShort = new Intl.DateTimeFormat(t.intl, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const long = (d) => fLong.format(toDate(d));
const short = (d) => fShort.format(toDate(d));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const today = (() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; })();
document.getElementById('lmp').max = formatISO(today);
document.getElementById('lmp').min = formatISO(addDays(today, -366));

let state = null; // { cycles, view: {y, m} }

form.addEventListener('submit', (e) => { e.preventDefault(); calculate(); });
form.addEventListener('input', () => { if (state) calculate(true); });

function read() {
  return {
    last: parseISO(form.lmp.value),
    cycleLength: Number(form.cycle.value),
    periodLength: Number(form.period.value),
    lutealPhase: form.luteal ? Number(form.luteal.value) : 14,
  };
}

function calculate(quiet) {
  const v = read();
  const problems = [];
  if (!v.last || compare(v.last, today) > 0 || diffDays(today, v.last) > 366) problems.push('date');
  for (const p of validate({ ...v, lutealPhase: v.lutealPhase })) problems.push(p);
  errors.innerHTML = '';
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  if (problems.length) {
    if (quiet) return;
    const ids = { date: ['lmp', t.form.errDate], cycleLength: ['cycle', t.form.errCycle], periodLength: ['period', t.form.errPeriod], lutealPhase: ['luteal', t.form.errLuteal] };
    errors.innerHTML = problems.map((p) => `<p>${esc(ids[p][1])}</p>`).join('');
    for (const p of problems) form[ids[p][0]].setAttribute('aria-invalid', 'true');
    out.hidden = true;
    return;
  }
  const cycles = predictCycles({ lastPeriodStart: v.last, cycleLength: v.cycleLength, periodLength: v.periodLength, lutealPhase: v.lutealPhase, count: 18 });
  const upcoming = cycles.find((c) => compare(c.ovulation, today) >= 0) || cycles[cycles.length - 1];
  const next = cycles.find((c, i) => i > 0 && compare(c.periodStart, today) >= 0) || cycles[1];
  const focus = mode === 'period' ? next.periodStart : upcoming.ovulation;
  const keepView = state && quiet ? state.view : { y: focus.y, m: focus.m };
  state = { cycles, v, view: keepView, upcoming, next };
  render();
  if (!quiet) out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

const when = (d) => {
  const n = diffDays(d, today);
  if (n === 0) return t.res.today;
  return n > 0 ? t.res.inDays.replace('{n}', n) : t.res.daysAgo.replace('{n}', -n);
};

function render() {
  const { cycles, v } = state;
  const { next } = state;
  const cur = mode === 'ovulation' ? state.upcoming : next;
  let head;
  if (mode === 'period') {
    head = `<div class="result-card"><p class="result-label">${esc(t.res.nextPeriod)}</p><p class="result-big">${esc(long(next.periodStart))}</p><p class="result-sub">${esc(when(next.periodStart))}</p></div>`;
  } else {
    head = `<div class="result-grid"><div class="result-card"><p class="result-label">${esc(t.res.ovulation)}</p><p class="result-big">${esc(long(cur.ovulation))}</p><p class="result-sub">${esc(when(cur.ovulation))}</p></div>`
      + `<div class="result-card alt"><p class="result-label">${esc(t.res.fertile)}</p><p class="result-big">${esc(short(cur.fertileStart))} – ${esc(short(cur.fertileEnd))}</p><p class="result-sub">${esc(t.res.nextPeriod)}: ${esc(long(cur.nextPeriodStart))}</p></div></div>`;
  }
  const note = v.cycleLength < 21 || v.cycleLength > 35 ? `<p class="note">${esc(t.form.noteLong)}</p>` : '';
  const rows = (mode === 'period' ? cycles.slice(1, 7) : cycles.filter((c) => compare(c.nextPeriodStart, today) >= 0).slice(0, 6));
  const table = mode === 'period'
    ? `<table class="data"><caption>${esc(t.res.upcoming)}</caption><thead><tr><th scope="col">${esc(t.res.period)}</th><th scope="col"></th></tr></thead><tbody>${rows.map((c) => `<tr><th scope="row">${esc(long(c.periodStart))} – ${esc(short(c.periodEnd))}</th><td>${esc(when(c.periodStart))}</td></tr>`).join('')}</tbody></table>`
    : `<table class="data"><caption>${esc(t.res.cycleRow)}</caption><thead><tr><th scope="col">${esc(t.res.cycleRow)}</th><th scope="col">${esc(t.res.tableOvulation)}</th><th scope="col">${esc(t.res.tableFertile)}</th><th scope="col">${esc(t.res.tableNext)}</th></tr></thead><tbody>${rows.map((c) => `<tr><th scope="row">${esc(short(c.periodStart))}</th><td>${esc(short(c.ovulation))}</td><td>${esc(short(c.fertileStart))} – ${esc(short(c.fertileEnd))}</td><td>${esc(short(c.nextPeriodStart))}</td></tr>`).join('')}</tbody></table>`;
  out.innerHTML = `${head}${note}<h2>${esc(t.res.calendarH)}</h2><div id="cal"></div>${table}`;
  out.hidden = false;
  drawCalendar();
}

function drawCalendar() {
  const { cycles, view } = state;
  const weeks = monthGrid(view.y, view.m, t.weekStart);
  const names = [...Array(7)].map((_, i) => { const wd = (t.weekStart + i) % 7; const date = { y: 2023, m: 1, d: 1 + wd }; return { short: fmtWeekday.format(toDate(date)), long: fmtWeekdayLong.format(toDate(date)) }; });
  const label = { period: t.res.legend.period, fertile: t.res.legend.fertile, ovulation: t.res.legend.ovulation, none: '' };
  const cell = (d) => {
    if (!d) return '<td></td>';
    const raw = dayType(d, cycles);
    const type = mode === 'period' && raw !== 'period' ? 'none' : raw;
    const isToday = compare(d, today) === 0;
    return `<td class="day ${type}${isToday ? ' today' : ''}"${isToday ? ' aria-current="date"' : ''}><span aria-hidden="true">${d.d}</span><span class="sr">${esc(long(d))}${type !== 'none' ? ', ' + esc(label[type]) : ''}</span></td>`;
  };
  const html = `<div class="cal-head"><button type="button" class="icon-btn" id="prev" aria-label="${esc(t.form.prev)}">‹</button><h3 id="cal-title" aria-live="polite">${esc(fmtMonth.format(toDate({ y: view.y, m: view.m, d: 1 })))}</h3><button type="button" class="icon-btn" id="next" aria-label="${esc(t.form.next)}">›</button></div>`
    + `<table class="cal" aria-labelledby="cal-title"><thead><tr>${names.map((n) => `<th scope="col"><abbr title="${esc(n.long)}">${esc(n.short)}</abbr></th>`).join('')}</tr></thead><tbody>${weeks.map((w) => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody></table>`
    + `<ul class="legend"><li><span class="swatch period"></span>${esc(t.res.legend.period)}</li>${mode === 'period' ? '' : `<li><span class="swatch fertile"></span>${esc(t.res.legend.fertile)}</li><li><span class="swatch ovulation"></span>${esc(t.res.legend.ovulation)}</li>`}</ul>`;
  document.getElementById('cal').innerHTML = html;
  const move = (n) => { let m = view.m + n, y = view.y; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } state.view = { y, m }; drawCalendar(); document.getElementById(n < 0 ? 'prev' : 'next').focus(); };
  document.getElementById('prev').onclick = () => move(-1);
  document.getElementById('next').onclick = () => move(1);
}
