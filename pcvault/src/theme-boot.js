// theme-boot.js — classic, synchronous pre-paint hydration for the theme,
// font override, window chrome and initial auth-screen state. Loaded right
// after <body> so the first painted frame already matches the saved choices
// (mono is the default when nothing is saved). CSP-safe: external script only.
(function () {
  'use strict';
  var mono = true;
  var dark = false;
  var font = 'default';
  var chrome = 'win';
  try {
    var theme = localStorage.getItem('pcvault.theme');
    mono = theme !== 'cream';
    dark = theme === 'dark';
    var savedFont = localStorage.getItem('pcvault.font');
    if (savedFont === 'cormorant' || savedFont === 'dm-serif' || savedFont === 'jetbrains') font = savedFont;
    if (localStorage.getItem('pcvault.chrome') === 'mac') chrome = 'mac';
  } catch (e) { /* storage unavailable: keep the defaults */ }
  if (document.documentElement) {
    document.documentElement.classList.toggle('theme-mono', mono);
    document.documentElement.classList.toggle('dark', dark);
  }
  if (document.body) {
    document.body.classList.toggle('theme-mono', mono);
    document.body.classList.add('font-' + font);
    document.body.classList.toggle('chrome-win', chrome === 'win');
    document.body.classList.add('auth-screen');
  }
})();
