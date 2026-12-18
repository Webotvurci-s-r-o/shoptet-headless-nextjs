// Runs in <head>: marks checkout pages before first paint so checkout.css never flashes the Shoptet chrome.
(function () {
  if (!/^\/(en\/)?(objednavka|order)(\/|$)/.test(location.pathname)) return;
  document.documentElement.classList.add("vt-co");
  var l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,700&family=Onest:wght@400;500;600&display=swap";
  document.head.appendChild(l);
})();
