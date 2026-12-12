/* =========================================================================
   FLOAT SUITE: Core (no DOM, no i18n)
   A tiny action bus plus the command registry.

   The presentation layer (HUD, menus, palette, shortcuts) only talks to
   commands. Apps register commands; nothing else needs to know how a
   feature is triggered. This is the seam that lets later 5.x presets
   remap menus, panels and keys without touching an app engine.
   ========================================================================= */
(function(global){
  'use strict';

  /* ----- Action bus --------------------------------------------------- */
  const _topics = new Map();

  function on(topic, fn){
    if(typeof fn !== 'function') return () => {};
    if(!_topics.has(topic)) _topics.set(topic, new Set());
    _topics.get(topic).add(fn);
    return () => off(topic, fn);
  }
  function off(topic, fn){
    const set = _topics.get(topic);
    if(set) set.delete(fn);
  }
  function once(topic, fn){
    const un = on(topic, (payload) => { un(); fn(payload); });
    return un;
  }
  function emit(topic, payload){
    const set = _topics.get(topic);
    if(!set) return;
    Array.from(set).forEach(fn => {
      try{ fn(payload); }
      catch(err){ console.error('[FloatCore] listener failed for "'+topic+'"', err); }
    });
  }

  /* ----- Command registry --------------------------------------------- */
  const _commands = new Map();

  function valid(c){
    return !!(c && typeof c.id === 'string' && c.id && typeof c.run === 'function' && (c.label || c.i18n));
  }

  function register(c){
    if(!valid(c)){
      console.warn('[FloatCore] ignored invalid command', c && c.id);
      return false;
    }
    _commands.set(c.id, c);
    emit('command:register', {id:c.id});
    return true;
  }
  function unregister(id){ return _commands.delete(id); }
  function clear(){ _commands.clear(); }
  function list(){ return Array.from(_commands.values()); }
  function find(id){ return _commands.get(id) || null; }
  function has(id){ return _commands.has(id); }

  function execute(id, payload){
    const cmd = _commands.get(id);
    if(!cmd){
      emit('command:missing', {id});
      return false;
    }
    if(cmd.enabled && !cmd.enabled()) return false;
    try{
      cmd.run(payload);
      emit('command:run', {id, payload});
      return true;
    }catch(err){
      console.error('[FloatCore] command "'+id+'" failed', err);
      emit('command:error', {id, error:err});
      return false;
    }
  }

  /* ----- Storage helper (namespaced, failure-safe) -------------------- */
  function readJSON(key, fallback){
    try{
      const raw = global.localStorage.getItem(key);
      if(!raw) return fallback;
      const value = JSON.parse(raw);
      return value == null ? fallback : value;
    }catch(err){ return fallback; }
  }
  function writeJSON(key, value){
    try{ global.localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch(err){ return false; }
  }

  global.FloatCore = Object.freeze({
    version: 1,
    bus: Object.freeze({on, off, once, emit}),
    commands: Object.freeze({register, unregister, clear, list, find, has, execute, valid}),
    readJSON,
    writeJSON
  });

})(window);
