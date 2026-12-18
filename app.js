'use strict';

/* ---------- Vaste keuzes ---------- */
const SOORTEN = [
  ['romper', 'Romper', '👶'], ['tshirt', 'T-shirt', '👕'], ['longsleeve', 'Longsleeve', '👕'],
  ['trui', 'Trui / vest', '🧶'], ['broek', 'Broek', '👖'], ['korte-broek', 'Korte broek', '🩳'],
  ['jurk', 'Jurk / rok', '👗'], ['pyjama', 'Pyjama', '🌙'], ['jas', 'Jas', '🧥'],
  ['pak', 'Boxpak / onesie', '🧸'], ['schoenen', 'Schoenen', '👟'], ['accessoire', 'Muts / sjaal', '🧣'],
  ['zwem', 'Zwemkleding', '🩱'], ['overig', 'Overig', '📦'],
];
const MATEN = ['44', '50', '56', '62', '68', '74', '80', '86', '92', '98', '104', '110',
  '116', '122', '128', '134', '140', '146', '152'];
const SEIZOENEN = [['zomer', 'Zomer'], ['winter', 'Winter'], ['jaar', 'Hele jaar']];

const soortInfo = id => SOORTEN.find(s => s[0] === id) || ['overig', id, '📦'];
const seizoenNaam = id => (SEIZOENEN.find(s => s[0] === id) || [, id])[1];
const maatSort = (a, b) => (parseFloat(a) || 9999) - (parseFloat(b) || 9999) || String(a).localeCompare(b);

/* ---------- Opslag (IndexedDB) ---------- */
const DB_NAME = 'zolderkast';
let dbPromise;
function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('items', { keyPath: 'id' });
      d.createObjectStore('kasten', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
  });
}
const getAll = store => tx(store, 'readonly', s => s.getAll());
const put = (store, val) => tx(store, 'readwrite', s => s.put(val));
const del = (store, id) => tx(store, 'readwrite', s => s.delete(id));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* ---------- Status ---------- */
const state = {
  items: [], kasten: [],
  filter: { kast: '', maat: '', seizoen: '', soort: '', q: '' },
  editing: null,       // item dat bewerkt wordt (of null bij nieuw)
  draft: null,         // formulierwaarden
  lastChoices: {},     // onthoudt maat/kast/seizoen voor snel invoeren
};
const $ = sel => document.querySelector(sel);
let objectUrls = [];

async function load() {
  [state.items, state.kasten] = await Promise.all([getAll('items'), getAll('kasten')]);
  state.kasten.sort((a, b) => a.naam.localeCompare(b.naam));
  try { state.lastChoices = JSON.parse(localStorage.getItem('lastChoices') || '{}'); } catch { }
  render();
}

/* ---------- Weergave ---------- */
function render() {
  renderFilters();
  renderSummary();
  renderGrid();
  renderKasten();
}

function opt(value, label, selected) {
  const o = document.createElement('option');
  o.value = value; o.textContent = label; o.selected = value === selected;
  return o;
}

function renderFilters() {
  const f = state.filter;
  const maten = [...new Set([...state.items.map(i => i.maat)])].sort(maatSort);
  const fill = (el, allLabel, options, cur) => {
    el.replaceChildren(opt('', allLabel, cur), ...options.map(([v, l]) => opt(v, l, cur)));
  };
  fill($('#f-kast'), 'Alle kasten', [...state.kasten.map(k => [k.id, k.naam]), ['-', 'Zonder kast']], f.kast);
  fill($('#f-maat'), 'Alle maten', maten.map(m => [m, 'Maat ' + m]), f.maat);
  fill($('#f-seizoen'), 'Elk seizoen', SEIZOENEN, f.seizoen);
  fill($('#f-soort'), 'Alle soorten', SOORTEN.map(([v, l]) => [v, l]), f.soort);
}

function filtered({ ignoreMaat = false } = {}) {
  const f = state.filter;
  const q = f.q.trim().toLowerCase();
  return state.items.filter(i =>
    (!f.kast || (f.kast === '-' ? !i.kastId : i.kastId === f.kast)) &&
    (ignoreMaat || !f.maat || i.maat === f.maat) &&
    // "Hele jaar" telt mee bij zowel zomer als winter
    (!f.seizoen || i.seizoen === f.seizoen || (i.seizoen === 'jaar' && f.seizoen !== 'jaar')) &&
    (!f.soort || i.soort === f.soort) &&
    (!q || [...(i.labels || []), i.notitie || '', soortInfo(i.soort)[1]].join(' ').toLowerCase().includes(q))
  );
}

function renderSummary() {
  const byMaat = {};
  for (const i of filtered({ ignoreMaat: true })) {
    const m = (byMaat[i.maat] ||= { total: 0, soorten: {} });
    m.total += i.aantal;
    m.soorten[i.soort] = (m.soorten[i.soort] || 0) + i.aantal;
  }
  const el = $('#summary');
  el.replaceChildren(...Object.keys(byMaat).sort(maatSort).map(maat => {
    const m = byMaat[maat];
    const card = document.createElement('div');
    card.className = 'sum-card' + (state.filter.maat === maat ? ' selected' : '');
    card.innerHTML = `<div class="sum-head"><strong>Maat ${esc(maat)}</strong><span>${m.total} ${m.total === 1 ? "stuk" : "stuks"}</span></div>
      <div class="sum-items">${Object.entries(m.soorten).sort((a, b) => b[1] - a[1])
        .map(([s, n]) => `<span class="pill">${n} × ${esc(soortInfo(s)[1].toLowerCase())}</span>`).join('')}</div>`;
    card.onclick = () => { state.filter.maat = state.filter.maat === maat ? '' : maat; render(); };
    return card;
  }));
}

function renderGrid() {
  objectUrls.forEach(URL.revokeObjectURL); objectUrls = [];
  const items = filtered().sort((a, b) => maatSort(a.maat, b.maat) || b.createdAt - a.createdAt);
  const kastNaam = Object.fromEntries(state.kasten.map(k => [k.id, k.naam]));
  $('#empty').hidden = items.length > 0;
  $('#grid').replaceChildren(...items.map(i => {
    const [, naam, emoji] = soortInfo(i.soort);
    const card = document.createElement('button');
    card.className = 'card';
    let bg = '';
    if (i.foto) { const u = URL.createObjectURL(i.foto); objectUrls.push(u); bg = `style="background-image:url('${u}')"`; }
    card.innerHTML = `<div class="img" ${bg}>${i.foto ? '' : emoji}${i.aantal > 1 ? `<span class="count">${i.aantal}×</span>` : ''}</div>
      <div class="meta"><b>${esc(naam)} · ${esc(i.maat)}</b>
        <div class="tags">
          ${i.seizoen ? `<span class="tag ${i.seizoen}">${seizoenNaam(i.seizoen)}</span>` : ''}
          ${i.kastId && kastNaam[i.kastId] ? `<span class="tag">${esc(kastNaam[i.kastId])}</span>` : ''}
          ${(i.labels || []).map(l => `<span class="tag">#${esc(l)}</span>`).join('')}
        </div></div>`;
    card.onclick = () => openItem(i);
    return card;
  }));
}

function renderKasten() {
  const counts = {};
  for (const i of state.items) counts[i.kastId] = (counts[i.kastId] || 0) + i.aantal;
  $('#kast-list').replaceChildren(...state.kasten.map(k => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="name">${esc(k.naam)}</span><span class="n">${counts[k.id] || 0} ${(counts[k.id] || 0) === 1 ? "stuk" : "stuks"}</span>`;
    const bekijk = btn('Bekijk', 'secondary', () => { state.filter.kast = k.id; state.filter.maat = ''; showView('overview'); render(); });
    const hernoem = btn('✎', 'ghost', async () => {
      const naam = prompt('Nieuwe naam', k.naam);
      if (naam?.trim()) { k.naam = naam.trim(); await put('kasten', k); load(); }
    });
    const weg = btn('🗑', 'ghost', async () => {
      const n = counts[k.id] || 0;
      if (!confirm(n ? `"${k.naam}" verwijderen? De ${n} stuks erin blijven bewaard, maar zonder kast.` : `"${k.naam}" verwijderen?`)) return;
      for (const i of state.items.filter(i => i.kastId === k.id)) { i.kastId = ''; await put('items', i); }
      await del('kasten', k.id);
      if (state.filter.kast === k.id) state.filter.kast = '';
      load();
    });
    li.append(bekijk, hernoem, weg);
    return li;
  }));
}

function btn(text, cls, onclick) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = cls; b.textContent = text; b.onclick = onclick;
  return b;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2200);
}
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('.bottom [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  window.scrollTo(0, 0);
}

/* ---------- Item formulier ---------- */
function openItem(item) {
  state.editing = item || null;
  const lc = state.lastChoices;
  state.draft = item
    ? { ...item, labels: [...(item.labels || [])] }
    : {
      soort: '', maat: lc.maat || state.filter.maat || '', seizoen: lc.seizoen || '',
      kastId: state.filter.kast && state.filter.kast !== '-' ? state.filter.kast : (lc.kastId || ''),
      aantal: 1, labels: [], notitie: '', foto: null,
    };
  $('#item-title').textContent = item ? 'Bewerken' : 'Toevoegen';
  $('#item-delete').hidden = !item;
  $('#item-save-next').hidden = !!item;
  fillForm();
  $('#item-dialog').showModal();
  $('#item-dialog').scrollTop = 0;
}

function fillForm() {
  const d = state.draft;
  chipGroup('#c-soort', SOORTEN.map(([v, l, e]) => [v, `${e} ${l}`]), d.soort, v => d.soort = v);
  const maten = [...new Set([...MATEN, ...state.items.map(i => i.maat), d.maat].filter(Boolean))].sort(maatSort);
  chipGroup('#c-maat', [...maten.map(m => [m, m]), ['__other', 'Anders…']], d.maat, v => {
    if (v === '__other') {
      const m = prompt('Welke maat? (bv. 3-4 jaar of 25 voor schoenen)');
      if (m?.trim()) d.maat = m.trim();
      fillForm(); return false;
    }
    d.maat = v;
  });
  chipGroup('#c-seizoen', SEIZOENEN, d.seizoen, v => d.seizoen = v);
  $('#i-kast').replaceChildren(opt('', '— geen kast —', d.kastId), ...state.kasten.map(k => opt(k.id, k.naam, d.kastId)),
    opt('__new', '+ Nieuwe kast…', ''));
  $('#i-aantal').value = d.aantal;
  $('#i-labels').value = d.labels.join(', ');
  $('#i-notitie').value = d.notitie || '';
  showPhoto(d.foto);
}

function chipGroup(sel, options, current, onPick) {
  const el = $(sel);
  el.replaceChildren(...options.map(([v, l]) => {
    const b = btn(l, 'chip' + (v === current ? ' on' : ''), () => {
      if (onPick(v) === false) return;
      el.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
    });
    return b;
  }));
}

let previewUrl;
function showPhoto(blob) {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = blob ? URL.createObjectURL(blob) : null;
  $('#photo-preview').hidden = !blob;
  $('#photo-placeholder').hidden = !!blob;
  if (blob) $('#photo-preview').src = previewUrl;
}

// Verklein foto's zodat de opslag niet volloopt (max 1200px, jpeg).
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const max = 1200, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}
async function onPhoto(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { state.draft.foto = await shrink(f); } catch { state.draft.foto = f; }
  showPhoto(state.draft.foto);
}

function readForm() {
  const d = state.draft;
  d.aantal = Math.max(1, parseInt($('#i-aantal').value, 10) || 1);
  d.labels = $('#i-labels').value.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
  d.notitie = $('#i-notitie').value.trim();
  d.kastId = $('#i-kast').value === '__new' ? '' : $('#i-kast').value;
  return d;
}

async function saveItem(next) {
  const d = readForm();
  if (!d.soort) return toast('Kies eerst een soort');
  if (!d.maat) return toast('Kies eerst een maat');
  const item = { ...d, id: d.id || uid(), createdAt: d.createdAt || Date.now(), updatedAt: Date.now() };
  await put('items', item);
  state.lastChoices = { maat: d.maat, seizoen: d.seizoen, kastId: d.kastId };
  localStorage.setItem('lastChoices', JSON.stringify(state.lastChoices));
  await load();
  if (next) { openItem(null); toast('Opgeslagen ✓ — volgende'); }
  else { $('#item-dialog').close(); toast('Opgeslagen ✓'); }
}

/* ---------- Backup ---------- */
const blobToDataUrl = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
async function exportBackup() {
  $('#backup-status').textContent = 'Bezig…';
  const items = await Promise.all(state.items.map(async i => ({ ...i, foto: i.foto ? await blobToDataUrl(i.foto) : null })));
  const data = JSON.stringify({ app: 'zolderkast', versie: 1, datum: new Date().toISOString(), kasten: state.kasten, items });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = `zolderkast-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $('#backup-status').textContent = `Backup gemaakt: ${state.items.length} items, ${state.kasten.length} kasten.`;
}
async function importBackup(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'zolderkast') throw new Error('Dit is geen Zolderkast-backup');
    if (!confirm(`${data.items.length} items en ${data.kasten.length} kasten terugzetten? Items met hetzelfde id worden overschreven.`)) return;
    for (const k of data.kasten) await put('kasten', k);
    for (const i of data.items) {
      await put('items', { ...i, foto: i.foto ? await (await fetch(i.foto)).blob() : null });
    }
    await load();
    $('#backup-status').textContent = 'Backup teruggezet ✓';
  } catch (err) {
    $('#backup-status').textContent = 'Mislukt: ' + err.message;
  }
}

/* ---------- Koppelingen ---------- */
document.querySelectorAll('.bottom [data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));
$('#btn-add').onclick = () => openItem(null);
$('#item-close').onclick = () => $('#item-dialog').close();
$('#item-form').onsubmit = e => { e.preventDefault(); saveItem(false); };
$('#item-save-next').onclick = () => saveItem(true);
$('#item-delete').onclick = async () => {
  if (!confirm('Dit item verwijderen?')) return;
  await del('items', state.editing.id);
  $('#item-dialog').close(); load(); toast('Verwijderd');
};
$('#photo-camera').onchange = onPhoto;
$('#photo-file').onchange = onPhoto;
$('#aantal-min').onclick = () => $('#i-aantal').value = Math.max(1, (+$('#i-aantal').value || 1) - 1);
$('#aantal-plus').onclick = () => $('#i-aantal').value = (+$('#i-aantal').value || 0) + 1;
$('#i-kast').onchange = async e => {
  if (e.target.value !== '__new') return;
  const naam = prompt('Naam van de nieuwe kast');
  readForm();
  if (naam?.trim()) {
    const k = { id: uid(), naam: naam.trim() };
    await put('kasten', k);
    state.kasten.push(k); state.kasten.sort((a, b) => a.naam.localeCompare(b.naam));
    state.draft.kastId = k.id;
    renderKasten(); renderFilters();
  }
  fillForm();
};

for (const [sel, key] of [['#f-kast', 'kast'], ['#f-maat', 'maat'], ['#f-seizoen', 'seizoen'], ['#f-soort', 'soort']]) {
  $(sel).onchange = e => { state.filter[key] = e.target.value; render(); };
}
$('#f-search').oninput = e => { state.filter.q = e.target.value; renderSummary(); renderGrid(); };

$('#kast-form').onsubmit = async e => {
  e.preventDefault();
  const naam = $('#kast-name').value.trim();
  if (!naam) return;
  await put('kasten', { id: uid(), naam });
  $('#kast-name').value = '';
  load(); toast('Kast toegevoegd');
};

$('#btn-backup').onclick = () => { $('#backup-status').textContent = ''; $('#backup-dialog').showModal(); };
$('#backup-dialog [data-close]').onclick = () => $('#backup-dialog').close();
$('#btn-export').onclick = exportBackup;
$('#import-file').onchange = importBackup;

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
navigator.storage?.persist?.();

load();
