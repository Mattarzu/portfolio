(() => {
  const routes = [...document.querySelectorAll(".route")];
  const navigation = document.querySelectorAll("nav a");
  const skip = document.querySelector(".skip");
  const languages = document.querySelector(".languages");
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

  function setLanguage(language) {
    document.documentElement.lang = language === "en" ? "en" : "es-AR";
    document.title = titles[language];
    for (const [element, spanish] of translations) {
      element.textContent = language === "en" ? element.dataset.en : spanish;
    }
    for (const button of languages.children) {
      button.setAttribute("aria-pressed", String(language === button.lang));
    }
    updateMotion();
  }

  showRoute();
  window.addEventListener("hashchange", showRoute);
  for (const button of languages.children) {
    button.addEventListener("click", () => setLanguage(button.lang));
  }
  languages.hidden = false;
})();
