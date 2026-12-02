(function () {
  try {
    var saved = localStorage.getItem('gate_insta_theme_v1');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch (e) {}
})();
