/* =========================================================================
   FLOAT SUITE: Workspace preferences
   One persisted object for the interface: density and layout preset.

   Theme stays in float.js (it owns the legacy per-app keys).
   The preferences dialog is the single entry point the post-5.x adaptive
   UX will grow from.
   ========================================================================= */
(function(global){
  'use strict';

  const Core = global.FloatCore;
  const STORAGE_KEY = 'float_workspace';
  const DEFAULTS = {density:'comfortable', layout:'float', profiles:{}, panels:{}};
  let state = load();
  let dialog = null;

  function load(){
    const saved = Core ? Core.readJSON(STORAGE_KEY, {}) : {};
    return Object.assign({}, DEFAULTS, saved && typeof saved === 'object' ? saved : {});
  }
  function save(){
    if(Core) Core.writeJSON(STORAGE_KEY, state);
  }
  function t(key, fallback){
    return global.FloatI18n ? global.FloatI18n.t(key) : fallback;
  }
  function emit(){
    if(Core) Core.bus.emit('prefs:change', all());
    document.dispatchEvent(new CustomEvent('float:prefs', {detail:all()}));
  }

  function all(){ return Object.assign({}, state); }
  function get(key){ return state[key]; }

  function set(key, value){
    if(!(key in DEFAULTS) || state[key] === value) return;
    state[key] = value;
    save();
    apply();
    emit();
  }

  /* Apply the persisted state to <html>. Safe to call many times. */
  function apply(){
    const root = document.documentElement;
    root.setAttribute('data-density', state.density || DEFAULTS.density);
    if(global.FloatLayout) global.FloatLayout.apply(state.layout || DEFAULTS.layout, {silent:true});
    root.setAttribute('data-workspace', 'ready');
  }

  function reset(){
    state = Object.assign({}, DEFAULTS);
    save();
    apply();
    emit();
    if(global.FloatLayout) global.FloatLayout.apply(state.layout, {silent:true});
    if(Core) Core.bus.emit('prefs:reset', all());
  }

  /* ----- Per-app workspace profile and panels -------------------------- */
  function setProfile(appId, profileId){
    const map = Object.assign({}, state.profiles || {});
    if(profileId) map[appId] = profileId;
    else delete map[appId];
    set('profiles', map);
  }
  function getProfile(appId){
    return (state.profiles || {})[appId] || null;
  }
  function setPanels(appId, panels){
    const map = Object.assign({}, state.panels || {});
    map[appId] = Object.assign({}, panels);
    set('panels', map);
  }
  function getPanels(appId){
    const panels = (state.panels || {})[appId];
    return panels && typeof panels === 'object' ? Object.assign({}, panels) : null;
  }

  /* ----- Dialog ------------------------------------------------------- */
  function el(tag, attrs, text){
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => {
      if(k === 'class') node.className = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    if(text != null) node.textContent = text;
    return node;
  }
  function option(value, label){
    const o = el('option', {value});
    o.textContent = label;
    return o;
  }
  function field(label, control, hint){
    const row = el('div', {class:'prefs-row'});
    row.appendChild(el('label', {class:'prefs-label'}, label));
    row.appendChild(control);
    if(hint) row.appendChild(el('p', {class:'prefs-hint'}, hint));
    return row;
  }

  function buildDialog(){
    const overlay = el('div', {
      class:'modal-overlay', id:'modal-preferences',
      role:'dialog', 'aria-modal':'true', 'aria-labelledby':'prefs-title'
    });
    const modal = el('div', {class:'modal prefs-modal'});

    const header = el('div', {class:'modal-header'});
    header.appendChild(el('h3', {id:'prefs-title', 'data-i18n':'common.workspace_prefs'}, t('common.workspace_prefs', 'Workspace Preferences')));
    const close = el('button', {class:'modal-close', type:'button', 'aria-label':t('common.close', 'Close')}, '×');
    close.addEventListener('click', () => global.Float && global.Float.closeModal(overlay));
    header.appendChild(close);

    const body = el('div', {class:'modal-body'});

    /* Theme (owned by float.js) */
    const themeSelect = el('select', {id:'prefs-theme'});
    [['auto','common.theme_auto','Auto'],['light','common.theme_light','Light'],['dark','common.theme_dark','Dark']]
      .forEach(([v, key, fb]) => themeSelect.appendChild(option(v, t(key, fb))));
    themeSelect.addEventListener('change', () => {
      if(global.Float) global.Float.setThemeMode(themeSelect.value);
    });
    body.appendChild(field(t('common.theme', 'Theme'), themeSelect,
      t('common.prefs_theme_hint', 'Auto follows the system setting.')));

    /* Density */
    const densitySelect = el('select', {id:'prefs-density'});
    densitySelect.appendChild(option('comfortable', t('common.comfortable', 'Comfortable')));
    densitySelect.appendChild(option('compact', t('common.compact', 'Compact')));
    densitySelect.addEventListener('change', () => set('density', densitySelect.value));
    body.appendChild(field(t('common.density', 'Interface density'), densitySelect,
      t('common.prefs_density_hint', 'Compact fits more controls on small screens.')));

    /* Layout preset */
    const layoutSelect = el('select', {id:'prefs-layout'});
    const layoutDesc = el('p', {class:'prefs-hint', id:'prefs-layout-desc'});
    layoutSelect.addEventListener('change', () => {
      set('layout', layoutSelect.value);
      const preset = global.FloatLayout ? global.FloatLayout.get(layoutSelect.value) : null;
      if(preset && preset.density) set('density', preset.density);
      syncDialog();
    });
    body.appendChild(field(t('common.layout', 'Layout preset'), layoutSelect, null));
    body.appendChild(layoutDesc);

    body.appendChild(el('p', {class:'prefs-note', 'data-i18n':'common.prefs_note'},
      t('common.prefs_note', 'Preferences apply to every app in the suite and are saved on this device.')));

    const footer = el('div', {class:'modal-footer'});
    const resetBtn = el('button', {class:'btn', type:'button', id:'prefs-reset'}, t('common.reset', 'Reset'));
    resetBtn.addEventListener('click', () => {
      reset();
      if(global.Float) global.Float.setThemeMode('auto');
      syncDialog();
    });
    const done = el('button', {class:'btn btn-primary', type:'button'}, t('common.ok', 'OK'));
    done.addEventListener('click', () => global.Float && global.Float.closeModal(overlay));
    footer.appendChild(resetBtn);
    footer.appendChild(done);

    modal.appendChild(header);
    modal.appendChild(body);
    modal.appendChild(footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    return overlay;
  }

  function fillLayoutOptions(){
    const select = dialog && dialog.querySelector('#prefs-layout');
    if(!select) return;
    select.innerHTML = '';
    const presets = global.FloatLayout ? global.FloatLayout.list() : [{id:'float', label:'Float'}];
    presets.forEach(p => {
      const label = p.i18n ? t(p.i18n, p.label) : p.label;
      select.appendChild(option(p.id, label));
    });
  }

  function syncDialog(){
    if(!dialog) return;
    const theme = dialog.querySelector('#prefs-theme');
    const density = dialog.querySelector('#prefs-density');
    const layout = dialog.querySelector('#prefs-layout');
    const desc = dialog.querySelector('#prefs-layout-desc');
    if(theme && global.Float) theme.value = global.Float.getThemeMode();
    if(density) density.value = state.density;
    fillLayoutOptions();
    if(layout) layout.value = state.layout;
    const preset = global.FloatLayout ? global.FloatLayout.get(state.layout) : null;
    if(desc){
      const text = preset ? (preset.i18nDesc ? t(preset.i18nDesc, preset.description) : preset.description) : '';
      desc.textContent = text || '';
    }
    if(global.FloatI18n) global.FloatI18n.apply();
  }

  function openDialog(){
    if(!dialog) dialog = buildDialog();
    syncDialog();
    if(global.Float){
      global.Float.initModals();
      global.Float.openModal(dialog);
    }else{
      dialog.classList.add('open');
      dialog.style.display = 'flex';
    }
    if(Core) Core.bus.emit('prefs:open');
  }

  function init(){
    apply();
    document.addEventListener('float:prefs', () => { if(dialog) syncDialog(); });
    if(global.FloatI18n) global.FloatI18n.on(() => { if(dialog) syncDialog(); });
    if(Core) Core.bus.emit('prefs:ready', all());
  }

  global.FloatPrefs = Object.freeze({
    init, apply, openDialog, reset,
    get, set, all,
    getProfile, setProfile, getPanels, setPanels,
    get density(){ return state.density; },
    get layout(){ return state.layout; }
  });

})(window);
