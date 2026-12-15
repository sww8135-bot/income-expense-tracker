'use strict';
/* ==========================================================
   MoneyFlow - เว็บรายรับรายจ่าย (HTML + CSS + Vanilla JS)
   เก็บข้อมูลใน LocalStorage / กราฟด้วย Chart.js
   ========================================================== */

const STORE = 'moneyflow_v1';

/* ---------- หมวดหมู่ ---------- */
const CATS = {
  expense: [
    { n: 'อาหาร',        i: '🍜', c: '#f97316' },
    { n: 'เดินทาง',      i: '🚌', c: '#3b82f6' },
    { n: 'ช้อปปิ้ง',     i: '🛍️', c: '#ec4899' },
    { n: 'บิล/ค่าน้ำไฟ', i: '💡', c: '#eab308' },
    { n: 'ที่พัก',       i: '🏠', c: '#8b5cf6' },
    { n: 'บันเทิง',      i: '🎮', c: '#14b8a6' },
    { n: 'สุขภาพ',       i: '💊', c: '#ef4444' },
    { n: 'การศึกษา',     i: '📚', c: '#06b6d4' },
    { n: 'อื่นๆ',        i: '📦', c: '#94a3b8' }
  ],
  income: [
    { n: 'เงินเดือน', i: '💼', c: '#10b981' },
    { n: 'ฟรีแลนซ์',  i: '💻', c: '#3b82f6' },
    { n: 'โบนัส',     i: '🎁', c: '#f59e0b' },
    { n: 'ลงทุน',     i: '📈', c: '#8b5cf6' },
    { n: 'ขายของ',    i: '🏷️', c: '#ec4899' },
    { n: 'อื่นๆ',      i: '💰', c: '#94a3b8' }
  ]
};
const findCat = (type, name) =>
  CATS[type].find(c => c.n === name) || { n: name, i: '❔', c: '#94a3b8' };

/* ---------- Helpers ---------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthOf = d => d.slice(0, 7);
const shiftMonth = (m, delta) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const daysInMonth = m => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const monthLabel = m => new Date(m + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
const dateLabel = d => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
const sum = a => a.reduce((s, t) => s + t.amount, 0);
const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* ---------- State ---------- */
const defaults = {
  tx: [],
  budgets: {},
  goal: { name: '', target: 0 },
  settings: { theme: 'light', accent: 'violet', saver: false, autoSaver: true, currency: '฿' }
};

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE));
    if (!d) return structuredClone(defaults);
    return {
      ...structuredClone(defaults), ...d,
      settings: { ...defaults.settings, ...(d.settings || {}) },
      goal: { ...defaults.goal, ...(d.goal || {}) }
    };
  } catch { return structuredClone(defaults); }
}
let state = load();
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { toast('บันทึกข้อมูลไม่สำเร็จ (พื้นที่เต็ม?)'); } };

let curMonth = todayStr().slice(0, 7);
let activeTab = 'dashboard';

const fmt = n => {
  const v = Math.abs(n);
  const s = v.toLocaleString('th-TH', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
  return (n < 0 ? '-' : '') + state.settings.currency + s;
};

/* ---------- Toast ---------- */
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

/* ==========================================================
   Settings / Theme / Power saver
   ========================================================== */
const mq = window.matchMedia('(prefers-color-scheme: dark)');

function applySettings() {
  const s = state.settings;
  const root = document.documentElement;
  let theme = s.theme === 'auto' ? (mq.matches ? 'dark' : 'light') : s.theme;
  if (s.saver) theme = 'dark';
  root.dataset.theme = theme;
  root.dataset.accent = s.accent;
  root.classList.toggle('saver', s.saver);

  $$('#themeBtns button').forEach(b => b.classList.toggle('active', b.dataset.theme === s.theme));
  $$('#accentBtns button').forEach(b => b.classList.toggle('active', b.dataset.accent === s.accent));
  $('#swSaver').checked = s.saver;
  $('#swAuto').checked = s.autoSaver;
  $('#selCurrency').value = s.currency;
  $('#saverState').textContent = s.saver ? 'เปิด' : 'ปิด';
  $('#btnSaver').style.outline = s.saver ? '2px solid var(--a1)' : 'none';

  const meta = $('meta[name=theme-color]');
  if (meta) meta.content = s.saver ? '#000000' : (theme === 'dark' ? '#0e0d1a' : cssv('--a1') || '#7c3aed');
}

function setSaver(on, silent) {
  state.settings.saver = on;
  save(); applySettings(); renderAll();
  if (!silent) toast(on ? '🔋 เปิดโหมดประหยัดพลังงานแล้ว' : 'ปิดโหมดประหยัดพลังงานแล้ว');
}

mq.addEventListener?.('change', applySettings);

// เปิดโหมดประหยัดอัตโนมัติเมื่อแบตต่ำ
if (navigator.getBattery) {
  navigator.getBattery().then(bat => {
    const check = () => {
      if (state.settings.autoSaver && !state.settings.saver && !bat.charging && bat.level <= 0.2) {
        setSaver(true, true);
        toast('🔋 แบตเตอรี่ต่ำ เปิดโหมดประหยัดพลังงานให้อัตโนมัติ');
      }
    };
    bat.addEventListener('levelchange', check);
    bat.addEventListener('chargingchange', check);
    check();
  }).catch(() => {});
}

/* ==========================================================
   Data selectors
   ========================================================== */
const monthTx = m => state.tx.filter(t => monthOf(t.date) === m);
const ofType = (arr, type) => arr.filter(t => t.type === type);

function expenseByCat(arr) {
  const map = {};
  ofType(arr, 'expense').forEach(t => { map[t.category] = (map[t.category] || 0) + t.amount; });
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

/* ==========================================================
   Render: Summary
   ========================================================== */
function pctChange(cur, prev) {
  if (!prev) return cur ? { t: 'ไม่มีข้อมูลเดือนก่อน', cls: '' } : { t: '—', cls: '' };
  const p = ((cur - prev) / prev) * 100;
  return { p, t: `${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(0)}% จากเดือนก่อน` };
}

function renderSummary() {
  const cur = monthTx(curMonth), prev = monthTx(shiftMonth(curMonth, -1));
  const inc = sum(ofType(cur, 'income')), exp = sum(ofType(cur, 'expense'));
  const pInc = sum(ofType(prev, 'income')), pExp = sum(ofType(prev, 'expense'));
  const bal = inc - exp;
  const rate = inc > 0 ? Math.max(0, Math.min(100, (bal / inc) * 100)) : 0;

  $('#sumBalance').textContent = fmt(bal);
  $('#sumIncome').textContent = fmt(inc);
  $('#sumExpense').textContent = fmt(exp);
  $('#sumRate').textContent = rate.toFixed(0) + '%';
  $('#rateBar').style.width = rate + '%';
  $('#noteBalance').textContent = `${cur.length} รายการในเดือนนี้`;

  const ci = pctChange(inc, pInc), ce = pctChange(exp, pExp);
  const ni = $('#noteIncome'), ne = $('#noteExpense');
  ni.textContent = ci.t; ni.className = ci.p == null ? '' : (ci.p >= 0 ? 'up' : 'down');
  ne.textContent = ce.t; ne.className = ce.p == null ? '' : (ce.p <= 0 ? 'up' : 'down');
}

/* ---------- Insights ---------- */
function renderInsights() {
  const cur = monthTx(curMonth);
  const exps = ofType(cur, 'expense');
  const box = $('#insights');
  if (!exps.length) {
    box.innerHTML = `<div class="no-data"><span>🌱</span>เพิ่มรายจ่ายเพื่อดูข้อมูลเชิงลึก</div>`;
    return;
  }
  const total = sum(exps);
  const top = expenseByCat(cur)[0];
  const biggest = exps.reduce((a, b) => (b.amount > a.amount ? b : a));
  const isNow = curMonth === todayStr().slice(0, 7);
  const dim = daysInMonth(curMonth);
  const elapsed = isNow ? new Date().getDate() : dim;
  const avg = total / elapsed;
  const items = [
    { ic: findCat('expense', top[0]).i, t: `หมวดที่ใช้มากสุด: ${top[0]}`, s: `${fmt(top[1])} (${((top[1] / total) * 100).toFixed(0)}% ของรายจ่าย)` },
    { ic: '📅', t: `เฉลี่ยวันละ ${fmt(avg)}`, s: `คำนวณจาก ${elapsed} วัน` },
    { ic: '🔥', t: `รายจ่ายก้อนใหญ่สุด ${fmt(biggest.amount)}`, s: `${esc(biggest.note || biggest.category)} • ${dateLabel(biggest.date)}` }
  ];
  if (isNow) items.push({ ic: '🔮', t: `คาดการณ์สิ้นเดือน ≈ ${fmt(avg * dim)}`, s: 'ถ้าใช้จ่ายในอัตราเดิม' });
  box.innerHTML = items.map(x => `<div class="insight"><div class="ic">${x.ic}</div><div><b>${x.t}</b><small>${x.s}</small></div></div>`).join('');
}

/* ==========================================================
   Render: Transaction rows
   ========================================================== */
function txRow(t) {
  const cat = findCat(t.type, t.category);
  const sign = t.type === 'income' ? '+' : '-';
  return `
  <div class="tx">
    <div class="tx-ic" style="--c:${cat.c}">${cat.i}</div>
    <div class="tx-info"><b>${esc(t.note || t.category)}</b><small>${esc(t.category)} • ${dateLabel(t.date)}</small></div>
    <div class="tx-amt ${t.type === 'income' ? 'inc-text' : 'exp-text'}">${sign}${fmt(t.amount)}</div>
    <div class="tx-act">
      <button data-act="edit" data-id="${t.id}" title="แก้ไข">✏️</button>
      <button data-act="del" data-id="${t.id}" title="ลบ">🗑️</button>
    </div>
  </div>`;
}
const noData = (msg = 'ยังไม่มีรายการ') => `<div class="no-data"><span>📭</span>${msg}</div>`;

function renderRecent() {
  const list = [...monthTx(curMonth)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  $('#recentList').innerHTML = list.length ? list.map(txRow).join('') : noData('เดือนนี้ยังไม่มีรายการ กด “เพิ่มรายการ” เพื่อเริ่มต้น');
}

function renderTxList() {
  const q = $('#fSearch').value.trim().toLowerCase();
  const type = $('#fType').value, cat = $('#fCat').value, sort = $('#fSort').value, all = $('#fAll').checked;
  let list = all ? [...state.tx] : monthTx(curMonth);
  if (type !== 'all') list = list.filter(t => t.type === type);
  if (cat !== 'all') list = list.filter(t => t.category === cat);
  if (q) list = list.filter(t => `${t.note} ${t.category} ${t.amount}`.toLowerCase().includes(q));
  const sorters = {
    'date-desc': (a, b) => b.date.localeCompare(a.date),
    'date-asc': (a, b) => a.date.localeCompare(b.date),
    'amt-desc': (a, b) => b.amount - a.amount,
    'amt-asc': (a, b) => a.amount - b.amount
  };
  list.sort(sorters[sort]);
  const inc = sum(ofType(list, 'income')), exp = sum(ofType(list, 'expense'));
  $('#txCount').textContent = `${list.length} รายการ • รับ ${fmt(inc)} • จ่าย ${fmt(exp)}`;
  $('#txList').innerHTML = list.length ? list.map(txRow).join('') : noData('ไม่พบรายการที่ตรงกับตัวกรอง');
}

function fillCatFilter() {
  const names = [...new Set([...CATS.expense, ...CATS.income].map(c => c.n))];
  const keep = $('#fCat').value;
  $('#fCat').innerHTML = `<option value="all">ทุกหมวด</option>` + names.map(n => `<option>${n}</option>`).join('');
  $('#fCat').value = names.includes(keep) ? keep : 'all';
}

/* ==========================================================
   Render: Budget & Goal
   ========================================================== */
function renderBudget() {
  const spent = Object.fromEntries(expenseByCat(monthTx(curMonth)));
  let totalBud = 0, totalSpent = 0;
  $('#budgetGrid').innerHTML = CATS.expense.map(c => {
    const limit = Number(state.budgets[c.n]) || 0;
    const sp = spent[c.n] || 0;
    totalBud += limit; totalSpent += sp;
    const pct = limit ? Math.min(100, (sp / limit) * 100) : 0;
    const color = !limit ? 'var(--border)' : pct >= 100 ? 'var(--expense)' : pct >= 80 ? '#f59e0b' : 'var(--income)';
    const status = !limit ? 'ยังไม่ตั้งงบ' : sp > limit ? `เกินงบ ${fmt(sp - limit)}` : `เหลือ ${fmt(limit - sp)}`;
    return `
    <div class="bud">
      <div class="bud-top"><b>${c.i} ${c.n}</b>
        <input type="number" min="0" inputmode="decimal" placeholder="งบ" value="${limit || ''}" data-cat="${esc(c.n)}"></div>
      <div class="bar"><div style="width:${pct}%;background:${color}"></div></div>
      <small><span>ใช้ไป ${fmt(sp)}</span><span style="color:${!limit ? 'inherit' : sp > limit ? 'var(--expense)' : 'inherit'}">${status}</span></small>
    </div>`;
  }).join('');

  const tp = totalBud ? Math.min(100, (totalSpent / totalBud) * 100) : 0;
  $('#budgetTotal').innerHTML = totalBud
    ? `<b>งบรวม ${fmt(totalBud)}</b> • ใช้ไปแล้ว ${fmt(totalSpent)} (${tp.toFixed(0)}%)
       <div class="bar" style="margin-top:8px"><div style="width:${tp}%;background:${tp >= 100 ? 'var(--expense)' : 'var(--grad)'}"></div></div>`
    : `<span class="sub">ตั้งงบประมาณในแต่ละหมวดด้านล่างเพื่อติดตามการใช้จ่าย</span>`;

  // Goal: ยอดคงเหลือสะสมทั้งหมด / เป้าหมาย
  const saved = sum(ofType(state.tx, 'income')) - sum(ofType(state.tx, 'expense'));
  const target = Number(state.goal.target) || 0;
  const p = target ? Math.max(0, Math.min(100, (saved / target) * 100)) : 0;
  $('#goalRing').style.setProperty('--p', p);
  $('#goalPct').textContent = p.toFixed(0) + '%';
  $('#goalText').textContent = target
    ? `${state.goal.name || 'เป้าหมาย'}: สะสมแล้ว ${fmt(Math.max(0, saved))} จาก ${fmt(target)}${saved >= target ? ' 🎉 สำเร็จแล้ว!' : ` (อีก ${fmt(target - Math.max(0, saved))})`}`
    : 'ตั้งเป้าหมายเพื่อติดตามความคืบหน้า (คิดจากยอดรับ-จ่ายสะสมทั้งหมด)';
}

/* ==========================================================
   Charts
   ========================================================== */
const charts = {};
function mkChart(id, cfg) {
  charts[id]?.destroy();
  charts[id] = new Chart($('#' + id), cfg);
}
function baseOpts() {
  const s = state.settings.saver;
  return {
    responsive: true, maintainAspectRatio: false,
    animation: s ? false : { duration: 700 },
    devicePixelRatio: s ? 1 : window.devicePixelRatio,
    plugins: {
      legend: { labels: { color: cssv('--muted'), usePointStyle: true, font: { family: 'Prompt' } } },
      tooltip: { callbacks: { label: c => ` ${c.dataset.label ? c.dataset.label + ': ' : c.label + ': '}${fmt(c.parsed.y ?? c.parsed)}` } }
    }
  };
}
function axes() {
  const grid = { color: cssv('--border') }, ticks = { color: cssv('--muted'), font: { family: 'Prompt' } };
  return { x: { grid: { display: false }, ticks }, y: { grid, ticks, beginAtZero: true } };
}

function renderCharts() {
  if (typeof Chart === 'undefined') {
    $$('.chart-box').forEach(b => b.innerHTML = '<div class="empty" style="display:grid">โหลด Chart.js ไม่สำเร็จ (ตรวจสอบอินเทอร์เน็ต)</div>');
    return;
  }
  const saver = state.settings.saver;
  const cur = monthTx(curMonth);

  /* 1) Doughnut: expense by category */
  const byCat = expenseByCat(cur);
  $('#emptyCat').style.display = byCat.length ? 'none' : 'grid';
  $('#chartCat').style.display = byCat.length ? 'block' : 'none';
  if (byCat.length) {
    const opt = baseOpts();
    opt.cutout = '62%';
    opt.plugins.legend.position = 'bottom';
    opt.plugins.tooltip.callbacks.label = c => ` ${c.label}: ${fmt(c.parsed)}`;
    mkChart('chartCat', {
      type: 'doughnut',
      data: {
        labels: byCat.map(x => x[0]),
        datasets: [{ data: byCat.map(x => x[1]), backgroundColor: byCat.map(x => findCat('expense', x[0]).c), borderWidth: 0, hoverOffset: saver ? 0 : 8 }]
      },
      options: opt
    });
  } else charts.chartCat?.destroy();

  /* 2) Bar: 6-month income vs expense */
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(curMonth, i - 5));
  const opt2 = baseOpts(); opt2.scales = axes();
  mkChart('chartTrend', {
    type: 'bar',
    data: {
      labels: months.map(monthLabel),
      datasets: [
        { label: 'รายรับ', data: months.map(m => sum(ofType(monthTx(m), 'income'))), backgroundColor: cssv('--income'), borderRadius: 8, maxBarThickness: 28 },
        { label: 'รายจ่าย', data: months.map(m => sum(ofType(monthTx(m), 'expense'))), backgroundColor: cssv('--expense'), borderRadius: 8, maxBarThickness: 28 }
      ]
    },
    options: opt2
  });

  /* 3) Line: running balance per day */
  const dim = daysInMonth(curMonth);
  const net = Array(dim).fill(0);
  cur.forEach(t => { net[Number(t.date.slice(8, 10)) - 1] += t.type === 'income' ? t.amount : -t.amount; });
  let run = 0;
  const running = net.map(v => (run += v));
  const opt3 = baseOpts(); opt3.scales = axes();
  opt3.scales.y.beginAtZero = false;
  opt3.plugins.legend.display = false;
  opt3.elements = { point: { radius: saver ? 0 : 2 } };
  const a1 = cssv('--a1');
  mkChart('chartDaily', {
    type: 'line',
    data: {
      labels: Array.from({ length: dim }, (_, i) => i + 1),
      datasets: [{
        label: 'ยอดสะสม', data: running, borderColor: a1, borderWidth: 3,
        tension: saver ? 0 : 0.35, fill: !saver,
        backgroundColor: saver ? 'transparent' : (ctx => {
          const { ctx: c, chartArea } = ctx.chart;
          if (!chartArea) return a1;
          const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          g.addColorStop(0, a1 + '55'); g.addColorStop(1, a1 + '00');
          return g;
        })
      }]
    },
    options: opt3
  });
}

/* ==========================================================
   Render all
   ========================================================== */
function renderAll() {
  $('#monthInput').value = curMonth;
  renderSummary();
  renderInsights();
  renderRecent();
  renderTxList();
  renderBudget();
  if (activeTab === 'dashboard') renderCharts();
}

/* ==========================================================
   Tabs
   ========================================================== */
const titles = {
  dashboard: ['ภาพรวม', 'สรุปการเงินของคุณ'],
  transactions: ['รายการ', 'ค้นหา กรอง และจัดการรายการทั้งหมด'],
  budget: ['งบประมาณ', 'ควบคุมรายจ่ายและตั้งเป้าหมายการออม'],
  settings: ['ตั้งค่า', 'ปรับแต่งธีม โหมดประหยัดพลังงาน และข้อมูล']
};
function setTab(t) {
  activeTab = t;
  $$('.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + t));
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  $('#pageTitle').textContent = titles[t][0];
  $('#subTitle').textContent = titles[t][1];
  if (t === 'dashboard') renderCharts();
  window.scrollTo({ top: 0 });
}

/* ==========================================================
   Modal: add / edit
   ========================================================== */
let formType = 'expense';
function fillCategorySelect(selected) {
  $('#fCategory').innerHTML = CATS[formType].map(c => `<option value="${esc(c.n)}">${c.i} ${c.n}</option>`).join('');
  if (selected) $('#fCategory').value = selected;
}
function setFormType(t, selected) {
  formType = t;
  $$('#typeSeg button').forEach(b => b.classList.toggle('active', b.dataset.type === t));
  fillCategorySelect(selected);
}
function openModal(tx) {
  $('#modalTitle').textContent = tx ? 'แก้ไขรายการ' : 'เพิ่มรายการ';
  $('#txId').value = tx ? tx.id : '';
  setFormType(tx ? tx.type : 'expense', tx?.category);
  $('#fAmount').value = tx ? tx.amount : '';
  $('#fDate').value = tx ? tx.date : (curMonth === todayStr().slice(0, 7) ? todayStr() : curMonth + '-01');
  $('#fNote').value = tx ? tx.note : '';
  $('#modal').classList.add('open');
  $('#modal').setAttribute('aria-hidden', 'false');
  setTimeout(() => $('#fAmount').focus(), 50);
}
function closeModal() {
  $('#modal').classList.remove('open');
  $('#modal').setAttribute('aria-hidden', 'true');
}

$('#txForm').addEventListener('submit', e => {
  e.preventDefault();
  const amount = parseFloat($('#fAmount').value);
  if (!(amount > 0)) return toast('กรุณากรอกจำนวนเงินที่มากกว่า 0');
  if (!$('#fDate').value) return toast('กรุณาเลือกวันที่');
  const data = {
    type: formType, amount: Math.round(amount * 100) / 100,
    category: $('#fCategory').value, date: $('#fDate').value, note: $('#fNote').value.trim()
  };
  const id = $('#txId').value;
  if (id) {
    const i = state.tx.findIndex(t => t.id === id);
    if (i > -1) state.tx[i] = { ...state.tx[i], ...data };
    toast('✅ แก้ไขรายการแล้ว');
  } else {
    state.tx.push({ id: uid(), ...data });
    toast('✅ เพิ่มรายการแล้ว');
  }
  save();
  curMonth = monthOf(data.date);
  closeModal();
  renderAll();

  // เตือนเมื่อเกินงบ
  if (data.type === 'expense') {
    const limit = Number(state.budgets[data.category]) || 0;
    const spent = expenseByCat(monthTx(curMonth)).find(x => x[0] === data.category)?.[1] || 0;
    if (limit && spent > limit) setTimeout(() => toast(`⚠️ หมวด ${data.category} เกินงบแล้ว`), 600);
  }
});

/* ==========================================================
   Data: export / import / demo / clear
   ========================================================== */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportJson() {
  download(`moneyflow-backup-${todayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
  toast('⬇️ ดาวน์โหลดไฟล์สำรองแล้ว');
}
function exportCsv() {
  const rows = [['วันที่', 'ประเภท', 'หมวดหมู่', 'จำนวนเงิน', 'โน้ต']];
  [...state.tx].sort((a, b) => a.date.localeCompare(b.date)).forEach(t =>
    rows.push([t.date, t.type === 'income' ? 'รายรับ' : 'รายจ่าย', t.category, t.amount, t.note]));
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(`moneyflow-${todayStr()}.csv`, '\ufeff' + csv, 'text/csv;charset=utf-8');
  toast('📄 ส่งออก CSV แล้ว');
}
function importJson(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.tx)) throw 0;
      const valid = d.tx.filter(t => t && (t.type === 'income' || t.type === 'expense') && t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date))
        .map(t => ({ id: t.id || uid(), type: t.type, amount: Number(t.amount), category: String(t.category || 'อื่นๆ'), date: t.date, note: String(t.note || '') }));
      if (!confirm(`นำเข้า ${valid.length} รายการ? ข้อมูลปัจจุบันจะถูกแทนที่`)) return;
      state = { ...structuredClone(defaults), ...d, tx: valid, settings: { ...state.settings, ...(d.settings || {}) } };
      save(); applySettings(); renderAll(); toast('⬆️ นำเข้าข้อมูลสำเร็จ');
    } catch { toast('❌ ไฟล์ไม่ถูกต้อง'); }
  };
  r.readAsText(file);
}
function addDemo() {
  if (state.tx.length && !confirm('เพิ่มข้อมูลตัวอย่างต่อจากข้อมูลเดิม?')) return;
  const notes = {
    'อาหาร': ['ข้าวมันไก่', 'กาแฟ', 'หมูกระทะ', 'ก๋วยเตี๋ยว', 'ชานมไข่มุก'],
    'เดินทาง': ['ค่าน้ำมัน', 'BTS', 'แท็กซี่'], 'ช้อปปิ้ง': ['เสื้อผ้า', 'ของใช้'],
    'บิล/ค่าน้ำไฟ': ['ค่าไฟ', 'ค่าอินเทอร์เน็ต'], 'ที่พัก': ['ค่าเช่า'],
    'บันเทิง': ['ดูหนัง', 'Netflix'], 'สุขภาพ': ['ยา', 'ฟิตเนส'], 'การศึกษา': ['คอร์สออนไลน์'], 'อื่นๆ': ['เบ็ดเตล็ด']
  };
  const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const now = todayStr().slice(0, 7);
  for (let k = 2; k >= 0; k--) {
    const m = shiftMonth(now, -k), dim = daysInMonth(m);
    const last = k === 0 ? new Date().getDate() : dim;
    state.tx.push({ id: uid(), type: 'income', amount: rnd(22000, 28000), category: 'เงินเดือน', date: `${m}-01`, note: 'เงินเดือน' });
    if (Math.random() > .4) state.tx.push({ id: uid(), type: 'income', amount: rnd(2000, 7000), category: 'ฟรีแลนซ์', date: `${m}-${pad(rnd(5, Math.max(5, last)))}`, note: 'งานพิเศษ' });
    state.tx.push({ id: uid(), type: 'expense', amount: 6500, category: 'ที่พัก', date: `${m}-${pad(Math.min(3, last))}`, note: 'ค่าเช่า' });
    for (let i = 0; i < 22; i++) {
      const cat = ['อาหาร', 'อาหาร', 'อาหาร', 'เดินทาง', 'ช้อปปิ้ง', 'บิล/ค่าน้ำไฟ', 'บันเทิง', 'สุขภาพ', 'การศึกษา', 'อื่นๆ'][rnd(0, 9)];
      const amt = { 'อาหาร': [40, 280], 'เดินทาง': [30, 600], 'ช้อปปิ้ง': [200, 1800], 'บิล/ค่าน้ำไฟ': [300, 1500], 'บันเทิง': [100, 700], 'สุขภาพ': [100, 900], 'การศึกษา': [200, 1500], 'อื่นๆ': [50, 400] }[cat];
      const n = notes[cat];
      state.tx.push({ id: uid(), type: 'expense', amount: rnd(...amt), category: cat, date: `${m}-${pad(rnd(1, last))}`, note: n[rnd(0, n.length - 1)] });
    }
  }
  if (!Object.keys(state.budgets).length) state.budgets = { 'อาหาร': 5000, 'เดินทาง': 2000, 'ช้อปปิ้ง': 2500, 'บันเทิง': 1500 };
  save(); renderAll(); toast('🎲 เพิ่มข้อมูลตัวอย่างแล้ว');
}

/* ==========================================================
   Events
   ========================================================== */
$$('.nav-btn').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
$$('[data-goto]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.goto)));

$('#prevMonth').addEventListener('click', () => { curMonth = shiftMonth(curMonth, -1); renderAll(); });
$('#nextMonth').addEventListener('click', () => { curMonth = shiftMonth(curMonth, 1); renderAll(); });
$('#monthInput').addEventListener('change', e => { if (e.target.value) { curMonth = e.target.value; renderAll(); } });

$('#btnAdd').addEventListener('click', () => openModal());
$('#fab').addEventListener('click', () => openModal());
$('#btnClose').addEventListener('click', closeModal);
$('#btnCancel').addEventListener('click', closeModal);
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
$('#typeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFormType(b.dataset.type); });

// edit / delete (event delegation)
document.addEventListener('click', e => {
  const b = e.target.closest('.tx-act button');
  if (!b) return;
  const t = state.tx.find(x => x.id === b.dataset.id);
  if (!t) return;
  if (b.dataset.act === 'edit') openModal(t);
  else if (confirm(`ลบรายการ “${t.note || t.category}” ใช่หรือไม่?`)) {
    state.tx = state.tx.filter(x => x.id !== t.id);
    save(); renderAll(); toast('🗑️ ลบรายการแล้ว');
  }
});

// filters
['fSearch', 'fType', 'fCat', 'fSort', 'fAll'].forEach(id => $('#' + id).addEventListener('input', renderTxList));

// budgets
$('#budgetGrid').addEventListener('change', e => {
  const inp = e.target.closest('input[data-cat]');
  if (!inp) return;
  const v = parseFloat(inp.value);
  if (v > 0) state.budgets[inp.dataset.cat] = v; else delete state.budgets[inp.dataset.cat];
  save(); renderBudget(); toast('🎯 บันทึกงบประมาณแล้ว');
});
$('#btnSaveGoal').addEventListener('click', () => {
  state.goal = { name: $('#goalName').value.trim(), target: Math.max(0, parseFloat($('#goalTarget').value) || 0) };
  save(); renderBudget(); toast('🏆 บันทึกเป้าหมายแล้ว');
});

// settings
$('#btnTheme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme === 'dark';
  state.settings.theme = dark ? 'light' : 'dark';
  if (state.settings.saver) state.settings.saver = false;
  save(); applySettings(); renderAll();
});
$('#btnSaver').addEventListener('click', () => setSaver(!state.settings.saver));
$('#btnSaverSide').addEventListener('click', () => setSaver(!state.settings.saver));
$('#swSaver').addEventListener('change', e => setSaver(e.target.checked));
$('#swAuto').addEventListener('change', e => { state.settings.autoSaver = e.target.checked; save(); });
$('#themeBtns').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.settings.theme = b.dataset.theme; save(); applySettings(); renderAll();
});
$('#accentBtns').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.settings.accent = b.dataset.accent; save(); applySettings(); renderAll();
});
$('#selCurrency').addEventListener('change', e => { state.settings.currency = e.target.value; save(); renderAll(); });

$('#btnExportJson').addEventListener('click', exportJson);
$('#btnExportCsv').addEventListener('click', exportCsv);
$('#fileImport').addEventListener('change', e => { if (e.target.files[0]) importJson(e.target.files[0]); e.target.value = ''; });
$('#btnDemo').addEventListener('click', addDemo);
$('#btnClear').addEventListener('click', () => {
  if (confirm('ลบข้อมูลทั้งหมด? การกระทำนี้ย้อนกลับไม่ได้')) {
    const keep = state.settings;
    state = structuredClone(defaults); state.settings = keep;
    save(); renderAll(); toast('ล้างข้อมูลแล้ว');
  }
});

/* ---------- Init ---------- */
(function init() {
  fillCatFilter();
  $('#goalName').value = state.goal.name || '';
  $('#goalTarget').value = state.goal.target || '';
  applySettings();
  renderAll();
})();
