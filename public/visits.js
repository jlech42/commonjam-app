// One report per visible, top-level document. Never send the page URL.
(() => {
  const hosts = document.currentScript.dataset.sites.split(' ');
  if (!hosts.includes(location.hostname) || location.protocol !== 'https:' || window.top !== window.self ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  function report() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', report);
    const automated = navigator.webdriver === true;
    // CommonJam promises not to keep an ID in the browser. Clear any earlier one.
    try { localStorage.removeItem('site.visitor.v1'); } catch { /* Storage can be blocked. */ }
    const page = location.pathname === '/singularitymusic' ? 'playlist' :
      location.hostname === 'jlech.com' && new URLSearchParams(location.search).has('track') ? 'track' : 'site';
    fetch('https://jlech.com/visit', {
      method: 'POST', credentials: 'omit', referrerPolicy: 'origin', keepalive: true,
      body: JSON.stringify({ id: '', page, automated }),
    }).catch(() => {});
  }
  document.addEventListener('visibilitychange', report);
  report();
})();
