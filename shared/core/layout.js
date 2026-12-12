/* =========================================================================
   FLOAT SUITE: Layout presets
   Declarative presets. A preset may set:
     - density:   'comfortable' | 'compact'
     - tokens:    CSS custom properties applied to <html>
     - shortcuts: { [commandId]: {mod:[], key:''} }  (per-preset key map)
   Presets change presentation only. App engines do not know about them.
   This is the extension point for the post-5.x adaptive UX.
   ========================================================================= */
(function(global){
  'use strict';

  const presets = new Map();
  const appliedTokens = new Set();
  let currentId = 'float';

  function define(preset){
    if(!preset || !preset.id) return false;
    presets.set(preset.id, Object.assign({
      id: preset.id,
      label: preset.id,
      description: '',
      density: null,
      tokens: {},
      shortcuts: {}
    }, preset));
    if(global.FloatCore) global.FloatCore.bus.emit('layout:define', {id:preset.id});
    return true;
  }

  function get(id){ return presets.get(id) || null; }

  function list(){ return Array.from(presets.values()); }

  function clearTokens(){
    appliedTokens.forEach(prop => document.documentElement.style.removeProperty(prop));
    appliedTokens.clear();
  }

  function apply(id, opts){
    const preset = presets.get(id) || presets.get('float');
    if(!preset) return null;
    const root = document.documentElement;

    clearTokens();
    Object.keys(preset.tokens || {}).forEach(prop => {
      if(prop.indexOf('--') !== 0) return;
      root.style.setProperty(prop, preset.tokens[prop]);
      appliedTokens.add(prop);
    });

    currentId = preset.id;
    root.setAttribute('data-layout', preset.id);
    if(!(opts && opts.silent) && global.FloatCore){
      global.FloatCore.bus.emit('layout:change', {id:preset.id, preset:Object.assign({}, preset)});
    }
    return preset;
  }

  function current(){ return presets.get(currentId) || null; }

  /* Key override for a command, if the active preset declares one. */
  function shortcutFor(commandId){
    const preset = current();
    if(!preset || !preset.shortcuts) return null;
    return preset.shortcuts[commandId] || null;
  }

  /* 5.x presets. Post-5.x presets (Photoshop-like, Notion-like) register
     the same way from a JSON/JS file; no app code changes. */
  define({
    id:'float',
    label:'Float',
    i18n:'common.layout_float',
    description:'Balanced spacing with the full HUD and side panels.',
    i18nDesc:'common.layout_float_desc',
    density:'comfortable',
    tokens:{}
  });
  define({
    id:'studio',
    label:'Studio',
    i18n:'common.layout_studio',
    description:'Compact chrome that gives the canvas and document more room.',
    i18nDesc:'common.layout_studio_desc',
    density:'compact',
    tokens:{'--ui-gap':'6px','--ui-pad':'8px','--row-h':'26px'}
  });

  global.FloatLayout = Object.freeze({
    define, get, list, apply, current, shortcutFor,
    get activeId(){ return currentId; }
  });

})(window);
