'use strict';
let atharPrompt;
window.addEventListener('beforeinstallprompt', event => {
 event.preventDefault();
 atharPrompt = event;
});
window.addEventListener('appinstalled', () => { atharPrompt = null; });
document.getElementById('install-app')?.addEventListener('click', async event => {
 if (!atharPrompt) return;
 event.preventDefault();
 const prompt = atharPrompt;
 atharPrompt = null;
 try { await prompt.prompt(); }
 catch { window.location.assign('/install.html'); }
});
if ('serviceWorker' in navigator && window.isSecureContext) {
 window.addEventListener('load', () => {
  navigator.serviceWorker.register('/sw.js', {scope:'/',updateViaCache:'none'}).catch(() => {});
 });
}
