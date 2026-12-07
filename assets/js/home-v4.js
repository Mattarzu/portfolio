(() => {
  const root = document.documentElement;
  root.classList.add("design-v4");

  const setText = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.textContent = value;
  };

  const setHTML = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.innerHTML = value;
  };

  // The hero copy lives in the static HTML (the same text home-v6.js settles on).
  // Rewriting it here used to change the headline after first paint.

  // First portfolio section: frame projects as selected systems.
  const recentHeading = document.querySelector("#ingenieria-reciente .section-heading");
  if (recentHeading) {
    setHTML(
      "#ingenieria-reciente .overline",
      "01 / <span data-lang='es'>Sistemas seleccionados</span><span data-lang='en'>Selected systems</span>",
    );
    setHTML(
      "#ingenieria-reciente .section-heading h2 [data-lang='es']",
      "Productos reales.<br>Ingeniería visible.",
    );
    setHTML(
      "#ingenieria-reciente .section-heading h2 [data-lang='en']",
      "Real products.<br>Visible engineering.",
    );
    setText(
      "#ingenieria-reciente .section-intro [data-lang='es']",
      "Una selección de sistemas construidos para uso real. Producto, IA, modelado técnico e infraestructura en una misma disciplina.",
    );
    setText(
      "#ingenieria-reciente .section-intro [data-lang='en']",
      "A selection of systems built for real use. Product, AI, technical modelling and infrastructure as one discipline.",
    );
  }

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
