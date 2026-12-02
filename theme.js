(function () {
  'use strict';

  var STORAGE_KEY = 'regalazo-theme-v1';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function preferredTheme() {
    try {
      var stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'dark' || stored === 'light') return stored;
    } catch (error) {
      // Private browsing can make localStorage unavailable; system preference still works.
    }
    return media && media.matches ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    var isDark = theme === 'dark';
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');

    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', isDark ? '#171311' : '#fff9f2');

    var toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.textContent = isDark ? '☀' : '☾';
      toggle.setAttribute('aria-pressed', String(isDark));
      toggle.setAttribute('aria-label', isDark ? 'Activar modo claro' : 'Activar modo oscuro');
      toggle.setAttribute('title', isDark ? 'Activar modo claro' : 'Activar modo oscuro');
    }

    if (persist) {
      try { window.localStorage.setItem(STORAGE_KEY, isDark ? 'dark' : 'light'); } catch (error) { /* no-op */ }
    }
  }

  function init() {
    applyTheme(root.getAttribute('data-theme') || preferredTheme(), false);

    var toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.addEventListener('click', function () {
        applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
      });
    }

    if (media) {
      var onSystemThemeChange = function (event) {
        try {
          if (window.localStorage.getItem(STORAGE_KEY)) return;
        } catch (error) { /* follow the system when storage is unavailable */ }
        applyTheme(event.matches ? 'dark' : 'light', false);
      };
      if (media.addEventListener) media.addEventListener('change', onSystemThemeChange);
      else if (media.addListener) media.addListener(onSystemThemeChange);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}());
