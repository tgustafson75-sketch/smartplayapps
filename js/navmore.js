// Company menu in the main nav: close it on outside click and on Escape.
document.querySelectorAll('details.navmore').forEach(function (d) {
  document.addEventListener('click', function (e) { if (d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && d.open) { d.open = false; d.querySelector('summary').focus(); } });
});
