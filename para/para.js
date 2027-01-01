(() => {
  const routes = [...document.querySelectorAll(".route")];
  const navigation = document.querySelectorAll("nav a");
  const skip = document.querySelector(".skip");
  const languages = document.querySelector(".languages");
  const languageKeys = ["allfiction_language", "mmlab_language"];
  const pageLinks = document.querySelectorAll('a[href^="../"]');
  const translations = new Map([...document.querySelectorAll("[data-en]")]
    .map(element => [element, element.textContent]));
  const titles = { es: document.title, en: "Matías Mercado · Clients, recruiters and builders" };
  let current;
  let paused = false;
  const toggle = document.createElement("button");
  toggle.className = "pause";

  function updateMotion() {
    const english = document.documentElement.lang === "en";
    toggle.setAttribute("aria-label", paused
      ? (english ? "Play animation" : "Reanudar animación")
      : (english ? "Pause animation" : "Pausar animación"));
    current.classList.toggle("paused", paused);
  }

  toggle.addEventListener("click", () => {
    paused = !paused;
    updateMotion();
  });

  function showRoute(event) {
    const target = document.getElementById(location.hash.slice(1));
    const next = target?.closest(".route") || (target ? current : null) || routes[0];
    if (next !== current) {
      current = next;
      for (const route of routes) route.hidden = route !== current;
      for (const link of navigation) {
        if (link.hash === "#" + current.id) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      renderBlueprint(current);
      current.querySelector("figcaption").before(toggle);
      updateMotion();
      const heading = current.querySelector("h1");
      heading.tabIndex = -1;
      skip.setAttribute("href", "#" + heading.id);
      // Los destinos ocultos no reciben el foco nativo al cambiar el hash.
      if (event && target === current) {
        heading.focus({ preventScroll: true });
      }
    }
    if (target === current || !target) window.scrollTo(0, 0);
    else if (target.closest(".route")) target.scrollIntoView();
  }

  function preferredLanguage() {
    const requested = new URLSearchParams(location.search).get("lang");
    if (requested) return requested;
    for (const key of languageKeys) {
      try {
        const saved = localStorage.getItem(key);
        if (saved) return saved;
      } catch { /* La otra preferencia puede seguir disponible. */ }
    }
    return navigator.language;
  }

  const normalizeLanguage = value => /^en/i.test(value) ? "en" : "es";

  function setLanguage(language, syncUrl = false) {
    document.documentElement.lang = language === "en" ? "en" : "es-AR";
    document.title = titles[language];
    for (const [element, spanish] of translations) {
      element.textContent = language === "en" ? element.dataset.en : spanish;
    }
    for (const button of languages.children) {
      button.setAttribute("aria-pressed", String(language === button.lang));
    }
    for (const key of languageKeys) {
      try {
        localStorage.setItem(key, language === "en" ? "en-GB" : "es-AR");
      } catch { /* Los enlaces también llevan el idioma sin almacenamiento. */ }
    }
    for (const link of pageLinks) {
      const url = new URL(link.href);
      url.searchParams.set("lang", language);
      link.href = url.href;
    }
    updateMotion();
    if (syncUrl) {
      const url = new URL(location.href);
      url.searchParams.set("lang", language);
      history.replaceState(history.state, "", url);
    }
  }

  showRoute();
  setLanguage(normalizeLanguage(preferredLanguage()));
  window.addEventListener("hashchange", showRoute);
  window.addEventListener("popstate", () => {
    const requested = new URLSearchParams(location.search).get("lang");
    if (requested && normalizeLanguage(requested) !== normalizeLanguage(document.documentElement.lang)) {
      setLanguage(normalizeLanguage(requested));
    }
  });
  for (const button of languages.children) {
    button.addEventListener("click", () => setLanguage(button.lang, true));
  }
  languages.hidden = false;
})();
