/* =========================================================================
   FLOAT SUITE: Shared runtime
   HUD (Ubuntu Unity style), theme manager, shortcuts registry, modal
   manager, toast helper, and a small DOM/Events utility layer.

   Depends on: shared/i18n.js (loaded before this file).
   ========================================================================= */
(function(global){
  'use strict';

  const I18n = global.FloatI18n;
  const Core = global.FloatCore;
  if(!I18n) console.warn('[float.js] i18n.js must be loaded first');
  if(!Core) console.warn('[float.js] shared/core/core.js must be loaded first');

  /* ----- DOM helpers -------------------------------------------------- */
  const $  = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  function el(tag, attrs={}, ...children){
    const node = document.createElement(tag);
    Object.keys(attrs).forEach(k => {
      if(k === 'class') node.className = attrs[k];
      else if(k === 'dataset') Object.assign(node.dataset, attrs[k]);
      else if(k.startsWith('on') && typeof attrs[k] === 'function') node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      else if(k === 'style' && typeof attrs[k] === 'object') Object.assign(node.style, attrs[k]);
      else if(attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    children.flat().forEach(c => {
      if(c == null || c === false) return;
      if(typeof c === 'string' || typeof c === 'number') node.appendChild(document.createTextNode(String(c)));
      else node.appendChild(c);
    });
    return node;
  }
  function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }
  function uid(){ return 'id-' + Math.random().toString(36).slice(2,9) + Date.now().toString(36).slice(-4); }

  /* ----- Toast -------------------------------------------------------- */
  let _toastContainer = null;
  function ensureToastContainer(){
    if(_toastContainer && document.body.contains(_toastContainer)) return _toastContainer;
    _toastContainer = $('#toast-container');
    if(!_toastContainer){
      _toastContainer = el('div', {class:'toast-container', id:'toast-container'});
      document.body.appendChild(_toastContainer);
    }
    return _toastContainer;
  }
  function toast(msg, type='', ms=2400){
    const c = ensureToastContainer();
    const t = el('div', {class:'toast ' + type, role:'status', 'aria-live':'polite'}, msg);
    c.appendChild(t);
    setTimeout(() => {
      t.style.animation = 'toast-out .25s ease forwards';
      setTimeout(() => t.remove(), 260);
    }, ms);
    return t;
  }

  /* ----- Theme manager (shared across the suite) --------------------- */
  const THEME_KEY = 'float_theme_mode';
  const THEME_APPS = ['float_theme_mode','paint_theme_mode','inkling_theme_mode','thesis_theme_mode'];

  function detectTheme(){
    try{
      const stored = localStorage.getItem(THEME_KEY);
      if(stored === 'light' || stored === 'dark') return stored;
    }catch(e){}
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(mode){
    const actual = mode === 'auto' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode;
    if(actual === 'dark') document.documentElement.setAttribute('data-theme','dark');
    else document.documentElement.removeAttribute('data-theme');
    document.dispatchEvent(new CustomEvent('float:theme', {detail:{mode, actual}}));
    return actual;
  }

  function getThemeMode(){
    try{ return localStorage.getItem(THEME_KEY) || 'auto'; }catch(e){ return 'auto'; }
  }

  function setThemeMode(mode){
    if(mode !== 'auto' && mode !== 'light' && mode !== 'dark') return;
    try{
      if(mode === 'auto') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, mode);
      // Sync to per-app keys for legacy compatibility
      THEME_APPS.forEach(k => {
        try{
          if(mode === 'auto') localStorage.removeItem(k);
          else localStorage.setItem(k, mode);
        }catch(e){}
      });
    }catch(e){}
    applyTheme(mode);
    updateThemeIcons(mode);
  }

  function cycleTheme(){
    const order = ['auto','light','dark'];
    const cur = getThemeMode();
    const next = order[(order.indexOf(cur)+1) % order.length];
    setThemeMode(next);
    return next;
  }

  function themeIcon(mode){
    if(mode === 'light') return 'fa-sun';
    if(mode === 'dark')  return 'fa-moon';
    return 'fa-circle-half-stroke';
  }
  function activeProfileName(){
    if(!global.FloatProfiles) return I18n ? I18n.t('common.profile_float') : 'Float';
    const profile = global.FloatProfiles.get(global.FloatProfiles.activeId);
    if(!profile) return I18n ? I18n.t('common.profile_float') : 'Float';
    return profile.i18n ? I18n.t(profile.i18n) : profile.label;
  }
  function themeLabel(mode){
    return I18n ? I18n.t('common.theme_'+(mode==='auto'?'auto':mode)) : mode;
  }
  function updateThemeIcons(mode){
    if(!mode) mode = getThemeMode();
    $$('.theme-icon').forEach(i => {
      i.className = 'fa-solid theme-icon ' + themeIcon(mode);
    });
    $$('.theme-label').forEach(l => { l.textContent = themeLabel(mode); });
  }

  // Listen to OS preference changes when in auto mode
  if(window.matchMedia){
    try{
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if(getThemeMode() === 'auto') applyTheme('auto');
      });
    }catch(e){}
  }

  // Cross-tab/cross-app sync
  window.addEventListener('storage', e => {
    if(THEME_APPS.indexOf(e.key) >= 0){
      const mode = e.newValue || 'auto';
      applyTheme(mode);
      updateThemeIcons(mode);
    }
    if(e.key === 'float_lang' && I18n){
      // i18n.js handles its own storage; just re-apply
      I18n.apply();
    }
  });

  /* ----- Modals ------------------------------------------------------- */
  let _modalReturnFocus = null;

  function trapModalFocus(e){
    if(e.key !== 'Tab') return;
    const overlay = e.currentTarget;
    const items = $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', overlay)
      .filter(node => node.offsetParent !== null);
    if(!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }

  function openModal(id){
    const overlay = (typeof id === 'string') ? document.getElementById(id) : id;
    if(!overlay) return;
    _modalReturnFocus = document.activeElement;
    if(overlay._closeTimer){ clearTimeout(overlay._closeTimer); overlay._closeTimer = null; }
    overlay.classList.add('open');
    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden', 'false');
    overlay.addEventListener('keydown', trapModalFocus);
    const focusable = overlay.querySelector('input,textarea,select,button');
    if(focusable) setTimeout(() => focusable.focus(), 60);
    document.dispatchEvent(new CustomEvent('float:modalopen', {detail:{overlay}}));
  }
  function closeModal(id){
    const overlay = (typeof id === 'string') ? document.getElementById(id) : id;
    if(!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.removeEventListener('keydown', trapModalFocus);
    if(overlay._closeTimer) clearTimeout(overlay._closeTimer);
    overlay._closeTimer = setTimeout(() => { overlay.style.display = ''; overlay._closeTimer = null; }, 180);
    const back = _modalReturnFocus;
    _modalReturnFocus = null;
    if(back && typeof back.focus === 'function' && document.contains(back)){
      setTimeout(() => back.focus(), 0);
    }
    document.dispatchEvent(new CustomEvent('float:modalclose', {detail:{overlay}}));
  }
  function bindModalClose(overlay){
    if(!overlay) return;
    overlay.addEventListener('click', e => {
      if(e.target === overlay) closeModal(overlay);
    });
    const x = overlay.querySelector('.modal-close');
    if(x) x.addEventListener('click', () => closeModal(overlay));
  }
  // Wire up all modals on the page
  function initModals(){
    $$('.modal-overlay').forEach(bindModalClose);
  }

  /* ----- Shortcuts registry + Help overlay --------------------------- */
  const _shortcuts = []; // {key, label, group, fn, mod, scope}
  function addShortcut(opts){
    if(!opts || !opts.key || typeof opts.fn !== 'function') return;
    _shortcuts.push(Object.assign({mod:[], group:'common', scope:null, label:''}, opts));
  }
  function addCommandShortcut(commandId, shortcut, opts){
    if(!shortcut || !shortcut.key) return;
    addShortcut(Object.assign({}, opts, {
      key: shortcut.key,
      mod: shortcut.mod || [],
      command: commandId,
      fn: () => executeCommand(commandId)
    }));
  }
  function getShortcuts(){ return _shortcuts.slice(); }
  function removeShortcuts(predicate){
    if(typeof predicate !== 'function') return;
    for(let i = _shortcuts.length - 1; i >= 0; i--){
      if(predicate(_shortcuts[i])) _shortcuts.splice(i, 1);
    }
  }
  /* Apps rebuild their shortcut set on every HUD refresh. Shortcuts marked
     persistent (suite-wide bindings) survive that rebuild. */
  function clearShortcuts(){
    for(let i = _shortcuts.length - 1; i >= 0; i--){
      if(!_shortcuts[i].persistent) _shortcuts.splice(i, 1);
    }
  }

  function resolveBinding(s){
    let ov = null;
    if(s && s.command){
      if(global.FloatProfiles) ov = global.FloatProfiles.shortcutFor(s.command);
      if(!ov && global.FloatLayout) ov = global.FloatLayout.shortcutFor(s.command);
    }
    return {
      mod: (ov && ov.mod) || s.mod || [],
      key: (ov && ov.key) || s.key
    };
  }

  function formatKeys(s){
    const binding = resolveBinding(s);
    const parts = [];
    binding.mod.forEach(m => parts.push(m));
    parts.push(binding.key);
    return parts.map(p => '<kbd>'+p.replace('Cmd','⌘').replace('Shift','⇧').replace('Alt','⌥').replace('Ctrl','⌃')+'</kbd>').join(' ');
  }

  function buildShortcutsOverlay(){
    let overlay = $('#shortcuts-overlay');
    if(!overlay){
      overlay = el('div', {class:'shortcuts-overlay', id:'shortcuts-overlay', role:'dialog', 'aria-modal':'true'});
      document.body.appendChild(overlay);
      overlay.addEventListener('click', e => { if(e.target === overlay) overlay.classList.remove('open'); });
    }
    const groups = {};
    _shortcuts.forEach(s => {
      const g = s.group || 'common';
      (groups[g] = groups[g] || []).push(s);
    });
    const groupOrder = ['file','edit','tools','view','insert','format','references','layers','filter','workspace','help','common'];
    const groupLabels = {
      file:'File',edit:'Edit',tools:'Tools',view:'View',insert:'Insert',
      format:'Format',references:'References',layers:'Layers',filter:'Filter',
      workspace:'Workspace',help:'Help',common:'General'
    };
    const html = ['<div class="shortcuts-modal" role="document">',
      '<h2><i class="fa-solid fa-keyboard"></i> ', I18n ? I18n.t('common.shortcuts') : 'Shortcuts', '</h2>',
      '<div class="modal-sub">', I18n ? I18n.t('common.hud_hint') : '', '</div>',
      '<div class="shortcuts-grid">'];
    groupOrder.forEach(g => {
      if(!groups[g]) return;
      html.push('<div class="shortcuts-section"><h3>'+groupLabels[g]+'</h3><ul class="shortcuts-list">');
      groups[g].forEach(s => {
        html.push('<li><span>'+s.label+'</span><span class="keys">'+formatKeys(s)+'</span></li>');
      });
      html.push('</ul></div>');
    });
    html.push('</div></div>');
    overlay.innerHTML = html.join('');
    return overlay;
  }
  function showShortcuts(){
    buildShortcutsOverlay();
    $('#shortcuts-overlay').classList.add('open');
  }
  function hideShortcuts(){
    const o = $('#shortcuts-overlay');
    if(o) o.classList.remove('open');
  }

  /* ----- Unity HUD ---------------------------------------------------- */
  /*
     HUD has two parts:
     1) Menubar: top of the app with File/Edit/View/etc. menus that drop
        down on click or Alt+underlined-letter.
     2) Search overlay: Alt (or Ctrl+Space) opens a command palette
        where the user types a command name and Enter executes it.
     Commands are registered via `registerCommand({id,label,i18n,group,run,shortcut})`.
     Either `label` or `i18n` is required: `i18n` is resolved live against
     the current language so labels follow the active locale.
  */
  /* The registry itself lives in shared/core/core.js so that non-UI code
     (presets, future panels, future plugins) can use commands too. */
  const _localCommands = [];
  function registerCommand(c){
    if(Core) { Core.commands.register(c); return; }
    if(!c || !c.id || typeof c.run !== 'function' || (!c.label && !c.i18n)) return;
    const existing = _localCommands.findIndex(x => x.id === c.id);
    if(existing >= 0) _localCommands[existing] = c;
    else _localCommands.push(c);
  }
  function clearCommands(){
    if(Core) { Core.commands.clear(); return; }
    _localCommands.length = 0;
  }
  function getCommands(){ return Core ? Core.commands.list() : _localCommands.slice(); }
  function findCommand(id){ return Core ? Core.commands.find(id) : _localCommands.find(c => c.id === id); }
  /* Recently used commands, shown first in the empty command palette. */
  const RECENT_KEY = 'float_recent_commands';
  function loadRecent(){
    try{
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(list) ? list.filter(x => typeof x === 'string').slice(0, 8) : [];
    }catch(e){ return []; }
  }
  function rememberRecent(id){
    if(!id) return;
    try{ localStorage.setItem(RECENT_KEY, JSON.stringify([id].concat(loadRecent().filter(x => x !== id)).slice(0, 8))); }catch(e){}
  }
  function executeCommand(id, payload){
    let ran = false;
    if(Core){
      ran = Core.commands.execute(id, payload);
    }else{
      const c = findCommand(id);
      if(c){ try{ c.run(payload); ran = true; }catch(e){ console.error(e); } }
    }
    if(ran) rememberRecent(id);
    return ran;
  }

  if(Core){
    Core.bus.on('command:error', msg => {
      const label = I18n ? I18n.t('common.error') : 'Error';
      const detail = (msg && msg.error && msg.error.message) || (msg && msg.id) || '';
      toast(label + (detail ? ': ' + detail : ''), 'danger');
    });
  }
  function commandLabel(c){
    if(!c) return '';
    if(c.i18n && I18n) return I18n.t(c.i18n);
    return c.label || c.id;
  }

  function buildHUD(spec){
    /*
      spec = {
        appName: 'paint',
        menus: [
          {label:'File', i18n:'paint.menu_file', items:[
            {label:'New', i18n:'common.new', shortcut:{mod:['Ctrl'],key:'N'}, cmd:'file.new'},
            {sep:true},
            {label:'Export…', i18n:'common.export_as', shortcut:{mod:['Ctrl'],key:'S'}, cmd:'file.export'},
          ]},
          ...
        ]
      }
    */
    let bar = $('#hud-menubar');
    if(bar) bar.remove();

    bar = el('div', {class:'hud-menubar', id:'hud-menubar', role:'menubar'});

    spec.menus.forEach((m, idx) => {
      const menu = el('div', {class:'hud-menu', role:'menuitem', 'aria-haspopup':'true', 'aria-expanded':'false'});
      const btn = el('button', {
        class:'hud-menu-btn',
        type:'button',
        onclick: e => { e.stopPropagation(); toggleMenu(menu); }
      }, m.i18n ? I18n.t(m.i18n) : m.label);
      btn.setAttribute('data-menu-index', idx);
      menu.appendChild(btn);

      const dd = el('div', {class:'hud-dropdown', role:'menu'});
      (m.items || []).forEach(item => {
        if(item.sep){ dd.appendChild(el('div', {class:'hud-sep'})); return; }
        const label = item.i18n ? I18n.t(item.i18n) : item.label;
        const kbd = item.shortcut ? formatKeys(item.shortcut) : '';
        const btn2 = el('button', {
          class:'hud-item', type:'button', role:'menuitem',
          onclick: () => {
            closeAllMenus();
            if(item.cmd){
              if(!executeCommand(item.cmd)){
                const c = findCommand(item.cmd);
                if(c && c.enabled && !c.enabled()) toast(I18n.t('common.error') + ': ' + item.cmd, 'warn');
              }
            } else if(item.run){ try{item.run();}catch(e){console.error(e);} }
          }
        }, el('span', {class:'hud-item-label'}, label), el('span', {class:'hud-kbd'}, kbd));
        if(item.disabled) btn2.disabled = true;
        dd.appendChild(btn2);
      });
      menu.appendChild(dd);
      // Keyboard navigation: Left/Right moves between menus, Up/Down between
      // items, Home/End jump, Escape closes and returns to the menu button.
      menu.addEventListener('keydown', e => {
        const items = () => $$('.hud-item:not([disabled])', dd);
        const list = items();
        const current = list.indexOf(document.activeElement);
        if(e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
          e.preventDefault();
          const buttons = $$('.hud-menubar > .hud-menu > .hud-menu-btn');
          const i = buttons.indexOf(btn);
          const next = buttons[(i + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
          if(next){
            const wasOpen = !!bar.querySelector('.hud-menu.open');
            next.focus();
            if(wasOpen) next.click();
          }
          return;
        }
        if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
          e.preventDefault();
          if(!menu.classList.contains('open')){ toggleMenu(menu); return; }
          if(!list.length) return;
          const step = e.key === 'ArrowDown' ? 1 : -1;
          const idx = current < 0 ? (step > 0 ? 0 : list.length - 1) : (current + step + list.length) % list.length;
          list[idx].focus();
        }else if(e.key === 'Home' || e.key === 'End'){
          if(!menu.classList.contains('open') || !list.length) return;
          e.preventDefault();
          list[e.key === 'Home' ? 0 : list.length - 1].focus();
        }else if(e.key === 'Escape'){
          if(menu.classList.contains('open')){ e.preventDefault(); closeAllMenus(); btn.focus(); }
        }else if((e.key === 'Enter' || e.key === ' ') && document.activeElement === btn){
          e.preventDefault();
          toggleMenu(menu);
        }
      });
      bar.appendChild(menu);
    });

    // Right side: HUD hint, language select, theme, shortcuts
    const right = el('div', {class:'hud-menubar-right'});
    const hint = el('span', {class:'hud-hint', 'aria-hidden':'true'},
      el('kbd', {}, 'Alt'),
      ' ' + (I18n ? I18n.t('common.hud_hint') : 'for commands')
    );
    right.appendChild(hint);

    // App switcher: first-class cross-app navigation from every page.
    if(global.FloatSuite){
      const currentApp = global.FloatSuite.current();
      const switcher = el('div', {class:'hud-menu hud-switcher'});
      const sBtn = el('button', {
        class:'hud-menu-btn', type:'button',
        'aria-haspopup':'menu', 'aria-expanded':'false',
        title: I18n ? I18n.t('common.apps') : 'Apps',
        onclick: e => { e.stopPropagation(); toggleMenu(switcher); }
      }, el('i', {class:'fa-solid fa-layer-group'}), el('span', {}, currentApp ? currentApp.name : 'Float Suite'));
      switcher.appendChild(sBtn);
      const sDd = el('div', {class:'hud-dropdown', role:'menu'});
      global.FloatSuite.apps().forEach(app => {
        const isCurrent = !!(currentApp && currentApp.id === app.id);
        const item = el('button', {
          class:'hud-item hud-switcher-item', type:'button', role:'menuitem',
          'aria-current': isCurrent ? 'page' : null,
          onclick: () => { closeAllMenus(); if(!isCurrent) global.FloatSuite.open(app.id); }
        },
          el('span', {class:'hs-icon'}, el('i', {class:'fa-solid ' + app.icon})),
          el('span', {class:'hud-item-label'}, app.name),
          isCurrent ? el('i', {class:'fa-solid fa-check'}) : null
        );
        sDd.appendChild(item);
      });
      switcher.appendChild(sDd);
      right.appendChild(switcher);
    }

    // Language selector
    const langSelect = el('select', {
      class:'hud-lang-select',
      'aria-label':'Language',
      onchange: e => { I18n.setLang(e.target.value); rebuildHUD(spec); }
    });
    (I18n ? I18n.supported() : ['en']).forEach(l => {
      const o = el('option', {value:l}, l.toUpperCase());
      if(I18n && I18n.getLang() === l) o.selected = true;
      langSelect.appendChild(o);
    });
    right.appendChild(langSelect);

    // Theme toggle button
    const themeBtn = el('button', {
      class:'hud-lang-select',
      type:'button',
      title: I18n ? I18n.t('common.theme') : 'Theme',
      'aria-label': I18n ? I18n.t('common.theme') : 'Theme',
      onclick: () => cycleTheme()
    }, el('i', {class:'fa-solid theme-icon ' + themeIcon(getThemeMode())}));
    right.appendChild(themeBtn);

    // Workspace profile (layout, panels and keys for this app)
    const profileBtn = el('button', {
      class:'hud-lang-select hud-profiles-btn',
      type:'button',
      id:'hud-profiles',
      'aria-haspopup':'dialog',
      title: (I18n ? I18n.t('common.workspace_profile') : 'Workspace profile'),
      'aria-label': (I18n ? I18n.t('common.workspace_profile') : 'Workspace profile'),
      onclick: () => {
        if(global.FloatProfiles) global.FloatProfiles.openDialog();
        else toast('Profiles are not available', 'warn');
      }
    }, el('i', {class:'fa-solid fa-palette'}), el('span', {class:'hud-profile-name'}, activeProfileName()));
    right.appendChild(profileBtn);

    // Workspace preferences (theme, density, layout preset)
    const prefsBtn = el('button', {
      class:'hud-lang-select',
      type:'button',
      id:'hud-preferences',
      title: I18n ? I18n.t('common.workspace_prefs') : 'Workspace Preferences',
      'aria-label': I18n ? I18n.t('common.workspace_prefs') : 'Workspace Preferences',
      onclick: () => {
        if(global.FloatPrefs) global.FloatPrefs.openDialog();
        else toast('Preferences are not available', 'warn');
      }
    }, el('i', {class:'fa-solid fa-sliders'}));
    right.appendChild(prefsBtn);

    // Help button
    const helpBtn = el('button', {
      class:'hud-lang-select',
      type:'button',
      title: I18n ? I18n.t('common.help') : 'Help',
      'aria-label': I18n ? I18n.t('common.help') : 'Help',
      onclick: () => showShortcuts()
    }, '?');
    right.appendChild(helpBtn);

    bar.appendChild(el('div', {class:'hud-menubar-spacer'}));
    bar.appendChild(right);

    // Register outside-click + Escape handlers once for the whole document.
    // These are global behaviours, not per-HUD: guard against duplicates.
    if(!_hudListenersBound){
      document.addEventListener('click', closeAllMenus);
      document.addEventListener('keydown', e => { if(e.key === 'Escape') closeAllMenus(); });
      _hudListenersBound = true;
    }

    return bar;
  }
  let _hudListenersBound = false;

  function mountHUD(spec){
    const bar = buildHUD(spec);
    const mount = $('#hud-mount') || $('.app-header') || document.body.firstChild;
    if(mount && mount.parentNode){
      mount.parentNode.insertBefore(bar, mount.nextSibling);
    }else{
      document.body.appendChild(bar);
    }
  }

  function rebuildHUD(spec){
    const old = $('#hud-menubar');
    if(old) old.remove();
    mountHUD(spec);
  }

  function toggleMenu(menu){
    const isOpen = menu.classList.contains('open');
    closeAllMenus();
    if(!isOpen){
      menu.classList.add('open');
      menu.setAttribute('aria-expanded', 'true');
      const first = menu.querySelector('.hud-item:not([disabled])');
      if(first) setTimeout(() => first.focus(), 0);
    }
  }
  function closeAllMenus(){
    $$('.hud-menu.open').forEach(m => {
      m.classList.remove('open');
      m.setAttribute('aria-expanded', 'false');
    });
  }

  /* ----- HUD search overlay ------------------------------------------ */
  let _searchState = {selected:0, items:[], spec:null};

  function ensureSearchOverlay(){
    let o = $('#hud-search-overlay');
    if(o) return o;
    o = el('div', {class:'hud-overlay', id:'hud-search-overlay', role:'dialog', 'aria-modal':'true'});
    const box = el('div', {class:'hud-search-box'});
    const input = el('input', {
      type:'search', class:'hud-search-input', id:'hud-search-input',
      placeholder: I18n ? I18n.t('common.hud_hint') : 'Search commands…',
      autocomplete:'off', spellcheck:'false'
    });
    const results = el('div', {class:'hud-results', id:'hud-search-results'});
    box.appendChild(input);
    box.appendChild(results);
    o.appendChild(box);
    document.body.appendChild(o);

    o.addEventListener('click', e => { if(e.target === o) closeSearchOverlay(); });
    input.addEventListener('input', () => renderSearchResults(input.value));
    input.addEventListener('keydown', e => {
      if(e.key === 'Escape'){ closeSearchOverlay(); }
      else if(e.key === 'ArrowDown'){ e.preventDefault(); _searchState.selected = Math.min(_searchState.items.length-1, _searchState.selected+1); paintSearchSelection(); }
      else if(e.key === 'ArrowUp'){ e.preventDefault(); _searchState.selected = Math.max(0, _searchState.selected-1); paintSearchSelection(); }
      else if(e.key === 'Enter'){
        e.preventDefault();
        const c = _searchState.items[_searchState.selected];
        if(c){ closeSearchOverlay(); executeCommand(c.id); }
      }
    });
    return o;
  }

  function openSearchOverlay(){
    const o = ensureSearchOverlay();
    o.classList.add('open');
    const input = $('#hud-search-input');
    input.value = '';
    setTimeout(() => input.focus(), 60);
    renderSearchResults('');
  }
  function closeSearchOverlay(){
    const o = $('#hud-search-overlay');
    if(o) o.classList.remove('open');
  }

  function renderSearchResults(query){
    const container = $('#hud-search-results');
    if(!container) return;
    const q = (query || '').toLowerCase().trim();
    let list = getCommands().map(c => {
      const label = commandLabel(c);
      return Object.assign({}, c, {_label:label, _group:c.group || 'common'});
    }).filter(c => !q || c._label.toLowerCase().indexOf(q) >= 0 || c._group.toLowerCase().indexOf(q) >= 0 || (c.id && c.id.indexOf(q)>=0));
    // Empty query: show recently used commands first.
    if(!q){
      const recent = loadRecent();
      if(recent.length){
        const rank = id => { const i = recent.indexOf(id); return i < 0 ? 999 : i; };
        list = list.map(c => Object.assign({}, c, {_rank: rank(c.id), _recent: rank(c.id) < 999}))
                   .sort((a, b) => a._rank - b._rank);
      }
    }
    _searchState.items = list;
    _searchState.selected = 0;
    if(!list.length){
      container.innerHTML = '<div class="hud-empty">'+I18n.t('common.no_results')+'</div>';
      return;
    }
    container.innerHTML = '';
    list.slice(0, 60).forEach((c, i) => {
      const groupText = c._recent ? (I18n ? I18n.t('common.recent') : 'Recent') : (c._group + ' › ' + c.id);
      const r = el('div', {class:'hud-result'+(i===0?' selected':''), tabindex:'-1', 'data-idx':i},
        el('div', {},
          el('div', {}, c._label),
          el('div', {class:'hud-result-group'}, groupText)
        ),
        c.shortcut ? el('kbd', {class:'hud-result-kbd'}, formatKeys(c.shortcut).replace(/<[^>]+>/g,'')) : null
      );
      r.addEventListener('click', () => { closeSearchOverlay(); executeCommand(c.id); });
      r.addEventListener('mouseenter', () => { _searchState.selected = i; paintSearchSelection(); });
      container.appendChild(r);
    });
  }
  function paintSearchSelection(){
    $$('#hud-search-results .hud-result').forEach((r,i) => r.classList.toggle('selected', i===_searchState.selected));
  }

  /* ----- Global keyboard wiring -------------------------------------- */
  document.addEventListener('keydown', e => {
    // Alt alone (no other keys) → open HUD search
    if(e.key === 'Alt' && !e.ctrlKey && !e.shiftKey && !e.metaKey){
      const tag = (e.target.tagName || '').toUpperCase();
      if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      openSearchOverlay();
      return;
    }
    // Ctrl+Space → also opens HUD search
    if(e.key === ' ' && e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey){
      const tag = (e.target.tagName || '').toUpperCase();
      if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      openSearchOverlay();
      return;
    }
    // ? (Shift+/) → shortcuts overlay
    if(e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey){
      const tag = (e.target.tagName || '').toUpperCase();
      if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      showShortcuts();
      return;
    }
    // Escape closes overlays/modals (topmost first)
    if(e.key === 'Escape'){
      const so = $('#shortcuts-overlay');
      if(so && so.classList.contains('open')){ so.classList.remove('open'); return; }
      const ho = $('#hud-search-overlay');
      if(ho && ho.classList.contains('open')){ closeSearchOverlay(); return; }
      const open = $$('.modal-overlay.open');
      if(open.length){ closeModal(open[open.length-1]); return; }
    }

    // Custom shortcuts (only when not in input)
    const tag = (e.target.tagName || '').toUpperCase();
    const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
    _shortcuts.forEach(s => {
      if(s.scope && !s.scope()) return;
      if(inField && !s.allowInField) return;
      const binding = resolveBinding(s);
      const mod = binding.mod || [];
      const wantCtrl = mod.indexOf('Ctrl')>=0 || mod.indexOf('Cmd')>=0;
      const wantShift = mod.indexOf('Shift')>=0;
      const wantAlt = mod.indexOf('Alt')>=0;
      const gotCtrl = e.ctrlKey || e.metaKey;
      if(wantCtrl !== gotCtrl) return;
      if(wantShift !== e.shiftKey) return;
      if(wantAlt !== e.altKey) return;
      // Normalize key
      const wanted = binding.key;
      let key = e.key;
      if(key === ' ') key = 'Space';
      if(wanted === 'Space' && e.key !== ' ') return;
      if(wanted.length === 1 && wanted !== key.toLowerCase() && wanted !== key.toUpperCase()) return;
      if(wanted.length > 1 && wanted !== key && wanted !== key.toLowerCase()) return;
      e.preventDefault();
      try{ s.fn(e); }catch(err){ console.error(err); }
    });
  });

  /* ----- Apply i18n on language change ------------------------------- */
  if(I18n){
    I18n.on(() => {
      I18n.apply();
      // Rebuild the HUD so menu labels update
      const spec = _currentSpec;
      if(spec) rebuildHUD(spec);
    });
  }

  let _currentSpec = null;
  function rememberSpec(spec){ _currentSpec = spec; }

  /* ----- Public API -------------------------------------------------- */
  global.Float = {
    $, $$, el, clamp, uid,
    toast,
    openModal, closeModal, initModals, bindModalClose,
    addShortcut, addCommandShortcut, getShortcuts, removeShortcuts, clearShortcuts, showShortcuts, hideShortcuts,
    getThemeMode, setThemeMode, cycleTheme, applyTheme, detectTheme, updateThemeIcons,
    registerCommand, getCommands, findCommand, clearCommands, commandLabel, executeCommand,
    mountHUD, rebuildHUD,
    openSearchOverlay, closeSearchOverlay,
    rememberSpec
  };

  /* ----- Global commands (available in every page) -------------------- */
  const APP_LABEL_KEYS = {
    portal:'common.back_to_suite',
    paint:'portal.app_paint_title',
    inkling:'portal.app_inkling_title',
    thesis:'portal.app_thesis_title',
    notes:'portal.app_notes_title',
    mangoloops:'portal.app_mangoloops_title'
  };
  const currentApp = global.FloatSuite ? global.FloatSuite.current() : null;
  if(global.FloatSuite){
    global.FloatSuite.apps().forEach(app => {
      if(currentApp && app.id === currentApp.id) return;
      registerCommand({
        id: 'suite.open.' + app.id,
        i18n: APP_LABEL_KEYS[app.id] || 'common.apps',
        group: 'suite',
        run: () => global.FloatSuite.open(app.id)
      });
    });
  }
  registerCommand({id:'app.search', i18n:'common.search', group:'view', run:() => openSearchOverlay()});
  registerCommand({id:'app.shortcuts', i18n:'common.shortcuts', group:'help', run:() => showShortcuts()});
  registerCommand({id:'app.theme', i18n:'common.toggle_theme', group:'view', run:() => cycleTheme()});
  registerCommand({id:'app.preferences', i18n:'common.workspace_prefs', group:'view', run:() => {
    if(global.FloatPrefs) global.FloatPrefs.openDialog();
  }});
  registerCommand({id:'app.profiles', i18n:'common.workspace_profile', group:'workspace', run:() => {
    if(global.FloatProfiles) global.FloatProfiles.openDialog();
  }});
  addCommandShortcut('app.preferences', {mod:['Ctrl'], key:','}, {
    label: I18n ? I18n.t('common.workspace_prefs') : 'Workspace Preferences',
    group: 'view',
    allowInField: true,
    persistent: true
  });
  addCommandShortcut('app.profiles', {mod:['Ctrl','Shift'], key:'P'}, {
    label: I18n ? I18n.t('common.workspace_profile') : 'Workspace profile',
    group: 'workspace',
    persistent: true
  });

  if(global.FloatSuite) global.FloatSuite.init();
  if(global.FloatPrefs) global.FloatPrefs.init();
  if(global.FloatProfiles) global.FloatProfiles.init();
  if(Core){
    Core.bus.on('profile:change', () => {
      const btn = $('#hud-profiles');
      if(!btn) return;
      const label = activeProfileName();
      btn.title = (I18n ? I18n.t('common.workspace_profile') : 'Workspace profile') + ': ' + label;
      btn.setAttribute('aria-label', btn.title);
      const span = btn.querySelector('.hud-profile-name');
      if(span) span.textContent = label;
    });
  }

})(window);
