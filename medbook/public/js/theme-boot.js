// Đặt theme trước khi vẽ để không bị chớp màu. Tách file để CSP không cần 'unsafe-inline' cho script.
(function () {
  var saved = localStorage.getItem("medbookTheme");
  if (saved === "light" || saved === "dark") document.documentElement.setAttribute("data-theme", saved);
})();
