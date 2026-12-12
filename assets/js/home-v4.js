(() => {
  const root = document.documentElement;
  root.classList.add("design-v4");

  function syncV4Accessibility() {
    const english = String(root.lang || "").toLowerCase().startsWith("en");
    const stage = document.querySelector(".hero-stage");
    if (stage) {
      stage.setAttribute(
        "aria-label",
        english ? "ALLFICTION visual system" : "Sistema visual de ALLFICTION",
      );
    }
  }

  syncV4Accessibility();
  document.addEventListener("allfiction:language", syncV4Accessibility);
})();
