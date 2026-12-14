/* =========================================================================
   FLOAT SUITE: Workspace profiles
   A profile changes presentation and keys, never app logic:
     - density  'comfortable' | 'compact'
     - tokens   CSS custom properties applied to <html>
     - panels   { tools:false, inspector:true, ... }
     - shortcuts { [commandId]: {mod:[], key:''} }

   Profiles are per app and saved on the device. The HUD button and the
   Ctrl+Shift+P shortcut open the profile dialog. The same contract lets a
   plugin add a profile (Photopea-like, Notion-like, ...) without editing
   the app engine.
   ========================================================================= */
(function(global){
  'use strict';

  const Core = global.FloatCore;
  const DEFAULT_PROFILE = 'float';
  const profiles = new Map();

  /* Panels that the current shell can show/hide. The key is used in the
     html[data-panel-<key>] attribute; the selectors live in float.css. */
  const PANEL_DEFS = {
    paint: [
      {key:'tools', i18n:'common.panel_tools', label:'Tools'},
      {key:'inspector', i18n:'common.panel_inspector', label:'Inspector'},
      {key:'bottom', i18n:'common.panel_bottom', label:'Bottom bar'}
    ],
    inkling: [
      {key:'tools', i18n:'common.panel_tools', label:'Tools'},
      {key:'inspector', i18n:'common.panel_inspector', label:'Inspector'}
    ],
    thesis: [
      {key:'sidebar', i18n:'common.panel_sidebar', label:'Sidebar'},
      {key:'toolbar', i18n:'common.panel_toolbar', label:'Formatting bar'}
    ],
    notes: [
      {key:'sidebar', i18n:'common.panel_sidebar', label:'Sidebar'}
    ],
    mangoloops: [
      {key:'browser', label:'Browser'},
      {key:'rack', label:'Channel rack'}
    ],
    portal: []
  };

  const appliedTokens = new Set();
  let appliedDark = null;
  let activeId = DEFAULT_PROFILE;
  let dialog = null;
  let rebindTimer = null;

  function t(key, fallback){
    return global.FloatI18n ? global.FloatI18n.t(key) : fallback;
  }
  function currentApp(){
    const app = global.FloatSuite ? global.FloatSuite.current() : null;
    return app ? app.id : 'portal';
  }
  function profileLabel(profile){
    if(!profile) return t('common.profile_float', 'Float (default)');
    return profile.i18n ? t(profile.i18n, profile.label) : profile.label;
  }
  function profileDesc(profile){
    if(!profile) return t('common.profile_float_desc', 'The original Float look: strong borders, full panels and the default keys.');
    return profile.i18nDesc ? t(profile.i18nDesc, profile.description) : (profile.description || '');
  }
  /* What the user actually gets from a profile, in plain words. The dialog
     shows it under the chosen option so the switch is a visible trade in
     keys, starts and panels, not only a new colour. */
  function profileDetails(profile){
    if(!profile) return [];
    const lines = [];
    Object.keys(profile.shortcuts || {}).forEach(commandId => {
      const s = profile.shortcuts[commandId];
      lines.push((s.mod || []).concat(s.key).join('+') + ' · ' + commandLabel(commandId));
    });
    const d = profile.defaults || {};
    if(d.export) lines.push(t('profile.default_export', 'Default export') + ': ' + d.export.toUpperCase());
    if(d.notesView) lines.push(t('profile.default_view', 'Default view') + ': ' + t('notes.' + d.notesView, d.notesView));
    const hidden = panelsFor(profile.app)
      .filter(def => profile.panels && profile.panels[def.key] === false)
      .map(def => def.i18n ? t(def.i18n, def.label) : def.label);
    if(hidden.length) lines.push(t('profile.hides', 'Hides') + ': ' + hidden.join(', '));
    return lines;
  }

  function define(spec){
    if(!spec || !spec.id || !spec.app) return false;
    profiles.set(spec.id, Object.assign({
      id: spec.id,
      app: spec.app,
      label: spec.id,
      density: null,
      tokens: {},
      panels: {},
      shortcuts: {},
      defaults: {}
    }, spec));
    if(Core) Core.bus.emit('profile:define', {id:spec.id, app:spec.app});
    return true;
  }
  function get(id){ return profiles.get(id) || null; }
  function listFor(appId){
    return Array.from(profiles.values()).filter(p => p.app === appId);
  }
  function panelsFor(appId){ return PANEL_DEFS[appId] || []; }

  function clearTokens(){
    appliedTokens.forEach(prop => document.documentElement.style.removeProperty(prop));
    appliedTokens.clear();
  }
  function themeIsDark(){
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }
  /* A light accent on a dark page (or the other way round) can make a button
     unreadable, so a profile can give a second accent for the dark theme. */
  function applyTokens(profile){
    clearTokens();
    appliedDark = themeIsDark();
    if(!profile) return;
    const tokens = Object.assign({}, profile.tokens, appliedDark ? profile.tokensDark : null);
    Object.keys(tokens).forEach(prop => {
      if(prop.indexOf('--') !== 0) return;
      document.documentElement.style.setProperty(prop, tokens[prop]);
      appliedTokens.add(prop);
    });
  }
  function clearProfileShortcuts(){
    if(global.Float && global.Float.removeShortcuts){
      global.Float.removeShortcuts(s => !!s.profile);
    }
  }
  function commandLabel(commandId){
    const cmd = global.Float ? global.Float.findCommand(commandId) : null;
    return cmd ? global.Float.commandLabel(cmd) : commandId;
  }
  function bindShortcuts(profile){
    if(!global.Float || !global.Float.addCommandShortcut) return;
    const name = profileLabel(profile);
    Object.keys(profile.shortcuts || {}).forEach(commandId => {
      global.Float.addCommandShortcut(commandId, profile.shortcuts[commandId], {
        label: commandLabel(commandId) + ' · ' + name,
        group: 'workspace',
        persistent: true,
        profile: profile.id
      });
    });
  }
  function rebindShortcuts(){
    const profile = get(activeId);
    if(!profile) return;
    clearProfileShortcuts();
    bindShortcuts(profile);
  }

  function readPanelState(profile, restore){
    const app = currentApp();
    const saved = restore && global.FloatPrefs ? global.FloatPrefs.getPanels(app) : null;
    return Object.assign({}, profile && profile.panels, saved);
  }
  function writePanelAttributes(panelState){
    const root = document.documentElement;
    panelsFor(currentApp()).forEach(def => {
      const value = panelState[def.key];
      const on = value !== false && value !== 'off';
      root.setAttribute('data-panel-' + def.key, on ? 'on' : 'off');
    });
  }

  function apply(id, opts){
    opts = opts || {};
    const app = currentApp();
    const profile = id && id !== DEFAULT_PROFILE ? get(id) : null;
    activeId = profile ? profile.id : DEFAULT_PROFILE;
    const root = document.documentElement;

    clearTokens();
    clearProfileShortcuts();

    const panelState = readPanelState(profile, !!opts.restore);
    writePanelAttributes(panelState);

    if(profile){
      root.setAttribute('data-ui-profile', profile.id);
      applyTokens(profile);
      bindShortcuts(profile);
      if(profile.density && global.FloatPrefs) global.FloatPrefs.set('density', profile.density);
    }else{
      root.removeAttribute('data-ui-profile');
      applyTokens(null);
      /* Explicit switch back to Float restores the default density. A page
         load keeps whatever density the user already saved. */
      if(opts.persist !== false && global.FloatPrefs) global.FloatPrefs.set('density', 'comfortable');
    }

    if(global.FloatPrefs){
      if(opts.persist !== false) global.FloatPrefs.setProfile(app, activeId);
      if(opts.persist !== false) global.FloatPrefs.setPanels(app, panelState);
    }

    refreshHudButton();
    if(Core) Core.bus.emit('profile:change', {app, id:activeId, profile});
    /* Apps read `defaults` from the profile, so send the profile itself. */
    document.dispatchEvent(new CustomEvent('float:profile', {detail:{app, id:activeId, profile}}));
    return activeId;
  }

  function setPanel(key, on){
    const app = currentApp();
    const root = document.documentElement;
    root.setAttribute('data-panel-' + key, on ? 'on' : 'off');
    if(global.FloatPrefs){
      const next = {};
      panelsFor(app).forEach(def => {
        next[def.key] = root.getAttribute('data-panel-' + def.key) !== 'off';
      });
      global.FloatPrefs.setPanels(app, next);
    }
    if(Core) Core.bus.emit('profile:panel', {app, key, on:!!on});
  }

  function refreshHudButton(){
    const btn = document.getElementById('hud-profiles');
    if(!btn) return;
    const profile = get(activeId);
    const name = profileLabel(profile);
    const section = t('common.workspace_profile', 'Workspace profile');
    btn.title = section + ': ' + name;
    btn.setAttribute('aria-label', section + ': ' + name);
    const span = btn.querySelector('.hud-profile-name');
    if(span) span.textContent = name;
  }

  /* ----- Dialog ------------------------------------------------------- */
  function el(tag, attrs, text){
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => {
      if(k === 'class') node.className = attrs[k];
      else if(attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    if(text != null) node.textContent = text;
    return node;
  }
  function radioOption(value, name, description, checked, details){
    const input = el('input', {type:'radio', name:'workspace-profile', value});
    input.checked = checked;
    const text = el('span', {class:'profile-text'});
    text.appendChild(el('span', {class:'profile-name'}, name));
    if(description) text.appendChild(el('span', {class:'profile-desc'}, description));
    if(checked && details && details.length){
      const list = el('ul', {class:'profile-detail'});
      details.forEach(line => list.appendChild(el('li', {}, line)));
      text.appendChild(list);
    }
    const label = el('label', {class:'profile-option' + (checked ? ' selected' : '')});
    label.appendChild(input);
    label.appendChild(text);
    input.addEventListener('change', () => {
      if(!input.checked) return;
      apply(value);
      render();
      if(global.Float) global.Float.toast(t('common.profile_applied', 'Profile applied') + ': ' + name, 'success', 1400);
    });
    return label;
  }

  function buildDialog(){
    const overlay = el('div', {
      class:'modal-overlay', id:'modal-profiles',
      role:'dialog', 'aria-modal':'true', 'aria-labelledby':'profiles-title'
    });
    const modal = el('div', {class:'modal profiles-modal'});
    const header = el('div', {class:'modal-header'});
    header.appendChild(el('h3', {id:'profiles-title', 'data-i18n':'common.workspace_profile'}, t('common.workspace_profile', 'Workspace profile')));
    const close = el('button', {class:'modal-close', type:'button', 'aria-label':t('common.close', 'Close')}, '×');
    close.addEventListener('click', () => global.Float && global.Float.closeModal(overlay));
    header.appendChild(close);

    const body = el('div', {class:'modal-body', id:'profiles-body'});
    const footer = el('div', {class:'modal-footer'});
    const reset = el('button', {class:'btn', type:'button'}, t('common.profile_reset', 'Back to Float'));
    reset.addEventListener('click', () => {
      apply(DEFAULT_PROFILE);
      if(global.FloatPrefs) global.FloatPrefs.setPanels(currentApp(), {});
      render();
      if(global.Float) global.Float.toast(t('common.profile_reset_done', 'Float layout restored'), 'info', 1400);
    });
    const done = el('button', {class:'btn btn-primary', type:'button'}, t('common.ok', 'OK'));
    done.addEventListener('click', () => global.Float && global.Float.closeModal(overlay));
    footer.appendChild(reset);
    footer.appendChild(done);

    modal.appendChild(header);
    modal.appendChild(body);
    modal.appendChild(footer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    return overlay;
  }

  function render(){
    if(!dialog) return;
    const app = currentApp();
    const body = dialog.querySelector('#profiles-body');
    body.innerHTML = '';

    /* Profiles: native radio group, so arrow keys and screen readers work. */
    const profileSet = el('fieldset', {class:'profile-group'});
    profileSet.appendChild(el('legend', {}, t('common.workspace_profile_choose', 'Choose a profile for this app')));
    profileSet.appendChild(radioOption(DEFAULT_PROFILE, profileLabel(null), profileDesc(null), activeId === DEFAULT_PROFILE));
    listFor(app).forEach(profile => {
      profileSet.appendChild(radioOption(profile.id, profileLabel(profile), profileDesc(profile), activeId === profile.id, profileDetails(profile)));
    });
    body.appendChild(profileSet);

    /* Panels */
    const defs = panelsFor(app);
    if(defs.length){
      const panelSet = el('fieldset', {class:'profile-group'});
      panelSet.appendChild(el('legend', {}, t('common.panels', 'Panels')));
      const grid = el('div', {class:'profile-panels'});
      defs.forEach(def => {
        const input = el('input', {type:'checkbox'});
        input.checked = document.documentElement.getAttribute('data-panel-' + def.key) !== 'off';
        input.addEventListener('change', () => setPanel(def.key, input.checked));
        const label = el('label', {class:'panel-toggle'});
        label.appendChild(input);
        label.appendChild(el('span', {}, def.i18n ? t(def.i18n, def.label) : def.label));
        grid.appendChild(label);
      });
      panelSet.appendChild(grid);
      body.appendChild(panelSet);
    }

    body.appendChild(el('p', {class:'prefs-note'}, t('common.profile_note', 'Profiles change layout, panels and shortcut keys. Files and documents stay the same.')));
    if(global.FloatI18n) global.FloatI18n.apply();
  }

  function openDialog(){
    if(!dialog) dialog = buildDialog();
    render();
    if(global.Float){
      global.Float.initModals();
      global.Float.openModal(dialog);
    }else{
      dialog.classList.add('open');
      dialog.style.display = 'flex';
    }
    if(Core) Core.bus.emit('profiles:open', {app:currentApp(), id:activeId});
  }

  /* Palette entries for the profiles of the current app. */
  function registerCommands(){
    if(!global.Float) return;
    global.Float.registerCommand({
      id: 'profile.default',
      i18n: 'common.profile_float',
      group: 'workspace',
      run: () => apply(DEFAULT_PROFILE)
    });
    listFor(currentApp()).forEach(profile => {
      global.Float.registerCommand({
        id: 'profile.apply.' + profile.id,
        i18n: profile.i18n,
        label: profile.label,
        group: 'workspace',
        run: () => apply(profile.id)
      });
    });
  }

  function init(){
    const app = currentApp();
    const saved = global.FloatPrefs ? global.FloatPrefs.getProfile(app) : null;
    apply(saved || DEFAULT_PROFILE, {persist:false, restore:true});
    registerCommands();
    refreshHudButton();

    /* App commands register after this file loads. When they do, relabel the
       profile shortcuts once so the shortcuts overlay shows real names. */
    if(Core){
      Core.bus.on('command:register', () => {
        if(rebindTimer) return;
        rebindTimer = setTimeout(() => {
          rebindTimer = null;
          rebindShortcuts();
        }, 80);
      });
      Core.bus.on('prefs:reset', () => apply(DEFAULT_PROFILE, {persist:false}));
    }
    if(global.FloatI18n){
      global.FloatI18n.on(() => { refreshHudButton(); if(dialog) render(); });
    }
    /* The accent follows the theme without a reload. */
    new MutationObserver(() => {
      if(themeIsDark() === appliedDark) return;
      applyTokens(get(activeId));
    }).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
  }

  global.FloatProfiles = Object.freeze({
    init, define, get, listFor, panelsFor,
    apply, setPanel, openDialog, refreshHudButton,
    get activeId(){ return activeId; },
    get defaultId(){ return DEFAULT_PROFILE; },
    shortcutFor(commandId){
      const profile = get(activeId);
      return (profile && profile.shortcuts && profile.shortcuts[commandId]) || null;
    }
  });

  /* ----- Built-in profiles -------------------------------------------- */
  const FLAT = {
    '--radius':'0px', '--radius-sm':'0px', '--radius-lg':'0px',
    '--bw':'1px', '--bw-sm':'1px',
    '--shadow':'none', '--shadow-sm':'none', '--shadow-hover':'none',
    '--shadow-active':'none',
    '--font-ui':"'Inter',sans-serif", '--font-head':"'Inter',sans-serif"
  };
  /* The accent is what makes a profile look like the app the user came from.
     Shapes stay in FLAT/SOFT; only --c-primary changes here. */
  const ACCENT = c => ({'--c-primary': c});
  const SOFT = {
    '--radius':'6px', '--radius-sm':'4px', '--radius-lg':'10px',
    '--bw':'1px', '--bw-sm':'1px',
    '--shadow':'0 4px 14px rgba(0,0,0,.10)',
    '--shadow-sm':'0 1px 3px rgba(0,0,0,.10)',
    '--shadow-lg':'0 12px 32px rgba(0,0,0,.16)',
    '--shadow-hover':'0 6px 20px rgba(0,0,0,.14)',
    '--shadow-active':'0 1px 2px rgba(0,0,0,.14)',
    '--font-ui':"'Inter',sans-serif", '--font-head':"'Inter',sans-serif"
  };

  define({
    id:'photoshop', app:'paint',
    i18n:'profile.photoshop', i18nDesc:'profile.photoshop_desc',
    label:'Photoshop / Photopea', density:'compact',
    tokens:Object.assign({}, FLAT, {'--radius':'2px','--radius-sm':'2px','--right-w':'260px'}, ACCENT('#2680EB')),
    tokensDark:ACCENT('#3C78C8'),
    shortcuts:{
      'layer.add': {mod:['Ctrl','Shift'], key:'N'},
      'layer.duplicate': {mod:['Ctrl'], key:'J'},
      'layer.mergeDown': {mod:['Ctrl'], key:'E'},
      'edit.flatten': {mod:['Ctrl','Shift'], key:'E'},
      'file.export': {mod:['Ctrl','Shift'], key:'S'}
    }
  });
  define({
    id:'paintnet', app:'paint',
    i18n:'profile.paintnet', i18nDesc:'profile.paintnet_desc',
    label:'Paint.NET', density:'compact',
    tokens:Object.assign({}, FLAT, {'--right-w':'260px','--sidebar-w':'66px'}, ACCENT('#1B7FD4')),
    tokensDark:ACCENT('#2F7BB8'),
    panels:{bottom:false},
    shortcuts:{
      'layer.add': {mod:['Ctrl','Shift'], key:'N'},
      'layer.duplicate': {mod:['Ctrl','Shift'], key:'D'},
      'layer.mergeDown': {mod:['Ctrl'], key:'M'},
      'edit.flatten': {mod:['Ctrl','Shift'], key:'F'}
    }
  });
  define({
    id:'illustrator', app:'inkling',
    i18n:'profile.illustrator', i18nDesc:'profile.illustrator_desc',
    label:'Illustrator', density:'compact',
    tokens:Object.assign({}, FLAT, {'--radius':'3px','--radius-sm':'2px','--toolbar-w':'56px','--right-w':'300px'}, ACCENT('#C2410C')),
    tokensDark:ACCENT('#C85A1E'),
    shortcuts:{
      'file.exportPng': {mod:['Ctrl','Shift'], key:'E'},
      'file.exportSvg': {mod:['Ctrl','Shift'], key:'S'},
      'edit.deselect': {mod:['Ctrl','Shift'], key:'A'}
    }
  });
  define({
    id:'inkscape', app:'inkling',
    i18n:'profile.inkscape', i18nDesc:'profile.inkscape_desc',
    label:'Inkscape', density:'comfortable',
    tokens:Object.assign({}, FLAT, {'--toolbar-w':'58px','--right-w':'280px'}, ACCENT('#52525B')),
    tokensDark:ACCENT('#6B6B75'),
    shortcuts:{
      'file.exportPng': {mod:['Ctrl','Shift'], key:'E'},
      'file.exportSvg': {mod:['Ctrl','Shift'], key:'S'}
    }
  });
  define({
    id:'word', app:'thesis',
    i18n:'profile.word', i18nDesc:'profile.word_desc',
    label:'Word', density:'compact',
    tokens:Object.assign({}, FLAT, {'--radius':'2px','--radius-sm':'2px','--sidebar-w':'280px'}, ACCENT('#2B579A')),
    tokensDark:ACCENT('#3F6FA8'),
    defaults:{export:'docx'},
    shortcuts:{
      'file.saveAs': {mod:['Ctrl','Shift'], key:'S'},
      'file.export': {mod:['Ctrl','Shift'], key:'E'},
      'format.bullet': {mod:['Ctrl','Shift'], key:'L'}
    }
  });
  define({
    id:'docs', app:'thesis',
    i18n:'profile.docs', i18nDesc:'profile.docs_desc',
    label:'Google Docs', density:'comfortable',
    tokens:Object.assign({}, SOFT, {'--sidebar-w':'280px'}, ACCENT('#1A73E8')),
    tokensDark:ACCENT('#3C82E0'),
    /* Docs has no pane on the left: the page is the whole window. */
    panels:{sidebar:false},
    defaults:{export:'docx'},
    shortcuts:{
      'format.bullet': {mod:['Ctrl','Shift'], key:'8'},
      'format.number': {mod:['Ctrl','Shift'], key:'7'},
      'file.export': {mod:['Ctrl','Shift'], key:'E'}
    }
  });
  define({
    id:'writer', app:'thesis',
    i18n:'profile.writer', i18nDesc:'profile.writer_desc',
    label:'LibreOffice Writer', density:'comfortable',
    tokens:Object.assign({}, FLAT, {'--sidebar-w':'260px'}, ACCENT('#18A303')),
    tokensDark:ACCENT('#1E9C3F'),
    panels:{sidebar:false},
    defaults:{export:'odt'},
    shortcuts:{
      'file.saveAs': {mod:['Ctrl','Shift'], key:'S'},
      'format.bullet': {mod:['Shift'], key:'F12'},
      'format.number': {mod:[], key:'F12'}
    }
  });
  define({
    id:'notion', app:'notes',
    i18n:'profile.notion', i18nDesc:'profile.notion_desc',
    label:'Notion', density:'comfortable',
    tokens:Object.assign({}, SOFT, {'--notes-sidebar':'280px'}, ACCENT('#3F3F46')),
    tokensDark:ACCENT('#55555E'),
    defaults:{notesView:'edit'},
    shortcuts:{
      'edit.search': {mod:['Ctrl'], key:'P'},
      'edit.copyMD': {mod:['Ctrl','Shift'], key:'C'},
      'file.export': {mod:['Ctrl','Shift'], key:'E'}
    }
  });
  define({
    id:'obsidian', app:'notes',
    i18n:'profile.obsidian', i18nDesc:'profile.obsidian_desc',
    label:'Obsidian', density:'comfortable',
    tokens:Object.assign({}, FLAT, {'--radius':'4px','--radius-sm':'3px','--notes-sidebar':'240px'}, ACCENT('#7C3AED')),
    tokensDark:ACCENT('#7E57D6'),
    defaults:{notesView:'split'},
    shortcuts:{
      'edit.search': {mod:['Ctrl'], key:'O'},
      'file.daily': {mod:['Ctrl','Shift'], key:'D'},
      'file.export': {mod:['Ctrl','Shift'], key:'E'}
    }
  });

})(window);
