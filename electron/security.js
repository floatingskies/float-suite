/* =========================================================================
   Float Suite: shared Electron hardening

   Every app window gets the same rules:
   - popups are denied; http(s) links open in the system browser
   - in-window navigation is limited to local file:// pages
   - webviews and permission requests (camera, mic, notifications, ...) are denied
   ========================================================================= */
'use strict';

const { app, shell, session } = require('electron');

function isSafeExternal(url){
  try{
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  }catch(e){ return false; }
}

function hardenWebContents(contents){
  if(!contents) return;

  contents.setWindowOpenHandler(({ url }) => {
    if(isSafeExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  function guardNavigation(event, url){
    if(typeof url === 'string' && url.startsWith('file://')) return;
    event.preventDefault();
    if(isSafeExternal(url)) shell.openExternal(url);
  }
  contents.on('will-navigate', guardNavigation);
  contents.on('will-redirect', guardNavigation);
  contents.on('will-attach-webview', event => event.preventDefault());
}

function hardenApp(){
  app.whenReady().then(() => {
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
  });
}

module.exports = { hardenWebContents, hardenApp, isSafeExternal };
