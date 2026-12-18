// Runs at the end of <body> on checkout pages: vitrína header, text fixes. __SITE_URL__ is set by scripts/checkout-branding.py.
(function () {
  if (!document.documentElement.classList.contains("vt-co")) return;
  var SITE = "__SITE_URL__";
  // English or EUR checkout (the EN showroom hands over a EUR cart): back links go to /en/kosik/.
  function isEuro() {
    try {
      var info = window.shoptet && window.shoptet.config && window.shoptet.config.currencyInfo;
      if (info && info.code) return info.code === "EUR";
    } catch {
      // no shoptet config on this page
    }
    var sel = document.getElementById("payment-currency");
    if (sel && sel.value) return /EUR/i.test(sel.value) || /€/.test(sel.options[sel.selectedIndex].text);
    return /\/en\/kosik\//.test(document.referrer || "");
  }
  // The bridge always lands on the Czech /objednavka/krok-N/; a EUR cart continues on /en/order/step-N/ (same session).
  if (/^\/en\//.test(location.pathname)) {
    try {
      sessionStorage.removeItem("vtCoEn");
    } catch {
      // ignore
    }
  }
  var cz =/^\/objednavka\/krok-(\d)\/?$/.exec(location.pathname);
  if (cz && isEuro()) {
    try {
      if (!sessionStorage.getItem("vtCoEn")) {
        sessionStorage.setItem("vtCoEn", "1");
        location.replace("/en/order/step-" + cz[1] + "/" + location.search);
        return;
      }
    } catch {
      // storage blocked: stay on the Czech page rather than risk a loop
    }
  }
  var en = /^\/(en\/)?order(\/|$)/.test(location.pathname) ||document.documentElement.lang === "en";
  var t = en
    ? { home: "vitrína – back to the shop", secure: "Secure checkout", back: "Back to cart", cart: "/en/kosik/" }
    : { home: "vitrína – zpět do obchodu", secure: "Zabezpečená pokladna", back: "Zpět do košíku", cart: "/kosik/" };
  if (isEuro()) t.cart = "/en/kosik/";
  var hu = t.cart === "/kosik/" ? "/" : "/en/";

  var bar = document.createElement("div");
  bar.className = "vt-co-bar";
  bar.innerHTML =
    '<div class="vt-co-bar__in">' +
    '<a class="vt-co-logo" href="' + SITE + hu + '" aria-label="' + t.home + '"><i aria-hidden="true"></i>vitrína</a>' +
    '<span class="vt-co-secure"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>' + t.secure + "</span></span>" +
    '<a class="vt-co-back" href="' + SITE + t.cart + '">' + t.back + "</a>" +
    "</div>";
  document.body.insertBefore(bar, document.body.firstChild);

  // Text fixes: third-party plugin strings and lead-time wording unified with the showroom.
  var fixes = [
    [/Odaberite mjesto preuzimanja/g, "Vyberte výdejní box"],
    [/Zvolte odběrné místo/g, "Vyberte výdejní box"],
    // Demo contact (same as the showroom footer and /kontakty/), not the agency's real one.
  ];
  // Every link to Shoptet's own cart (step nav "1 Nákupní košík", bottom "Zpět") goes to the vitrína cart instead.
  var CART_RE = /^\/(en\/)?(kosik|cart)\/?$/;
  function fixCartLinks() {
    document.querySelectorAll("a[href]").forEach(function (a) {
      if (a.host === location.host && CART_RE.test(a.pathname)) a.href = SITE + t.cart;
    });
  }
  function fixLinks() {
    fixCartLinks();
    // The demo phone and e-mail are not answered: the help box links to the FAQ instead (CSS hides the contacts).
    var cb = document.querySelector(".contact-box");
    if (cb && !cb.querySelector(".vt-co-help")) {
      var h = document.createElement("a");
      h.className = "vt-co-help";
      h.href = SITE + (en ? "/en/faq/" : "/caste-dotazy/");
      h.textContent = en ? "Shipping and payment answers" : "Odpovědi k dopravě a platbě";
      cb.appendChild(h);
    }
  }
  fixLinks();
  // Mobile sticky bar shows the order total, copied from the recap (CSS shows it only on mobile).
  function fixTotal() {
    var s = document.querySelector("[data-testid=recapFullPrice]"), n = document.querySelector(".next-step");
    if (!s || !n) return;
    var o = n.querySelector(".vt-co-total");
    if (!o) {
      o = document.createElement("span");
      o.className = "vt-co-total";
      o.innerHTML = "<small>" + (en ? "Total" : "Celkem") + "</small><b></b>";
      n.insertBefore(o, n.querySelector(".next-step-forward"));
    }
    var v = s.textContent.trim();
    if (o.lastChild.textContent !== v) o.lastChild.textContent = v;
  }
  fixTotal();
  function fixText(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (var n = w.nextNode(); n; n = w.nextNode()) {
      var v = n.nodeValue;
      for (var i = 0; i < fixes.length; i++) v = v.replace(fixes[i][0], fixes[i][1]);
      if (v !== n.nodeValue) n.nodeValue = v;
    }
  }
  fixText(document.body);
  // Plugins re-render the shipping list after AJAX; re-apply fixes on changes (cheap: text nodes only).
  var pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      fixText(document.getElementById("content") || document.body);
      fixLinks();
      fixTotal();
    });
  }).observe(document.body, { childList: true, subtree: true });
  document.title = document.title.replace(/Webotvůrci PREMIUM/g, "vitrína");
})();
