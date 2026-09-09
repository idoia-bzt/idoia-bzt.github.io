/* Progressive enhancement: all pages and project content work without JavaScript. */
(() => {
  'use strict';
  document.documentElement.classList.add('js');
  const syncLanguages = () => window.syncLanguageLinks?.();

  const toggle = document.querySelector('[data-menu-toggle]');
  const nav = document.querySelector('[data-site-nav]');
  const mobile = matchMedia('(max-width: 720px)');
  const closeMenu = (restoreFocus = false) => {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', 'false');
    nav.classList.remove('is-open');
    if (restoreFocus) toggle.focus();
  };
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      if (open) nav.querySelector('a')?.focus();
    });
    nav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') closeMenu(true);
    });
    document.addEventListener('click', event => {
      if (!event.target.closest('.site-header')) closeMenu();
    });
    mobile.addEventListener('change', () => closeMenu());
  }

  const filters = document.querySelector('[data-filters]');
  if (filters) {
    const buttons = [...filters.querySelectorAll('[data-filter]')];
    const cards = [...document.querySelectorAll('[data-project-grid] [data-project-link]')];
    const status = document.querySelector('[data-filter-status]');
    const allowed = new Set(buttons.map(button => button.dataset.filter));
    function filterFromUrl() {
      const url = new URL(location.href);
      let category = url.searchParams.get('category') || 'all';
      if (!allowed.has(category)) {
        category = 'all';
        url.searchParams.delete('category');
        history.replaceState(null, '', url);
      }
      for (const card of cards) card.hidden = category !== 'all' && card.dataset.category !== category;
      for (const button of buttons) {
        const active = button.dataset.filter === category;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle('is-active', active);
      }
      const visibleCount = cards.filter(card => !card.hidden).length;
      status.textContent = `${visibleCount} ${visibleCount === 1 ? status.dataset.countOne : status.dataset.countLabel}`;
      syncLanguages();
    }
    filters.addEventListener('click', event => {
      const button = event.target.closest('[data-filter]');
      if (!button || !filters.contains(button)) return;
      const url = new URL(location.href);
      if (button.dataset.filter === 'all') url.searchParams.delete('category');
      else url.searchParams.set('category', button.dataset.filter);
      if (url.href !== location.href) history.pushState(null, '', url);
      filterFromUrl();
    });
    addEventListener('popstate', filterFromUrl);
    filterFromUrl();
  }

  const tablist = document.querySelector('[data-section-tabs]');
  if (tablist) {
    const tabs = [...tablist.querySelectorAll('[data-section-tab]')];
    const panels = [...document.querySelectorAll('[data-section-panel]')];
    tablist.setAttribute('role', 'tablist');
    tabs.forEach(tab => {
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', tab.dataset.sectionTab);
    });
    panels.forEach(panel => {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `tab-${panel.dataset.sectionPanel}`);
    });
    function activate(tab, updateUrl = true) {
      tabs.forEach(item => {
        const active = item === tab;
        item.setAttribute('aria-selected', String(active));
        item.tabIndex = active ? 0 : -1;
        item.classList.toggle('is-active', active);
      });
      panels.forEach(panel => { panel.hidden = panel.id !== tab.dataset.sectionTab; });
      if (updateUrl) {
        const url = new URL(location.href);
        url.hash = tab.dataset.sectionTab;
        history.replaceState(null, '', url);
      }
      syncLanguages();
    }
    function restoreTab() {
      const selected = tabs.find(tab => `#${tab.dataset.sectionTab}` === location.hash) || tabs[0];
      activate(selected, false);
    }
    tablist.addEventListener('click', event => {
      const tab = event.target.closest('[data-section-tab]');
      if (!tab) return;
      event.preventDefault();
      activate(tab);
    });
    tablist.addEventListener('keydown', event => {
      const index = tabs.indexOf(document.activeElement);
      if (index < 0) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        activate(tabs[index]);
        return;
      }
      const positions = { ArrowRight:(index + 1) % tabs.length, ArrowLeft:(index + tabs.length - 1) % tabs.length, Home:0, End:tabs.length - 1 };
      if (!(event.key in positions)) return;
      event.preventDefault();
      const next = positions[event.key];
      tabs.forEach((tab, i) => { tab.tabIndex = i === next ? 0 : -1; });
      tabs[next].focus();
    });
    addEventListener('hashchange', restoreTab);
    restoreTab();
  }

  const rows = [...document.querySelectorAll('.gallery__row[role="group"]')];
  function updateScrollableRows() {
    for (const row of rows) {
      if (row.scrollWidth > row.clientWidth + 1) row.tabIndex = 0;
      else row.removeAttribute('tabindex');
    }
  }
  updateScrollableRows();
  addEventListener('resize', updateScrollableRows);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(updateScrollableRows);
    rows.forEach(row => observer.observe(row));
  }
  if (tablist) tablist.addEventListener('click', updateScrollableRows);

  const viewer = document.querySelector('[data-image-viewer]');
  if (viewer && typeof viewer.showModal === 'function') {
    let images = [];
    let selected = 0;
    let trigger = null;
    const full = viewer.querySelector('[data-viewer-image]');
    const count = viewer.querySelector('[data-viewer-count]');
    const display = offset => {
      selected = (selected + offset + images.length) % images.length;
      const anchor = images[selected];
      full.src = anchor.href;
      full.alt = anchor.querySelector('img').alt;
      count.textContent = `${selected + 1} / ${images.length}`;
    };
    document.addEventListener('click', event => {
      const anchor = event.target.closest('[data-gallery-image]');
      if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      images = [...document.querySelectorAll('[data-gallery-image]')].filter(item => !item.closest('[hidden]'));
      selected = images.indexOf(anchor);
      trigger = anchor;
      display(0);
      viewer.showModal();
      document.body.classList.add('viewer-open');
    });
    viewer.querySelector('[data-viewer-close]').addEventListener('click', () => viewer.close());
    viewer.querySelector('[data-viewer-previous]').addEventListener('click', () => display(-1));
    viewer.querySelector('[data-viewer-next]').addEventListener('click', () => display(1));
    viewer.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        display(event.key === 'ArrowRight' ? 1 : -1);
      }
    });
    viewer.addEventListener('close', () => {
      document.body.classList.remove('viewer-open');
      full.removeAttribute('src');
      trigger?.focus();
    });
  }

  if (document.body.dataset.page === 'legacy') {
    const slug = new URL(location.href).searchParams.get('slug');
    if (slug) {
      const target = [...document.querySelectorAll('[data-project-link]')].find(link => link.dataset.projectLink === slug);
      if (target) {
        const destination = new URL(target.href);
        destination.hash = location.hash;
        location.replace(destination.href);
      } else {
        for (const el of document.querySelectorAll('[data-not-found]')) el.textContent = el.dataset.notFound;
        document.title = document.querySelector('h1').textContent + ' — Idoia Baztarrika';
      }
    }
  }
})();
