/* Language is part of each URL. Both versions contain complete, pre-rendered HTML. */
(() => {
  'use strict';
  const links = [...document.querySelectorAll('[data-language]')];
  function syncLanguageLinks() {
    const current = new URL(location.href);
    for (const link of links) {
      const url = new URL(link.getAttribute('href'), location.href);
      url.search = '';
      for (const name of ['category', 'slug']) {
        if (current.searchParams.has(name)) url.searchParams.set(name, current.searchParams.get(name));
      }
      url.hash = current.hash;
      link.href = url.href;
    }
  }
  window.syncLanguageLinks = syncLanguageLinks;
  syncLanguageLinks();
  addEventListener('popstate', syncLanguageLinks);
  addEventListener('hashchange', syncLanguageLinks);
})();
