/* =========================================================================
   FLOAT SUITE: Suite registry
   One list of the apps, their entry points and their brand accents.
   The HUD app switcher, the portal and later launchers read this list.
   ========================================================================= */
(function(global){
  'use strict';

  const SUITE_VERSION = '5.4.1';

  const APPS = [
    {id:'portal',   name:'Float Suite', href:'index.html',  icon:'fa-house',          version:SUITE_VERSION, accent:'var(--c-primary)'},
    {id:'paint',    name:'Paint.web',   href:'paint.html',  icon:'fa-paintbrush',    version:'5.4.1',       accent:'var(--c-primary)'},
    {id:'inkling',  name:'Inkling',     href:'inkling.html',icon:'fa-pen-nib',       version:'5.4.1',       accent:'var(--c-pink)'},
    {id:'thesis',   name:'Thesis',      href:'thesis.html', icon:'fa-graduation-cap',version:'5.4.1',       accent:'var(--c-blue)'},
    {id:'notes',    name:'Notebase',    href:'notes.html',  icon:'fa-book-open',     version:'1.0',         accent:'var(--c-purple)'},
    {id:'mangoloops', name:'MangoLoops', href:'mangoloops.html', icon:'fa-music',    version:'1.0',         accent:'var(--c-orange)'}
  ];

  function list(){ return APPS.map(a => Object.assign({}, a)); }
  function get(id){ return APPS.find(a => a.id === id) || null; }

  function current(){
    const file = (global.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    return APPS.find(a => a.href.toLowerCase() === file) || null;
  }

  function open(id){
    const app = get(id);
    if(!app) return false;
    if(global.location.pathname.split('/').pop().toLowerCase() === app.href.toLowerCase()) return false;
    global.location.href = app.href;
    return true;
  }

  /* Fill [data-suite-version] badges. An app page shows its own version;
     the portal and any page without a match show the suite version. */
  function stampVersions(root){
    const scope = root || document;
    const app = current();
    const version = app ? app.version : SUITE_VERSION;
    scope.querySelectorAll('[data-suite-version]').forEach(node => {
      node.textContent = 'v' + version;
    });
    scope.querySelectorAll('[data-suite-version-text]').forEach(node => {
      node.textContent = version;
    });
  }

  function init(){
    stampVersions();
    if(global.FloatCore) global.FloatCore.bus.emit('suite:ready', {version:SUITE_VERSION, apps:list()});
  }

  global.FloatSuite = Object.freeze({
    version: SUITE_VERSION,
    apps: list,
    get,
    current,
    open,
    stampVersions,
    init
  });

})(window);
