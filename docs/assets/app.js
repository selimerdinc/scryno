/* Ürün sayfası: son sürümü GitHub'dan alır, kopyala butonlarını çalıştırır.
   Her hata sessizce yutulur; HTML'deki yedek bağlantı ve sürüm yerinde kalır. */
(function () {
  'use strict';

  function pickRelease(json, ext) {
    if (!json || !Array.isArray(json.assets)) return null;
    var asset = json.assets.find(function (a) {
      return a && typeof a.name === 'string' && a.name.toLowerCase().endsWith(ext);
    });
    if (!asset || !asset.browser_download_url) return null;
    var m = String(json.name || '').match(/\d+\.\d+\.\d+/);
    var version = m ? m[0] : String(json.tag_name || '').replace(/^v/, '');
    if (!version) return null;
    return { version: version, url: asset.browser_download_url };
  }

  function updateDownloads() {
    document.querySelectorAll('[data-download]').forEach(function (link) {
      var repo = link.getAttribute('data-repo');
      var ext = link.getAttribute('data-ext');
      if (!repo || !ext || typeof fetch !== 'function') return;
      fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' }
      })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (json) {
          var rel = json && pickRelease(json, ext);
          if (!rel) return;
          link.href = rel.url;
          document.querySelectorAll('[data-version]').forEach(function (el) {
            el.textContent = rel.version;
          });
        })
        .catch(function () {});
    });
  }

  function setupCopy() {
    document.querySelectorAll('[data-copy]').forEach(function (btn) {
      var label = btn.textContent;
      var timer;
      function show(text) {
        btn.textContent = text;
        clearTimeout(timer);
        timer = setTimeout(function () { btn.textContent = label; }, 2000);
      }
      btn.addEventListener('click', function () {
        var text = btn.getAttribute('data-copy');
        var clip = navigator.clipboard;
        if (!clip || typeof clip.writeText !== 'function') return show('Seçip kopyalayın');
        clip.writeText(text).then(
          function () { show('Kopyalandı'); },
          function () { show('Seçip kopyalayın'); }
        );
      });
    });
  }

  globalThis.SiteRelease = { pickRelease: pickRelease };

  function init() { updateDownloads(); setupCopy(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
