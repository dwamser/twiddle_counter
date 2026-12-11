'use strict';

const COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];
const ANY = ['W', 'U', 'B', 'R', 'G'];
const COLOR_NAMES = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' };

const ENCHANTS = [
  { key: 'wild', name: 'Wild Growth', desc: '+ G pro Tappen' },
  { key: 'over', name: 'Overgrowth', desc: '+ GG pro Tappen' },
  { key: 'utopia', name: 'Utopia Sprawl', desc: '+ 1 Mana der gewählten Farbe' },
  { key: 'fertile', name: 'Fertile Ground', desc: '+ 1 Mana beliebiger Farbe (Abfrage)' },
  { key: 'market', name: 'Market Festival', desc: '+ 2 Mana beliebiger Farben (Abfrage)' },
];

const STORAGE_KEY = 'twiddle-counter-v1';
const HISTORY_LIMIT = 100;

/* ---------------- State ---------------- */

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function newLand(overrides = {}) {
  return {
    id: newId(),
    name: 'Wald',
    colors: ['G'],
    tapped: false,
    open: false,
    wild: 0,
    over: 0,
    utopia: [],
    fertile: 0,
    market: 0,
    ...overrides,
  };
}

function emptyPool() {
  return { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
}

function defaultState() {
  return {
    pool: emptyPool(),
    lands: [newLand({ open: true })],
    lastChoice: {},
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const s = JSON.parse(raw);
    return {
      pool: { ...emptyPool(), ...(s.pool || {}) },
      lands: Array.isArray(s.lands) ? s.lands.map((l) => newLand({ ...l })) : [],
      lastChoice: s.lastChoice || {},
    };
  } catch (e) {
    return defaultState();
  }
}

let state = loadState();
let history = [];
let selectedColor = 4; // G

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) { /* storage full or disabled: app still works */ }
}

/** Snapshot pool + tapped status before a game action, for undo. */
function remember() {
  history.push({
    pool: { ...state.pool },
    tapped: Object.fromEntries(state.lands.map((l) => [l.id, l.tapped])),
  });
  if (history.length > HISTORY_LIMIT) history.shift();
}

function undo() {
  const snap = history.pop();
  if (!snap) return;
  state.pool = snap.pool;
  state.lands.forEach((l) => {
    if (l.id in snap.tapped) l.tapped = snap.tapped[l.id];
  });
  commit();
}

function commit() {
  save();
  render();
}

function findLand(id) {
  return state.lands.find((l) => l.id === id);
}

/* ---------------- Rendering ---------------- */

const $ = (sel) => document.querySelector(sel);

function sym(c) {
  if (c === '?') return '<span class="sym sym-any" title="Beliebige Farbe">?</span>';
  if (c.length > 1) return `<span class="sym sym-multi" title="Eine dieser Farben">${c.split('').join('/')}</span>`;
  return `<span class="sym sym-${c}" title="${COLOR_NAMES[c]}">${c}</span>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/** What a land produces per tap, as a list of symbols ('?' = any color, 'GU' = one of). */
function outputSymbols(land) {
  const out = [];
  if (land.colors.length === 1) out.push(land.colors[0]);
  else if (land.colors.length > 1) out.push(land.colors.join(''));
  for (let i = 0; i < land.wild; i++) out.push('G');
  for (let i = 0; i < land.over; i++) out.push('G', 'G');
  land.utopia.forEach((c) => out.push(c));
  for (let i = 0; i < land.fertile; i++) out.push('?');
  for (let i = 0; i < land.market; i++) out.push('?', '?');
  return out;
}

function renderPool() {
  const total = COLORS.reduce((n, c) => n + state.pool[c], 0);
  $('#pool-total').textContent = `${total} Mana`;
  $('#pool').innerHTML = COLORS.map((c, i) => {
    const n = state.pool[c];
    return `
      <div class="mana-tile ${n === 0 ? 'empty' : ''} ${i === selectedColor ? 'selected' : ''}">
        <button type="button" data-action="inc" data-color="${c}" aria-label="${COLOR_NAMES[c]} +1">▲</button>
        <div class="mana-count" data-action="select" data-index="${i}">
          ${sym(c)}
          <span class="num">${n}</span>
        </div>
        <button type="button" data-action="dec" data-color="${c}" aria-label="${COLOR_NAMES[c]} −1" ${n === 0 ? 'disabled' : ''}>▼</button>
      </div>`;
  }).join('');
  $('#undo-btn').disabled = history.length === 0;
}

function renderLand(land) {
  const out = outputSymbols(land);
  const outputHtml = out.length
    ? out.map(sym).join('')
    : '<span class="plus">produziert kein Mana</span>';

  const enchantList = [];
  if (land.wild) enchantList.push(`Wild Growth ×${land.wild}`);
  if (land.over) enchantList.push(`Overgrowth ×${land.over}`);
  if (land.utopia.length) enchantList.push(`Utopia Sprawl (${land.utopia.join(', ')})`);
  if (land.fertile) enchantList.push(`Fertile Ground ×${land.fertile}`);
  if (land.market) enchantList.push(`Market Festival ×${land.market}`);

  const id = land.id;
  const tapBtn = land.tapped
    ? `<button type="button" class="tap-btn untap" data-action="untap" data-id="${id}"><span class="tap-icon">↺</span>Enttappen</button>`
    : `<button type="button" class="tap-btn" data-action="tap" data-id="${id}" ${out.length ? '' : 'disabled'}><span class="tap-icon">↷</span>Tappen</button>`;

  return `
    <article class="land ${land.tapped ? 'tapped' : ''}">
      <div class="land-top">
        <div class="land-info">
          <div class="land-name">${escapeHtml(land.name || 'Land')}${land.tapped ? ' <small>(getappt)</small>' : ''}</div>
          <div class="land-output">${outputHtml}</div>
          ${enchantList.length ? `<div class="land-enchants">${enchantList.join(' · ')}</div>` : ''}
        </div>
        ${tapBtn}
      </div>
      <button type="button" class="edit-toggle" data-action="toggle-edit" data-id="${id}">
        ${land.open ? '▴ Fertig' : '⚙ Land & Verzauberungen bearbeiten'}
      </button>
      ${land.open ? renderEditor(land) : ''}
    </article>`;
}

function renderEditor(land) {
  const id = land.id;
  const colorToggles = COLORS.map((c) => `
    <button type="button" class="${land.colors.includes(c) ? 'on' : ''}" data-action="toggle-color" data-id="${id}" data-color="${c}" aria-pressed="${land.colors.includes(c)}">${sym(c)}</button>
  `).join('');

  const rows = ENCHANTS.map((e) => {
    if (e.key === 'utopia') {
      const chips = land.utopia.map((c, i) => `
        <button type="button" class="chip" data-action="remove-utopia" data-id="${id}" data-index="${i}" aria-label="Utopia Sprawl (${COLOR_NAMES[c]}) entfernen">${sym(c)} ✕</button>
      `).join('');
      return `
        <div class="ench-row" style="flex-wrap: wrap">
          <div class="ench-name">${e.name}<small>${e.desc}</small></div>
          <div class="stepper">
            <span class="val">${land.utopia.length}</span>
            <button type="button" data-action="add-utopia" data-id="${id}" aria-label="Utopia Sprawl hinzufügen">+</button>
          </div>
          ${chips ? `<div class="utopia-chips" style="flex-basis: 100%">${chips}</div>` : ''}
        </div>`;
    }
    const n = land[e.key];
    return `
      <div class="ench-row">
        <div class="ench-name">${e.name}<small>${e.desc}</small></div>
        <div class="stepper">
          <button type="button" data-action="ench-dec" data-id="${id}" data-key="${e.key}" ${n === 0 ? 'disabled' : ''} aria-label="${e.name} entfernen">−</button>
          <span class="val">${n}</span>
          <button type="button" data-action="ench-inc" data-id="${id}" data-key="${e.key}" aria-label="${e.name} hinzufügen">+</button>
        </div>
      </div>`;
  }).join('');

  return `
    <div class="land-edit">
      <div>
        <div class="field-label">Name</div>
        <input type="text" value="${escapeHtml(land.name)}" data-field="name" data-id="${id}" autocomplete="off">
      </div>
      <div>
        <div class="field-label">Farben, die das Land produziert</div>
        <div class="color-toggles">${colorToggles}</div>
      </div>
      <div>
        <div class="field-label">Verzauberungen</div>
        ${rows}
      </div>
      <div class="land-buttons">
        <button type="button" data-action="duplicate" data-id="${id}">Duplizieren</button>
        <button type="button" class="danger" data-action="delete" data-id="${id}">Löschen</button>
      </div>
    </div>`;
}

function renderLands() {
  $('#lands').innerHTML = state.lands.map(renderLand).join('');
}

function render() {
  renderPool();
  renderLands();
}

/* ---------------- Color picker dialog ---------------- */

const picker = {
  el: $('#picker'),
  prompts: [],
  choices: [],
  onDone: null,
};

/**
 * prompts: [{ label, options: ['W',...], memo: 'key for remembering last choice' }]
 * fixed: symbols added without asking (shown for context)
 */
function openPicker(title, prompts, fixed, onDone) {
  picker.prompts = prompts;
  picker.onDone = onDone;
  picker.choices = prompts.map((p) => {
    const last = p.memo && state.lastChoice[p.memo];
    if (p.options.length === 1) return p.options[0];
    return last && p.options.includes(last) ? last : null;
  });

  $('#picker-title').textContent = title;
  $('#picker-fixed').innerHTML = fixed.length
    ? `<span>Fix dazu:</span> ${fixed.map(sym).join('')}`
    : '';
  renderPicker();
  picker.el.showModal();
}

function renderPicker() {
  $('#picker-rows').innerHTML = picker.prompts.map((p, i) => `
    <div class="pick-row">
      <div class="pick-label">${escapeHtml(p.label)}</div>
      <div class="pick-options">
        ${p.options.map((c) => `
          <button type="button" class="${picker.choices[i] === c ? 'on' : ''}" data-pick="choose" data-row="${i}" data-color="${c}" aria-label="${COLOR_NAMES[c]}">${sym(c)}</button>
        `).join('')}
      </div>
    </div>`).join('');
  $('#picker-ok').disabled = picker.choices.some((c) => c === null);
}

function closePicker(confirmed) {
  const { onDone, prompts, choices } = picker;
  picker.onDone = null;
  if (picker.el.open) picker.el.close();
  if (confirmed && onDone) {
    prompts.forEach((p, i) => { if (p.memo) state.lastChoice[p.memo] = choices[i]; });
    onDone(choices);
  }
}

picker.el.addEventListener('click', (ev) => {
  if (ev.target === picker.el) { closePicker(false); return; } // backdrop
  const btn = ev.target.closest('[data-pick]');
  if (!btn) return;
  const kind = btn.dataset.pick;
  if (kind === 'cancel') closePicker(false);
  else if (kind === 'ok') closePicker(true);
  else if (kind === 'choose') {
    picker.choices[Number(btn.dataset.row)] = btn.dataset.color;
    // With just one question, a tap on a color is the answer.
    if (picker.prompts.length === 1) closePicker(true);
    else renderPicker();
  }
});

picker.el.addEventListener('cancel', (ev) => {
  ev.preventDefault();
  closePicker(false);
});

/* ---------------- Game actions ---------------- */

function addMana(symbols) {
  symbols.forEach((c) => { state.pool[c] = (state.pool[c] || 0) + 1; });
}

function tapLand(land) {
  if (land.tapped) return;
  const fixed = [];
  const prompts = [];

  if (land.colors.length === 1) fixed.push(land.colors[0]);
  else if (land.colors.length > 1) {
    prompts.push({ label: `${land.name || 'Land'}: welche Farbe?`, options: [...land.colors], memo: `land:${land.id}` });
  }
  for (let i = 0; i < land.wild; i++) fixed.push('G');
  for (let i = 0; i < land.over; i++) fixed.push('G', 'G');
  land.utopia.forEach((c) => fixed.push(c));
  for (let i = 0; i < land.fertile; i++) {
    prompts.push({ label: `Fertile Ground${land.fertile > 1 ? ` #${i + 1}` : ''}`, options: ANY, memo: `fertile:${i}` });
  }
  for (let i = 0; i < land.market; i++) {
    const n = land.market > 1 ? ` #${i + 1}` : '';
    prompts.push({ label: `Market Festival${n} – 1. Mana`, options: ANY, memo: `market:${i}:a` });
    prompts.push({ label: `Market Festival${n} – 2. Mana`, options: ANY, memo: `market:${i}:b` });
  }

  const apply = (chosen) => {
    remember();
    land.tapped = true;
    addMana(fixed.concat(chosen));
    commit();
  };

  if (prompts.length === 0) apply([]);
  else openPicker(`${land.name || 'Land'} tappen`, prompts, fixed, apply);
}

function changeMana(color, delta) {
  const next = state.pool[color] + delta;
  if (next < 0) return;
  remember();
  state.pool[color] = next;
  commit();
}

/* ---------------- Events ---------------- */

document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn || picker.el.contains(btn)) return;
  const { action, id, color, key } = btn.dataset;
  const land = id ? findLand(id) : null;

  switch (action) {
    case 'inc': changeMana(color, +1); selectedColor = COLORS.indexOf(color); renderPool(); break;
    case 'dec': changeMana(color, -1); selectedColor = COLORS.indexOf(color); renderPool(); break;
    case 'select': selectedColor = Number(btn.dataset.index); renderPool(); break;
    case 'undo': undo(); break;
    case 'clear-pool':
      if (COLORS.some((c) => state.pool[c] > 0)) { remember(); state.pool = emptyPool(); commit(); }
      break;
    case 'untap-all':
      if (state.lands.some((l) => l.tapped)) { remember(); state.lands.forEach((l) => { l.tapped = false; }); commit(); }
      break;
    case 'add-land':
      state.lands.forEach((l) => { l.open = false; });
      state.lands.push(newLand({ open: true }));
      commit();
      break;
    case 'tap': if (land) tapLand(land); break;
    case 'untap':
      if (land) { remember(); land.tapped = false; commit(); }
      break;
    case 'toggle-edit': if (land) { land.open = !land.open; commit(); } break;
    case 'toggle-color':
      if (land) {
        land.colors = land.colors.includes(color)
          ? land.colors.filter((c) => c !== color)
          : COLORS.filter((c) => c === color || land.colors.includes(c));
        commit();
      }
      break;
    case 'ench-inc': if (land) { land[key] += 1; commit(); } break;
    case 'ench-dec': if (land && land[key] > 0) { land[key] -= 1; commit(); } break;
    case 'add-utopia':
      if (land) {
        openPicker('Utopia Sprawl: Farbe wählen', [{ label: 'Beim Ausspielen gewählte Farbe', options: ANY, memo: 'utopia' }], [], ([c]) => {
          land.utopia.push(c);
          commit();
        });
      }
      break;
    case 'remove-utopia':
      if (land) { land.utopia.splice(Number(btn.dataset.index), 1); commit(); }
      break;
    case 'duplicate':
      if (land) {
        const idx = state.lands.indexOf(land);
        const copy = newLand({ ...JSON.parse(JSON.stringify(land)), id: newId(), tapped: false, open: false });
        state.lands.splice(idx + 1, 0, copy);
        commit();
      }
      break;
    case 'delete':
      if (land && confirm(`„${land.name || 'Land'}“ löschen?`)) {
        state.lands = state.lands.filter((l) => l !== land);
        commit();
      }
      break;
  }
});

// Name edits: update live without re-rendering (keeps focus), refresh on change.
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.dataset.field === 'name') {
    const land = findLand(el.dataset.id);
    if (land) { land.name = el.value; save(); }
  }
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.field === 'name') render();
});

// Arrow keys: ←/→ select color, ↑/↓ change amount.
document.addEventListener('keydown', (ev) => {
  if (picker.el.open) return;
  const tag = (ev.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  switch (ev.key) {
    case 'ArrowLeft': selectedColor = (selectedColor + COLORS.length - 1) % COLORS.length; renderPool(); break;
    case 'ArrowRight': selectedColor = (selectedColor + 1) % COLORS.length; renderPool(); break;
    case 'ArrowUp': changeMana(COLORS[selectedColor], +1); break;
    case 'ArrowDown': changeMana(COLORS[selectedColor], -1); break;
    default: return;
  }
  ev.preventDefault();
});

render();
