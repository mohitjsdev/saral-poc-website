/* Sets the theme before the first paint. A separate file, because the CSP allows no inline scripts. */
(function () {
  var root = document.documentElement;
  var media = window.matchMedia('(prefers-color-scheme: light)');
  var KEY = 'saral-theme';
  var choices = ['system', 'light', 'dark'];
  var choice = 'dark';
  try {
    var saved = localStorage.getItem(KEY);
    if (choices.indexOf(saved) > -1) choice = saved;
  } catch (e) {
    /* storage blocked: keep the default */
  }

  function apply() {
    var theme = choice === 'system' ? (media.matches ? 'light' : 'dark') : choice;
    var changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    root.dataset.themeChoice = choice;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f3f9f6' : '#030806');
    if (changed) window.dispatchEvent(new Event('saral:theme'));
  }

  root.classList.add('js');
  apply();
  media.addEventListener('change', apply);
  window.saralTheme = {
    set: function (next) {
      if (choices.indexOf(next) < 0) return;
      choice = next;
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* the choice then lasts for this visit only */
      }
      apply();
    },
  };
})();
