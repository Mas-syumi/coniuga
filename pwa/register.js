// Service Worker の登録。登録するURLはこの関数1か所で作る。
(function () {
  function swUrl() {
    return new URL('sw.js', document.baseURI).href;
  }
  function isProduction() {
    // ビルドした dist を http(s) で配信したときだけ登録する（file:// で直接開いたときや ?nosw では登録しない）
    if (!/^https?:$/.test(location.protocol)) return false;
    try { if (new URLSearchParams(location.search).has('nosw')) return false; } catch (e) {}
    return true;
  }
  try {
    if (!('serviceWorker' in navigator) || !isProduction()) return;
    window.addEventListener('load', function () {
      try {
        navigator.serviceWorker.register(swUrl(), { scope: './' }).catch(function () {});
      } catch (e) {}
    });
  } catch (e) {}
})();
