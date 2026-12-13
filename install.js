let installPrompt = null;
function showInstall() {
  const dialog = document.querySelector('#installDialog');
  dialog.showModal(); dialog.scrollTop = 0;
}
addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); installPrompt = event;
  document.querySelector('#pwaInstall').hidden = false;
});
async function installPwa() {
  if (!installPrompt) return;
  await installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null; document.querySelector('#pwaInstall').hidden = true;
}
function networkStatus() {
  document.querySelector('#networkStatus').textContent = navigator.onLine
    ? 'Travel Atlas · 行程离线可读 / 地图需联网'
    : '当前离线 · 可看行程，地图与导航需联网';
}
addEventListener('online', networkStatus);
addEventListener('offline', networkStatus);
networkStatus();
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    document.querySelector('#cacheStatus').textContent = '离线行程已就绪（地图瓦片不离线保存）。';
  }).catch(error => {
    console.error('Offline setup failed', error);
    document.querySelector('#cacheStatus').textContent = '离线缓存失败，请联网重试；当前未保证离线可用。';
  });
} else {
  document.querySelector('#cacheStatus').textContent = '网页安装和离线缓存需要 HTTPS 或 localhost。';
}
