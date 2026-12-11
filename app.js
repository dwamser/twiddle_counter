'use strict';

const COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];
const ANY = ['W', 'U', 'B', 'R', 'G'];
const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless', S: 'Storm' };

const ENCHANTS = [
  { key: 'wild', name: 'Wild Growth', desc: '+ G per tap' },
  { key: 'over', name: 'Overgrowth', desc: '+ GG per tap' },
  { key: 'utopia', name: 'Utopia Sprawl', desc: '+ 1 mana of the chosen color' },
  { key: 'fertile', name: 'Fertile Ground', desc: '+ 1 mana of any color (asked)' },
  { key: 'market', name: 'Market Festival', desc: '+ 2 mana in any colors (asked)' },
];

const STORAGE_KEY = 'twiddle-counter-v1';
const UNDO_LIMIT = 100;
const LOG_LIMIT = 500;
const MERGE_WINDOW_MS = 10000;

/* ---------------- State ---------------- */

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function newLand(overrides = {}) {
  return {
    id: newId(),
    name: 'Forest',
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

function defaultSettings() {
  return { hidden: [], storm: false, confirmEmpty: true };
}

function defaultState() {
  return {
    pool: emptyPool(),
    storm: 0,
    turn: 1,
    lands: [newLand({ open: true })],
    lastChoice: {},
    log: [],
    settings: defaultSettings(),
  };
}

function loadState() {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    return {
      pool: { ...emptyPool(), ...(s.pool || {}) },
      storm: Number(s.storm) || 0,
      turn: Number(s.turn) || 1,
      lands: Array.isArray(s.lands) ? s.lands.map((l) => newLand({ ...l })) : base.lands,
      lastChoice: s.lastChoice || {},
      log: Array.isArray(s.log) ? s.log : [],
      settings: { ...defaultSettings(), ...(s.settings || {}) },
    };
  } catch (e) {
    return base;
  }
}

let state = loadState();
let undoStack = [];
let selectedKey = 'G';

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) { /* storage full or disabled: app still works */ }
}

function commit() {
  save();
  render();
}

function findLand(id) {
  return state.lands.find((l) => l.id === id);
}

function poolTotal() {
  return COLORS.reduce((n, c) => n + state.pool[c], 0);
}

/** Pool as a symbol list, e.g. ['G','G','U']. */
function poolSymbols(pool = state.pool) {
  return COLORS.flatMap((c) => Array(pool[c] || 0).fill(c));
}

/* ---------------- Settings helpers ---------------- */

function isHidden(c) {
  return state.settings.hidden.includes(c);
}

/** Pool tiles to show: visible colors, plus hidden ones that still hold mana, plus storm. */
function poolSlots() {
  const slots = COLORS.filter((c) => !isHidden(c) || state.pool[c] > 0);
  if (state.settings.storm) slots.push('S');
  return slots;
}

/** Choices offered for "any color" effects. */
function anyOptions() {
  const opts = ANY.filter((c) => !isHidden(c));
  return opts.length ? opts : ANY;
}

/* ---------------- Undo + history log ---------------- */

/** Snapshot before a game action, for undo. `entry` describes the action. */
function remember(entry) {
  undoStack.push({
    pool: { ...state.pool },
    storm: state.storm,
    turn: state.turn,
    tapped: Object.fromEntries(state.lands.map((l) => [l.id, l.tapped])),
    entry,
  });
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
}

/** Append an entry to the history log, with the pool state after the action. */
function log(entry) {
  const now = Date.now();
  const last = state.log[state.log.length - 1];
  const after = { pool: { ...state.pool }, storm: state.storm };

  // Collapse rapid manual +/- on the same counter into one line.
  if (entry.kind === 'adjust' && last && last.kind === 'adjust' && last.key === entry.key
      && last.turn === state.turn && now - last.t < MERGE_WINDOW_MS) {
    last.delta += entry.delta;
    last.t = now;
    last.after = after;
    if (last.delta === 0) state.log.pop();
    return;
  }

  state.log.push({ ...entry, t: now, turn: state.turn, after });
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

/** Do a game action: snapshot for undo, mutate, log, save, render. */
function act(entry, mutate) {
  remember(entry);
  mutate();
  log(entry);
  commit();
}

function undo() {
  const snap = undoStack.pop();
  if (!snap) return;
  state.pool = snap.pool;
  state.storm = snap.storm;
  state.turn = snap.turn;
  state.lands.forEach((l) => {
    if (l.id in snap.tapped) l.tapped = snap.tapped[l.id];
  });
  log({ kind: 'undo', of: snap.entry });
  commit();
}

/* ---------------- Rendering ---------------- */

const $ = (sel) => document.querySelector(sel);

function sym(c) {
  if (c === '?') return '<span class="sym sym-any" title="Any color">?</span>';
  if (c === 'S') return '<span class="sym sym-S" title="Storm">⚡</span>';
  if (c.length > 1) return `<span class="sym sym-multi" title="One of these colors">${c.split('').join('/')}</span>`;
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
  const total = poolTotal();
  $('#pool-total').textContent = `Turn ${state.turn} · ${total} mana`;

  const slots = poolSlots();
  if (!slots.includes(selectedKey)) selectedKey = slots.includes('G') ? 'G' : slots[0];

  const poolEl = $('#pool');
  poolEl.style.gridTemplateColumns = `repeat(${slots.length}, 1fr)`;
  poolEl.innerHTML = slots.map((c) => {
    const n = c === 'S' ? state.storm : state.pool[c];
    return `
      <div class="mana-tile ${n === 0 ? 'empty' : ''} ${c === selectedKey ? 'selected' : ''} ${c === 'S' ? 'storm' : ''}">
        <button type="button" data-action="inc" data-color="${c}" aria-label="${COLOR_NAMES[c]} +1">▲</button>
        <div class="mana-count" data-action="select" data-color="${c}">
          ${sym(c)}
          <span class="num">${n}</span>
        </div>
        <button type="button" data-action="dec" data-color="${c}" aria-label="${COLOR_NAMES[c]} −1" ${n === 0 ? 'disabled' : ''}>▼</button>
      </div>`;
  }).join('');
  $('#undo-btn').disabled = undoStack.length === 0;
}

function renderLand(land) {
  const out = outputSymbols(land);
  const outputHtml = out.length
    ? out.map(sym).join('')
    : '<span class="plus">produces no mana</span>';

  const enchantList = [];
  if (land.wild) enchantList.push(`Wild Growth ×${land.wild}`);
  if (land.over) enchantList.push(`Overgrowth ×${land.over}`);
  if (land.utopia.length) enchantList.push(`Utopia Sprawl (${land.utopia.join(', ')})`);
  if (land.fertile) enchantList.push(`Fertile Ground ×${land.fertile}`);
  if (land.market) enchantList.push(`Market Festival ×${land.market}`);

  const id = land.id;
  const tapBtn = land.tapped
    ? `<button type="button" class="tap-btn untap" data-action="untap" data-id="${id}"><span class="tap-icon">↺</span>Untap</button>`
    : `<button type="button" class="tap-btn" data-action="tap" data-id="${id}" ${out.length ? '' : 'disabled'}><span class="tap-icon">↷</span>Tap</button>`;

  return `
    <article class="land ${land.tapped ? 'tapped' : ''}">
      <div class="land-top">
        <div class="land-info">
          <div class="land-name">${escapeHtml(land.name || 'Land')}${land.tapped ? ' <small>(tapped)</small>' : ''}</div>
          <div class="land-output">${outputHtml}</div>
          ${enchantList.length ? `<div class="land-enchants">${enchantList.join(' · ')}</div>` : ''}
        </div>
        ${tapBtn}
      </div>
      <button type="button" class="edit-toggle" data-action="toggle-edit" data-id="${id}">
        ${land.open ? '▴ Done' : '⚙ Edit land & enchantments'}
      </button>
      ${land.open ? renderEditor(land) : ''}
    </article>`;
}

function renderEditor(land) {
  const id = land.id;
  const colorToggles = COLORS
    .filter((c) => !isHidden(c) || land.colors.includes(c))
    .map((c) => `
      <button type="button" class="${land.colors.includes(c) ? 'on' : ''}" data-action="toggle-color" data-id="${id}" data-color="${c}" aria-pressed="${land.colors.includes(c)}">${sym(c)}</button>
    `).join('');

  const rows = ENCHANTS.map((e) => {
    if (e.key === 'utopia') {
      const chips = land.utopia.map((c, i) => `
        <button type="button" class="chip" data-action="remove-utopia" data-id="${id}" data-index="${i}" aria-label="Remove Utopia Sprawl (${COLOR_NAMES[c]})">${sym(c)} ✕</button>
      `).join('');
      return `
        <div class="ench-row" style="flex-wrap: wrap">
          <div class="ench-name">${e.name}<small>${e.desc}</small></div>
          <div class="stepper">
            <span class="val">${land.utopia.length}</span>
            <button type="button" data-action="add-utopia" data-id="${id}" aria-label="Add Utopia Sprawl">+</button>
          </div>
          ${chips ? `<div class="utopia-chips" style="flex-basis: 100%">${chips}</div>` : ''}
        </div>`;
    }
    const n = land[e.key];
    return `
      <div class="ench-row">
        <div class="ench-name">${e.name}<small>${e.desc}</small></div>
        <div class="stepper">
          <button type="button" data-action="ench-dec" data-id="${id}" data-key="${e.key}" ${n === 0 ? 'disabled' : ''} aria-label="Remove ${e.name}">−</button>
          <span class="val">${n}</span>
          <button type="button" data-action="ench-inc" data-id="${id}" data-key="${e.key}" aria-label="Add ${e.name}">+</button>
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
        <div class="field-label">Colors this land produces</div>
        <div class="color-toggles">${colorToggles}</div>
      </div>
      <div>
        <div class="field-label">Enchantments</div>
        ${rows}
      </div>
      <div class="land-buttons">
        <button type="button" data-action="duplicate" data-id="${id}">Duplicate</button>
        <button type="button" class="danger" data-action="delete" data-id="${id}">Delete</button>
      </div>
    </div>`;
}

function renderLands() {
  $('#lands').innerHTML = state.lands.map(renderLand).join('');
}

function symList(list) {
  return list.length ? list.map(sym).join('') : '<span class="muted">nothing</span>';
}

function compactPool(after) {
  const parts = COLORS.filter((c) => after.pool[c] > 0).map((c) => `${after.pool[c]}${sym(c)}`);
  if (state.settings.storm || after.storm) parts.push(`${after.storm}${sym('S')}`);
  return parts.length ? parts.join(' ') : '<span class="muted">empty</span>';
}

/** Human-readable description of a log entry (HTML). */
function describe(e) {
  switch (e.kind) {
    case 'tap': return `Tapped <b>${escapeHtml(e.land)}</b> for ${symList(e.syms)}`;
    case 'untap': return `Untapped <b>${escapeHtml(e.land)}</b>`;
    case 'untapAll': return 'Untapped all lands';
    case 'empty': return `Emptied pool (${symList(e.syms)})`;
    case 'newTurn': return `Started turn ${e.to}`;
    case 'adjust': {
      const sign = e.delta > 0 ? '+' : '−';
      return `${sign}${Math.abs(e.delta)} ${sym(e.key)} ${e.key === 'S' ? 'storm' : 'manual'}`;
    }
    case 'undo': return `<span class="undo-tag">Undo</span> ${e.of ? describe(e.of) : ''}`;
    default: return '';
  }
}

function fmtTime(t) {
  return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function renderLog() {
  const el = $('#log');
  if (!state.log.length) {
    el.innerHTML = '<li class="log-empty">Nothing yet. Every tap, untap and manual change shows up here.</li>';
    return;
  }
  let html = '';
  let lastTurn = null;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i];
    if (e.turn !== lastTurn) {
      html += `<li class="log-turn">Turn ${e.turn}</li>`;
      lastTurn = e.turn;
    }
    if (e.kind === 'newTurn') continue; // the turn header already marks it
    html += `
      <li class="log-entry ${e.kind === 'undo' ? 'is-undo' : ''}">
        <time>${fmtTime(e.t)}</time>
        <div class="log-text">${describe(e)}</div>
        <div class="log-after">Pool: ${compactPool(e.after)}</div>
      </li>`;
  }
  el.innerHTML = html;
}

function renderSettings() {
  $('#settings-colors').innerHTML = COLORS.map((c) => `
    <button type="button" class="${isHidden(c) ? '' : 'on'}" data-action="toggle-hidden" data-color="${c}" aria-pressed="${!isHidden(c)}" aria-label="Show ${COLOR_NAMES[c]}">${sym(c)}</button>
  `).join('');
  $('#setting-storm').checked = state.settings.storm;
  $('#setting-confirm').checked = state.settings.confirmEmpty;
}

function render() {
  renderPool();
  renderLands();
  renderLog();
  if ($('#settings').open) renderSettings();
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
    ? `<span>Also added:</span> ${fixed.map(sym).join('')}`
    : '';
  renderPicker();
  picker.el.showModal();
}

function renderPicker() {
  $('#picker-rows').innerHTML = picker.prompts.map((p, i) => `
    <div class="pick-row">
      <div class="pick-label">${escapeHtml(p.label)}</div>
      <div class="pick-options" style="grid-template-columns: repeat(${Math.max(p.options.length, 3)}, 1fr)">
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

/* ---------------- Settings dialog ---------------- */

const settingsEl = $('#settings');

settingsEl.addEventListener('click', (ev) => {
  if (ev.target === settingsEl) settingsEl.close(); // backdrop
});

settingsEl.addEventListener('change', (ev) => {
  if (ev.target.id === 'setting-storm') state.settings.storm = ev.target.checked;
  if (ev.target.id === 'setting-confirm') state.settings.confirmEmpty = ev.target.checked;
  commit();
});

/* ---------------- Game actions ---------------- */

function tapLand(land) {
  if (land.tapped) return;
  const fixed = [];
  const prompts = [];
  const any = anyOptions();

  if (land.colors.length === 1) fixed.push(land.colors[0]);
  else if (land.colors.length > 1) {
    prompts.push({ label: `${land.name || 'Land'}: which color?`, options: [...land.colors], memo: `land:${land.id}` });
  }
  for (let i = 0; i < land.wild; i++) fixed.push('G');
  for (let i = 0; i < land.over; i++) fixed.push('G', 'G');
  land.utopia.forEach((c) => fixed.push(c));
  for (let i = 0; i < land.fertile; i++) {
    prompts.push({ label: `Fertile Ground${land.fertile > 1 ? ` #${i + 1}` : ''}`, options: any, memo: `fertile:${i}` });
  }
  for (let i = 0; i < land.market; i++) {
    const n = land.market > 1 ? ` #${i + 1}` : '';
    prompts.push({ label: `Market Festival${n} – mana 1`, options: any, memo: `market:${i}:a` });
    prompts.push({ label: `Market Festival${n} – mana 2`, options: any, memo: `market:${i}:b` });
  }

  const apply = (chosen) => {
    const syms = fixed.concat(chosen);
    act({ kind: 'tap', land: land.name || 'Land', syms }, () => {
      land.tapped = true;
      syms.forEach((c) => { state.pool[c] += 1; });
    });
  };

  if (prompts.length === 0) apply([]);
  else openPicker(`Tap ${land.name || 'Land'}`, prompts, fixed, apply);
}

/** Manual +/- on a mana color or the storm count ('S'). */
function adjust(key, delta) {
  const current = key === 'S' ? state.storm : state.pool[key];
  if (current + delta < 0) return;
  act({ kind: 'adjust', key, delta }, () => {
    if (key === 'S') state.storm += delta;
    else state.pool[key] += delta;
  });
}

function emptyThePool() {
  const total = poolTotal();
  if (total === 0) return;
  if (state.settings.confirmEmpty && !confirm(`Empty the mana pool? ${total} mana will be lost.`)) return;
  act({ kind: 'empty', syms: poolSymbols() }, () => { state.pool = emptyPool(); });
}

function newTurn() {
  const msg = `Start turn ${state.turn + 1}?\n\nThis untaps all lands, empties the mana pool`
    + `${state.settings.storm ? ' and resets the storm count' : ''}.`;
  if (!confirm(msg)) return;
  act({ kind: 'newTurn', to: state.turn + 1 }, () => {
    state.turn += 1;
    state.pool = emptyPool();
    state.storm = 0;
    state.lands.forEach((l) => { l.tapped = false; });
  });
}

/* ---------------- Events ---------------- */

document.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn || picker.el.contains(btn)) return;
  const { action, id, color, key } = btn.dataset;
  const land = id ? findLand(id) : null;

  switch (action) {
    case 'inc': selectedKey = color; adjust(color, +1); break;
    case 'dec': selectedKey = color; adjust(color, -1); break;
    case 'select': selectedKey = color; renderPool(); break;
    case 'undo': undo(); break;
    case 'clear-pool': emptyThePool(); break;
    case 'untap-all':
      if (state.lands.some((l) => l.tapped)) {
        act({ kind: 'untapAll' }, () => { state.lands.forEach((l) => { l.tapped = false; }); });
      }
      break;
    case 'new-turn': newTurn(); break;
    case 'show-history': {
      // Scroll so the heading sits just below the sticky pool panel.
      const top = $('#history').getBoundingClientRect().top + window.scrollY - $('.pool-panel').offsetHeight - 8;
      window.scrollTo({ top, behavior: 'smooth' });
      break;
    }
    case 'clear-log':
      if (state.log.length && confirm('Clear the whole history?')) { state.log = []; commit(); }
      break;
    case 'open-settings': renderSettings(); settingsEl.showModal(); break;
    case 'close-settings': settingsEl.close(); break;
    case 'toggle-hidden': {
      const h = state.settings.hidden;
      state.settings.hidden = h.includes(color) ? h.filter((c) => c !== color) : [...h, color];
      commit();
      break;
    }
    case 'add-land':
      state.lands.forEach((l) => { l.open = false; });
      state.lands.push(newLand({ open: true }));
      commit();
      break;
    case 'tap': if (land) tapLand(land); break;
    case 'untap':
      if (land) act({ kind: 'untap', land: land.name || 'Land' }, () => { land.tapped = false; });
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
        openPicker('Utopia Sprawl: choose a color', [{ label: 'Color chosen as it enters', options: anyOptions(), memo: 'utopia' }], [], ([c]) => {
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
      if (land && confirm(`Delete “${land.name || 'Land'}”?`)) {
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

// Arrow keys: ←/→ select a counter, ↑/↓ change it.
document.addEventListener('keydown', (ev) => {
  if (picker.el.open || settingsEl.open) return;
  const tag = (ev.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  const slots = poolSlots();
  const i = Math.max(0, slots.indexOf(selectedKey));
  switch (ev.key) {
    case 'ArrowLeft': selectedKey = slots[(i + slots.length - 1) % slots.length]; renderPool(); break;
    case 'ArrowRight': selectedKey = slots[(i + 1) % slots.length]; renderPool(); break;
    case 'ArrowUp': adjust(slots[i], +1); break;
    case 'ArrowDown': adjust(slots[i], -1); break;
    default: return;
  }
  ev.preventDefault();
});

render();
