'use strict';
/* ============================================================
   NOCTURNE — app logic
   Single-user, offline-first, localStorage-backed.
   ============================================================ */

const STORE_KEY = 'nocturne.v1';
const RATES_API = 'https://open.er-api.com/v6/latest/RON';

const PALETTE = ['#e7c56d', '#7de1e8', '#c792ea', '#82e0aa', '#ff9e7d', '#6a8dff', '#f47fb0', '#a3b18a', '#ffd166', '#8ecae6'];
const SWATCHES = [null, '#e7c56d', '#7de1e8', '#c792ea', '#82e0aa', '#ff9e7d', '#6a8dff', '#f47fb0', '#ffd166'];

const DEFAULT_CATEGORIES = ['AI & Tools', 'Streaming', 'Software', 'Utilities', 'Gaming', 'Health', 'Other'];

const DEFAULT_STATE = () => ({
  version: 1,
  seeded: false,
  subs: [],
  currencies: [
    { code: 'RON', rate: 1 },
    { code: 'EUR', rate: 5.06 },
    { code: 'USD', rate: 4.32 },
    { code: 'GBP', rate: 5.88 },
  ],
  categories: DEFAULT_CATEGORIES.slice(),
  settings: { calm: null, ratesUpdated: null },
});

let state = load();

/* ---------- persistence ---------- */

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.subs)) return Object.assign(DEFAULT_STATE(), s);
    }
  } catch (e) { /* corrupted store — start fresh */ }
  return DEFAULT_STATE();
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('Could not save — storage full?'); }
}

/* ---------- seed data (first run only) ---------- */

function seed() {
  if (state.seeded) return;
  const today = new Date();
  const inDays = n => toISO(addDays(today, n));
  state.subs = [
    {
      id: uid(), name: 'Claude Pro', amount: 20, currency: 'USD', cycle: 'monthly',
      customDays: null, next: inDays(2), category: 'AI & Tools', status: 'active',
      emoji: '✴️', color: '#e7c56d', method: 'Visa •• 4421', notes: 'Example — tap to edit or delete.',
      start: null, url: 'https://claude.ai',
    },
    {
      id: uid(), name: 'Netflix', amount: 55.99, currency: 'RON', cycle: 'monthly',
      customDays: null, next: inDays(11), category: 'Streaming', status: 'active',
      emoji: '🎬', color: '#ff9e7d', method: '', notes: 'Example subscription.', start: null, url: '',
    },
    {
      id: uid(), name: 'Spotify (yearly)', amount: 59.99, currency: 'EUR', cycle: 'yearly',
      customDays: null, next: inDays(64), category: 'Streaming', status: 'active',
      emoji: '🎧', color: '#82e0aa', method: '', notes: 'Example subscription.', start: null, url: '',
    },
  ];
  state.seeded = true;
  save();
}

/* ---------- small utils ---------- */

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function toISO(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function fromISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }
function addMonths(d, n) {
  const day = d.getDate();
  const r = new Date(d.getFullYear(), d.getMonth() + n, day);
  if (r.getDate() !== day) return new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
  return r;
}
function daysUntil(iso) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((fromISO(iso) - t) / 86400000);
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- currency & cycle math ---------- */

function rateOf(code) {
  const c = state.currencies.find(c => c.code === code);
  return c ? c.rate : 1;
}

function monthlyFactor(sub) {
  switch (sub.cycle) {
    case 'monthly': return 1;
    case 'yearly': return 1 / 12;
    case 'quarterly': return 1 / 3;
    case 'weekly': return 52 / 12;
    case 'custom': {
      const d = Math.max(1, Number(sub.customDays) || 30);
      return (365.25 / d) / 12;
    }
    default: return 1;
  }
}

function monthlyRON(sub) { return sub.amount * rateOf(sub.currency) * monthlyFactor(sub); }

function advanceCycle(iso, sub) {
  const d = fromISO(iso);
  switch (sub.cycle) {
    case 'monthly': return toISO(addMonths(d, 1));
    case 'yearly': return toISO(addMonths(d, 12));
    case 'quarterly': return toISO(addMonths(d, 3));
    case 'weekly': return toISO(addDays(d, 7));
    case 'custom': return toISO(addDays(d, Math.max(1, Number(sub.customDays) || 30)));
    default: return toISO(addMonths(d, 1));
  }
}

/* Roll overdue payment dates forward so "next payment" is always in the future. */
function rollDates() {
  let changed = false;
  for (const sub of state.subs) {
    let guard = 0;
    while (daysUntil(sub.next) < 0 && guard++ < 400) {
      sub.next = advanceCycle(sub.next, sub);
      changed = true;
    }
  }
  if (changed) save();
}

/* ---------- formatting ---------- */

const nfRON0 = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 });
const nfRON2 = new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function fmtRON(n, decimals = 0) { return (decimals ? nfRON2 : nfRON0).format(n); }

function fmtNative(amount, code) {
  try {
    return new Intl.NumberFormat('ro-RO', { style: 'currency', currency: code, currencyDisplay: 'code' }).format(amount);
  } catch (e) {
    return nfRON2.format(amount) + ' ' + code;
  }
}

const CYCLE_LABEL = { monthly: '/ mo', yearly: '/ yr', weekly: '/ wk', quarterly: '/ qtr' };
function cycleLabel(sub) {
  return sub.cycle === 'custom' ? `/ ${sub.customDays}d` : (CYCLE_LABEL[sub.cycle] || '');
}

function fmtDate(iso) {
  return fromISO(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
function fmtDateLong(iso) {
  return fromISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
function daysLabel(n) {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `in ${n} days`;
}

function catColor(name) {
  const i = state.categories.indexOf(name);
  return PALETTE[(i >= 0 ? i : state.categories.length) % PALETTE.length];
}

/* ---------- motion helpers ---------- */

function isCalm() {
  if (state.settings.calm !== null) return state.settings.calm;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyCalm() { document.body.classList.toggle('calm', isCalm()); }

function countUp(el, target, decimals = 0, dur = 1400) {
  if (isCalm() || dur === 0) { el.textContent = fmtRON(target, decimals); return; }
  const start = performance.now();
  const from = 0;
  function frame(now) {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 4);
    el.textContent = fmtRON(from + (target - from) * eased, decimals);
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const revealObserver = new IntersectionObserver(entries => {
  for (const en of entries) {
    if (en.isIntersecting) { en.target.classList.add('in'); revealObserver.unobserve(en.target); }
  }
}, { threshold: 0.08 });

function stageEntrance() {
  $$('#view-dashboard [data-reveal]').forEach((el, i) => {
    el.style.transitionDelay = (i * 90) + 'ms';
    revealObserver.observe(el);
  });
}

/* ---------- toast ---------- */

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- dashboard ---------- */

let firstDashRender = true;

function renderDashboard() {
  const active = state.subs.filter(s => s.status === 'active');
  const monthly = active.reduce((t, s) => t + monthlyRON(s), 0);
  const yearly = monthly * 12;

  $('#masthead-date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const dur = firstDashRender ? 1400 : 0;
  countUp($('#hero-monthly'), monthly, monthly < 100 ? 2 : 0, dur);
  $('#hero-yearly').textContent = fmtRON(yearly);
  $('#hero-count').textContent = String(active.length);
  $('#hero-daily').textContent = fmtRON(yearly / 365.25, yearly / 365.25 < 10 ? 2 : 0);

  renderUpcoming(active);
  renderDonut(active, monthly);
  renderStats(active);

  if (firstDashRender) { stageEntrance(); firstDashRender = false; }
}

function renderUpcoming(active) {
  const wrap = $('#upcoming-list');
  const soon = active
    .map(s => ({ s, d: daysUntil(s.next) }))
    .filter(x => x.d >= 0 && x.d <= 7)
    .sort((a, b) => a.d - b.d);

  if (!soon.length) {
    wrap.innerHTML = '<div class="upcoming-empty">A quiet week — nothing renews in the next 7 days.</div>';
    return;
  }
  wrap.innerHTML = soon.map(({ s, d }) => `
    <button class="up-item ${d <= 3 ? 'soon-3' : 'soon-7'}" data-id="${s.id}">
      <span class="up-emoji" style="${s.color ? `background:${esc(s.color)}22` : ''}">${esc(s.emoji || s.name[0].toUpperCase())}</span>
      <span class="up-info">
        <span class="up-name">${esc(s.name)}</span>
        <span class="up-date">${fmtDateLong(s.next)}</span>
      </span>
      <span class="up-right">
        <span class="up-amount">${fmtNative(s.amount, s.currency)}</span><br>
        <span class="up-days">${daysLabel(d)}</span>
      </span>
    </button>`).join('');
  wrap.querySelectorAll('.up-item').forEach(el =>
    el.addEventListener('click', () => openEditor(el.dataset.id)));
}

function renderDonut(active, monthly) {
  const byCat = new Map();
  for (const s of active) {
    byCat.set(s.category, (byCat.get(s.category) || 0) + monthlyRON(s));
  }
  const entries = [...byCat.entries()].sort((a, b) => b[1] - a[1]);

  $('#donut-total').textContent = fmtRON(monthly);
  const g = $('#donut-segs');
  const legend = $('#donut-legend');
  const R = 80, C = 2 * Math.PI * R;
  const gap = entries.length > 1 ? 3 : 0;

  let html = `<circle class="track" cx="100" cy="100" r="${R}"></circle>`;
  let offset = 0;
  for (const [cat, val] of entries) {
    const frac = monthly > 0 ? val / monthly : 0;
    const len = Math.max(0, frac * C - gap);
    html += `<circle class="seg" cx="100" cy="100" r="${R}" stroke="${catColor(cat)}"
      stroke-dasharray="0 ${C}" data-target="${len} ${C - len}"
      stroke-dashoffset="${-offset}"></circle>`;
    offset += frac * C;
  }
  g.innerHTML = html;
  // sweep in on next frame so the CSS transition animates from 0
  requestAnimationFrame(() => requestAnimationFrame(() => {
    g.querySelectorAll('.seg').forEach(c => c.setAttribute('stroke-dasharray', c.dataset.target));
  }));

  legend.innerHTML = entries.length
    ? entries.map(([cat, val]) => `
      <li>
        <span class="legend-dot" style="background:${catColor(cat)}"></span>
        <span class="legend-name">${esc(cat)}</span>
        <span class="legend-val">${fmtRON(val)} lei</span>
        <span class="legend-pct">${monthly > 0 ? Math.round(val / monthly * 100) : 0}%</span>
      </li>`).join('')
    : '<li><span class="legend-name" style="color:var(--faint)">Nothing active yet — add a subscription.</span></li>';
}

function renderStats(active) {
  const exp = $('#stat-expensive'), nxt = $('#stat-next');
  if (!active.length) {
    exp.querySelector('.stat-main').textContent = '—';
    exp.querySelector('.stat-sub').textContent = 'no active subs';
    nxt.querySelector('.stat-main').textContent = '—';
    nxt.querySelector('.stat-sub').textContent = 'no renewals';
    return;
  }
  const heaviest = [...active].sort((a, b) => monthlyRON(b) - monthlyRON(a))[0];
  exp.querySelector('.stat-main').textContent = heaviest.name;
  exp.querySelector('.stat-sub').textContent = `${fmtRON(monthlyRON(heaviest))} lei / mo`;

  const next = [...active].sort((a, b) => daysUntil(a.next) - daysUntil(b.next))[0];
  nxt.querySelector('.stat-main').textContent = next.name;
  nxt.querySelector('.stat-sub').textContent = `${fmtDate(next.next)} · ${daysLabel(daysUntil(next.next))}`;
}

/* ---------- subscription list ---------- */

const listState = { cat: 'all', status: 'all', sort: 'cost' };

function renderList() {
  // category filter chips
  const chips = ['all', ...state.categories];
  $('#filter-cats').innerHTML = chips.map(c =>
    `<button class="chip ${listState.cat === c ? 'active' : ''}" data-cat="${esc(c)}">${c === 'all' ? 'All' : esc(c)}</button>`).join('');
  $('#filter-cats').querySelectorAll('.chip').forEach(el =>
    el.addEventListener('click', () => { listState.cat = el.dataset.cat; renderList(); }));

  let subs = state.subs.slice();
  if (listState.cat !== 'all') subs = subs.filter(s => s.category === listState.cat);
  if (listState.status !== 'all') subs = subs.filter(s => s.status === listState.status);

  const sorters = {
    cost: (a, b) => monthlyRON(b) - monthlyRON(a),
    date: (a, b) => daysUntil(a.next) - daysUntil(b.next),
    name: (a, b) => a.name.localeCompare(b.name),
    category: (a, b) => a.category.localeCompare(b.category) || monthlyRON(b) - monthlyRON(a),
  };
  subs.sort(sorters[listState.sort] || sorters.cost);

  const activeAll = state.subs.filter(s => s.status === 'active');
  const totalM = activeAll.reduce((t, s) => t + monthlyRON(s), 0);
  $('#subs-summary').textContent = `${activeAll.length} active · ${fmtRON(totalM)} lei / month`;

  const wrap = $('#sub-list');
  if (!subs.length) {
    wrap.innerHTML = `<div class="list-empty">${state.subs.length ? 'Nothing matches these filters.' : 'The ledger is empty.<br>Tap + to add your first subscription.'}</div>`;
    return;
  }
  wrap.innerHTML = subs.map(s => {
    const d = daysUntil(s.next);
    const alert = s.status === 'active' ? (d <= 3 ? 'soon-3' : d <= 7 ? 'soon-7' : '') : '';
    return `
    <button class="sub-row ${s.status === 'paused' ? 'paused' : ''} ${alert}" data-id="${s.id}">
      <span class="accent-bar" style="background:${esc(s.color || catColor(s.category))}"></span>
      <span class="sub-emoji" style="${s.color ? `background:${esc(s.color)}22` : ''}">${esc(s.emoji || s.name[0].toUpperCase())}</span>
      <span class="sub-info">
        <span class="sub-name">${esc(s.name)}</span>
        <span class="sub-meta">${esc(s.category)} · ${fmtDate(s.next)} ${s.status === 'active' ? '· ' + daysLabel(d) : ''}</span>
      </span>
      <span class="sub-right">
        <span class="sub-native">${fmtNative(s.amount, s.currency)} <small style="color:var(--faint)">${cycleLabel(s)}</small></span>
        <div class="sub-ron">${s.status === 'paused' ? '<span class="sub-paused-tag">paused</span>' : `≈ ${fmtRON(monthlyRON(s))} lei / mo`}</div>
      </span>
    </button>`;
  }).join('');
  wrap.querySelectorAll('.sub-row').forEach(el =>
    el.addEventListener('click', () => openEditor(el.dataset.id)));
}

/* ---------- editor sheet ---------- */

let editingId = null;
let chosenColor = null;
let deleteArmed = false;

function fillCurrencySelect() {
  $('#f-currency').innerHTML = state.currencies.map(c =>
    `<option value="${esc(c.code)}">${esc(c.code)}</option>`).join('');
}
function fillCategorySelect() {
  $('#f-category').innerHTML = state.categories.map(c =>
    `<option value="${esc(c)}">${esc(c)}</option>`).join('');
}
function fillSwatches() {
  $('#f-swatches').innerHTML = SWATCHES.map(c => `
    <button type="button" class="swatch ${c === chosenColor ? 'active' : ''}"
      data-color="${c || ''}"
      style="background:${c || 'transparent'};${c ? '' : 'border:2px dashed var(--faint)'}"
      aria-label="${c ? 'Color ' + c : 'No color'}"></button>`).join('');
  $('#f-swatches').querySelectorAll('.swatch').forEach(el =>
    el.addEventListener('click', () => { chosenColor = el.dataset.color || null; fillSwatches(); }));
}

function openEditor(id) {
  editingId = id || null;
  deleteArmed = false;
  const sub = id ? state.subs.find(s => s.id === id) : null;
  fillCurrencySelect();
  fillCategorySelect();

  $('#sheet-title').textContent = sub ? 'Edit subscription' : 'New subscription';
  $('#f-id').value = sub ? sub.id : '';
  $('#f-name').value = sub ? sub.name : '';
  $('#f-amount').value = sub ? sub.amount : '';
  $('#f-currency').value = sub ? sub.currency : 'RON';
  $('#f-cycle').value = sub ? sub.cycle : 'monthly';
  $('#f-days').value = sub && sub.customDays ? sub.customDays : '';
  $('#f-days-wrap').hidden = ($('#f-cycle').value !== 'custom');
  $('#f-next').value = sub ? sub.next : toISO(addMonths(new Date(), 1));
  $('#f-category').value = sub ? sub.category : 'Other';
  $('#f-active').checked = sub ? sub.status === 'active' : true;
  $('#f-emoji').value = sub ? (sub.emoji || '') : '';
  $('#f-method').value = sub ? (sub.method || '') : '';
  $('#f-start').value = sub ? (sub.start || '') : '';
  $('#f-url').value = sub ? (sub.url || '') : '';
  $('#f-notes').value = sub ? (sub.notes || '') : '';
  chosenColor = sub ? (sub.color || null) : null;
  fillSwatches();

  const editActions = $('#edit-only-actions');
  editActions.hidden = !sub;
  if (sub) {
    $('#btn-toggle-pause').textContent = sub.status === 'active' ? 'Pause' : 'Resume';
    const del = $('#btn-delete');
    del.textContent = 'Delete';
    del.classList.remove('confirm-armed');
  }
  $('.more').removeAttribute('open');

  $('#sheet-backdrop').classList.add('open');
  $('#editor-sheet').classList.add('open');
}

function closeEditor() {
  $('#sheet-backdrop').classList.remove('open');
  $('#editor-sheet').classList.remove('open');
  editingId = null;
}

function submitEditor(e) {
  e.preventDefault();
  const name = $('#f-name').value.trim();
  const amount = parseFloat($('#f-amount').value);
  const next = $('#f-next').value;
  const cycle = $('#f-cycle').value;
  const days = parseInt($('#f-days').value, 10);

  if (!name) return toast('Give it a name');
  if (!(amount >= 0) || isNaN(amount)) return toast('Enter a valid amount');
  if (!next) return toast('Pick the next payment date');
  if (cycle === 'custom' && (!days || days < 1)) return toast('How many days between payments?');

  const data = {
    name, amount, next, cycle,
    currency: $('#f-currency').value,
    customDays: cycle === 'custom' ? days : null,
    category: $('#f-category').value,
    status: $('#f-active').checked ? 'active' : 'paused',
    emoji: $('#f-emoji').value.trim(),
    color: chosenColor,
    method: $('#f-method').value.trim(),
    start: $('#f-start').value || null,
    url: $('#f-url').value.trim(),
    notes: $('#f-notes').value.trim(),
  };

  if (editingId) {
    const sub = state.subs.find(s => s.id === editingId);
    Object.assign(sub, data);
    toast(`${name} updated`);
  } else {
    state.subs.push(Object.assign({ id: uid() }, data));
    toast(`${name} added to the ledger`);
  }
  save();
  closeEditor();
  renderAll();
}

function deleteEditing() {
  const del = $('#btn-delete');
  if (!deleteArmed) {
    deleteArmed = true;
    del.textContent = 'Tap again to delete';
    del.classList.add('confirm-armed');
    setTimeout(() => {
      deleteArmed = false;
      del.textContent = 'Delete';
      del.classList.remove('confirm-armed');
    }, 3000);
    return;
  }
  const sub = state.subs.find(s => s.id === editingId);
  state.subs = state.subs.filter(s => s.id !== editingId);
  save();
  closeEditor();
  renderAll();
  toast(`${sub ? sub.name : 'Subscription'} deleted`);
}

function togglePauseEditing() {
  const sub = state.subs.find(s => s.id === editingId);
  if (!sub) return;
  sub.status = sub.status === 'active' ? 'paused' : 'active';
  save();
  closeEditor();
  renderAll();
  toast(sub.status === 'paused' ? `${sub.name} paused — excluded from totals` : `${sub.name} resumed`);
}

/* ---------- settings ---------- */

function renderSettings() {
  // exchange rates
  const wrap = $('#rate-list');
  wrap.innerHTML = state.currencies.filter(c => c.code !== 'RON').map(c => {
    const used = state.subs.some(s => s.currency === c.code);
    return `
    <div class="rate-row">
      <span class="rate-code">${esc(c.code)}</span>
      <span class="rate-eq">1 ${esc(c.code)} =</span>
      <input type="number" step="0.0001" min="0" inputmode="decimal" value="${c.rate}" data-code="${esc(c.code)}">
      <button class="rate-del" data-code="${esc(c.code)}" title="${used ? 'In use' : 'Remove'}" ${used ? 'disabled style="opacity:.25"' : ''}>✕</button>
    </div>`;
  }).join('') || '<p class="fine">Only RON — add a currency below.</p>';

  wrap.querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
    const v = parseFloat(inp.value);
    if (!(v > 0)) { toast('Rate must be positive'); renderSettings(); return; }
    state.currencies.find(c => c.code === inp.dataset.code).rate = v;
    state.settings.ratesUpdated = Date.now();
    save(); renderAll();
    toast(`1 ${inp.dataset.code} = ${v} RON saved`);
  }));
  wrap.querySelectorAll('.rate-del').forEach(btn => btn.addEventListener('click', () => {
    if (btn.disabled) return;
    state.currencies = state.currencies.filter(c => c.code !== btn.dataset.code);
    save(); renderSettings();
  }));

  $('#rates-updated').textContent = state.settings.ratesUpdated
    ? 'Rates last updated ' + new Date(state.settings.ratesUpdated).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Using built-in default rates — edit them, or refresh online.';

  // categories
  const cats = $('#category-list');
  cats.innerHTML = state.categories.map(c => `
    <div class="cat-edit-row">
      <span class="legend-dot" style="background:${catColor(c)}"></span>
      <span>${esc(c)}</span>
      ${c === 'Other' ? '' : `<button class="cat-del" data-cat="${esc(c)}">✕</button>`}
    </div>`).join('');
  cats.querySelectorAll('.cat-del').forEach(btn => btn.addEventListener('click', () => {
    const cat = btn.dataset.cat;
    const used = state.subs.filter(s => s.category === cat).length;
    state.categories = state.categories.filter(c => c !== cat);
    state.subs.forEach(s => { if (s.category === cat) s.category = 'Other'; });
    save(); renderAll();
    toast(used ? `${cat} removed — ${used} moved to Other` : `${cat} removed`);
  }));

  $('#toggle-calm').checked = isCalm();
}

function addCurrency() {
  const code = (prompt('Currency code (e.g. CHF, SEK, JPY):') || '').trim().toUpperCase();
  if (!code) return;
  if (!/^[A-Z]{3,5}$/.test(code)) return toast('Use a 3-letter code like CHF');
  if (state.currencies.some(c => c.code === code)) return toast(code + ' already exists');
  const rate = parseFloat(prompt(`1 ${code} = how many RON?`) || '');
  if (!(rate > 0)) return toast('Rate must be a positive number');
  state.currencies.push({ code, rate });
  save(); renderSettings();
  toast(code + ' added');
}

function addCategory() {
  const name = (prompt('New category name:') || '').trim();
  if (!name) return;
  if (state.categories.some(c => c.toLowerCase() === name.toLowerCase())) return toast('That category exists');
  state.categories.splice(state.categories.length - 1, 0, name); // keep Other last
  save(); renderAll();
  toast(name + ' added');
}

async function refreshRates(manual) {
  if (!navigator.onLine) { if (manual) toast('You are offline — rates unchanged'); return; }
  try {
    const btn = $('#btn-refresh-rates');
    if (manual) btn.textContent = '↻ Fetching…';
    const res = await fetch(RATES_API, { cache: 'no-store' });
    const data = await res.json();
    if (!data || data.result !== 'success' || !data.rates) throw new Error('bad payload');
    let updated = 0;
    for (const c of state.currencies) {
      if (c.code === 'RON') continue;
      const perRON = data.rates[c.code]; // 1 RON = perRON units of c
      if (perRON > 0) { c.rate = +(1 / perRON).toFixed(4); updated++; }
    }
    state.settings.ratesUpdated = Date.now();
    save(); renderAll(); renderSettings();
    if (manual) toast(`Updated ${updated} rate${updated === 1 ? '' : 's'}`);
  } catch (e) {
    if (manual) toast('Could not fetch rates — using saved ones');
  } finally {
    const btn = $('#btn-refresh-rates');
    if (btn) btn.textContent = '↻ Refresh online';
  }
}

/* ---------- backup / restore ---------- */

function exportJSON() {
  const payload = Object.assign({ app: 'nocturne', exportedAt: new Date().toISOString() }, state);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'nocturne-backup-' + toISO(new Date()) + '.json';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  toast('Backup downloaded');
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const subs = Array.isArray(data) ? data : data.subs;
      if (!Array.isArray(subs)) throw new Error('no subs array');
      const clean = subs.filter(s => s && s.name && s.amount != null && s.currency && s.cycle && s.next)
        .map(s => Object.assign({
          id: uid(), customDays: null, category: 'Other', status: 'active',
          emoji: '', color: null, method: '', start: null, url: '', notes: '',
        }, s, { amount: Number(s.amount) }));
      if (!clean.length) throw new Error('empty');
      if (!confirm(`Replace current data with ${clean.length} subscription${clean.length === 1 ? '' : 's'} from this backup?`)) return;
      state.subs = clean;
      if (data.currencies && Array.isArray(data.currencies) && data.currencies.some(c => c.code === 'RON')) {
        state.currencies = data.currencies.filter(c => c.code && c.rate > 0);
      }
      if (Array.isArray(data.categories) && data.categories.length) {
        state.categories = data.categories.map(String);
        if (!state.categories.includes('Other')) state.categories.push('Other');
      }
      // make sure every sub's currency & category exist
      for (const s of state.subs) {
        if (!state.currencies.some(c => c.code === s.currency)) state.currencies.push({ code: s.currency, rate: 1 });
        if (!state.categories.includes(s.category)) s.category = 'Other';
      }
      state.seeded = true;
      save(); rollDates(); renderAll(); renderSettings();
      toast(`Restored ${clean.length} subscription${clean.length === 1 ? '' : 's'}`);
    } catch (e) {
      toast('That file is not a valid Nocturne backup');
    }
  };
  reader.readAsText(file);
}

let wipeArmed = false;
function wipeAll() {
  const btn = $('#btn-wipe');
  if (!wipeArmed) {
    wipeArmed = true;
    btn.textContent = 'Tap again to erase everything';
    btn.classList.add('confirm-armed');
    setTimeout(() => { wipeArmed = false; btn.textContent = 'Erase everything'; btn.classList.remove('confirm-armed'); }, 3500);
    return;
  }
  state = DEFAULT_STATE();
  state.seeded = true; // do not re-seed examples after an intentional wipe
  save(); renderAll(); renderSettings();
  btn.textContent = 'Erase everything';
  btn.classList.remove('confirm-armed');
  wipeArmed = false;
  toast('Everything erased. A clean slate.');
}

/* ---------- navigation ---------- */

function switchView(id) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === id));
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === id));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  if (id === 'view-subs') renderList();
  if (id === 'view-settings') renderSettings();
  if (id === 'view-dashboard') renderDashboard();
}

function renderAll() {
  renderDashboard();
  renderList();
}

/* ---------- PWA install ---------- */

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredInstall = e;
  $('#install-chapter').hidden = false;
});

/* ---------- wire up ---------- */

function init() {
  seed();
  rollDates();
  applyCalm();

  // nav
  $$('.tab').forEach(t => t.addEventListener('click', () => switchView(t.dataset.view)));
  $('#btn-add').addEventListener('click', () => openEditor(null));

  // editor
  $('#editor-form').addEventListener('submit', submitEditor);
  $('#btn-sheet-close').addEventListener('click', closeEditor);
  $('#sheet-backdrop').addEventListener('click', closeEditor);
  $('#btn-delete').addEventListener('click', deleteEditing);
  $('#btn-toggle-pause').addEventListener('click', togglePauseEditing);
  $('#f-cycle').addEventListener('change', () => {
    $('#f-days-wrap').hidden = ($('#f-cycle').value !== 'custom');
  });

  // list controls
  $('#filter-status').querySelectorAll('.seg-btn').forEach(btn =>
    btn.addEventListener('click', () => {
      $('#filter-status').querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      listState.status = btn.dataset.status;
      renderList();
    }));
  $('#sort-select').addEventListener('change', e => { listState.sort = e.target.value; renderList(); });

  // settings
  $('#btn-add-currency').addEventListener('click', addCurrency);
  $('#btn-refresh-rates').addEventListener('click', () => refreshRates(true));
  $('#btn-add-category').addEventListener('click', addCategory);
  $('#toggle-calm').addEventListener('change', e => {
    state.settings.calm = e.target.checked;
    save(); applyCalm();
    toast(e.target.checked ? 'Calm mode on' : 'Full motion on');
  });
  $('#btn-export').addEventListener('click', exportJSON);
  $('#btn-import').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', e => {
    if (e.target.files[0]) importJSON(e.target.files[0]);
    e.target.value = '';
  });
  $('#btn-wipe').addEventListener('click', wipeAll);
  $('#btn-install').addEventListener('click', async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    $('#install-chapter').hidden = true;
  });

  // silent daily-ish rate refresh (never blocks, never breaks offline)
  const last = state.settings.ratesUpdated || 0;
  if (navigator.onLine && Date.now() - last > 24 * 3600 * 1000) refreshRates(false);

  renderAll();

  // service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline install still works next time */ });
  }
}

document.addEventListener('DOMContentLoaded', init);
