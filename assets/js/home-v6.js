(() => {
  const root = document.documentElement;
  root.classList.add("copy-v6");

  const ready = (callback) => {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  };

  const setText = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.textContent = value;
  };

  const setHTML = (selector, value) => {
    const node = document.querySelector(selector);
    if (node) node.innerHTML = value;
  };

  const bilingual = (es, en) =>
    `<span data-lang="es">${es}</span><span data-lang="en">${en}</span>`;

  ready(() => {
    // Qivox cinematic scene.
    setHTML(
      ".v5-cinema-head .overline",
      `02.5 / ${bilingual("Qivox por dentro", "Inside Qivox")}`,
    );
    setHTML(
      ".v5-cinema-title-row h2",
      bilingual(
        "La pantalla también<br><em>forma parte del sistema.</em>",
        "The screen is also<br><em>part of the system.</em>",
      ),
    );
    setHTML(
      ".v5-cinema-title-row > p",
      bilingual(
        "Estas son capturas reales de Qivox. La web y el teléfono comparten datos y lógica, pero cada interfaz está pensada para el contexto en el que se usa.",
        "These are real Qivox screens. Web and phone share data and logic, but each interface is designed for the context in which it is used.",
      ),
    );
    setHTML(".v5-browser-bar b", bilingual("CAPTURA", "CAPTURE"));
    setHTML(
      ".v5-cinema-badge span",
      bilingual("WEB + MÓVIL / MISMO SISTEMA", "WEB + MOBILE / SAME SYSTEM"),
    );
    setHTML(
      ".v5-cinema-copy h3",
      bilingual("Web y móvil.<br>El mismo sistema.", "Web and mobile.<br>The same system."),
    );
    setHTML(
      ".v5-cinema-copy > p",
      bilingual(
        "Qivox maneja sedes, membresías, datos persistentes y operaciones en tiempo real sin separar la experiencia del sistema que la sostiene.",
        "Qivox handles sites, memberships, persistent data and real-time operations without separating the experience from the system behind it.",
      ),
    );
    const cinemaLink = document.querySelector(".v5-cinema-copy .text-link");
    if (cinemaLink) {
      cinemaLink.innerHTML = `${bilingual("Ver cómo está hecho", "See how it is built")} <span>↗</span>`;
    }

    // What we build: explain problem classes rather than sell capabilities.
    setHTML(
      ".v5-build-intro .overline",
      `03 / ${bilingual("Piezas del laboratorio", "Parts of the lab")}`,
    );
    setHTML(
      ".v5-build-intro h2",
      bilingual(
        "Herramientas que<br><em>estoy probando.</em>",
        "Tools I’m<br><em>trying out.</em>",
      ),
    );
    setHTML(
      ".v5-build-intro > p",
      bilingual(
        "Una API, OCR, una escena 3D o una cola de trabajos: cada prueba parte de algo concreto que quiero entender.",
        "An API, OCR, a 3D scene or a job queue: each test starts with something specific I want to understand.",
      ),
    );
    const buildIndex = document.querySelector(".v5-build-index small");
    if (buildIndex) buildIndex.innerHTML = bilingual("áreas de trabajo", "areas of work");

    const cards = document.querySelectorAll(".v5-build-card");
    const cardCopy = [
      {
        esTitle: "IA aplicada",
        enTitle: "Applied AI",
        esDetail: "Agentes · RAG · multimodal · routing",
        enDetail: "Agents · RAG · multimodal · routing",
        esProjects: "AgentScan · Agent Ledger · PolyLLM",
        enProjects: "AgentScan · Agent Ledger · PolyLLM",
      },
      {
        esTitle: "Aplicaciones completas",
        enTitle: "Full applications",
        esDetail: "Frontend · APIs · realtime · auth",
        enDetail: "Frontend · APIs · realtime · auth",
        esProjects: "Economy · Qivox",
        enProjects: "Economy · Qivox",
      },
      {
        esTitle: "Visión y extracción",
        enTitle: "Vision and extraction",
        esDetail: "OCR · imágenes · documentos",
        enDetail: "OCR · images · documents",
        esProjects: "Escaneo de recetas · flujos documentales",
        enProjects: "Recipe scanning · document workflows",
      },
      {
        esTitle: "Interfaces 3D",
        enTitle: "3D interfaces",
        esDetail: "Three.js · visualización técnica · guía",
        enDetail: "Three.js · technical visualization · guidance",
        esProjects: "MotorAtlas 3D",
        enProjects: "MotorAtlas 3D",
      },
      {
        esTitle: "Automatización",
        enTitle: "Automation",
        esDetail: "Agentes · workflows · colas · orquestación",
        enDetail: "Agents · workflows · queues · orchestration",
        esProjects: "Agent Ledger · Job Hunter",
        enProjects: "Agent Ledger · Job Hunter",
      },
      {
        esTitle: "Datos y estado",
        enTitle: "Data and state",
        esDetail: "PostgreSQL · Redis · modelos · auditoría",
        enDetail: "PostgreSQL · Redis · models · audit",
        esProjects: "Economy · Crypto Risk",
        enProjects: "Economy · Crypto Risk",
      },
      {
        esTitle: "Infraestructura",
        enTitle: "Infrastructure",
        esDetail: "Linux · contenedores · redes · CI/CD",
        enDetail: "Linux · containers · networks · CI/CD",
        esProjects: "Redwatch · Linux · observabilidad",
        enProjects: "Redwatch · Linux · observability",
      },
      {
        esTitle: "Mobile y PWA",
        enTitle: "Mobile and PWA",
        esDetail: "Touch · responsive · offline cuando hace falta",
        enDetail: "Touch · responsive · offline when needed",
        esProjects: "MollChef · Qivox",
        enProjects: "MollChef · Qivox",
      },
    ];
    cards.forEach((card, index) => {
      const copy = cardCopy[index];
      if (!copy) return;
      const title = card.querySelector("h3");
      const paragraph = card.querySelector("p");
      const small = card.querySelector("small");
      if (title) title.innerHTML = bilingual(copy.esTitle, copy.enTitle);
      if (paragraph) paragraph.innerHTML = bilingual(copy.esDetail, copy.enDetail);
      if (small) {
        small.innerHTML = copy.esProjects === copy.enProjects
          ? copy.esProjects
          : bilingual(copy.esProjects, copy.enProjects);
      }
    });

    // Principle: specific enough that it could only belong to this portfolio.
    setHTML(
      ".v5-statement .overline",
      bilingual("ALLFICTION LABS / BITÁCORA", "ALLFICTION LABS / NOTEBOOK"),
    );
    setHTML(
      ".v5-statement h2",
      bilingual(
        "La prueba cambia<br><em>con el problema.</em>",
        "The test changes<br><em>with the problem.</em>",
      ),
    );
    setHTML(
      ".v5-statement-inner > p:last-child",
      bilingual(
        "Un escáner de agentes, un ledger de handoff y un monitor de endpoint Linux no tienen por qué verse ni comportarse igual. Primero manda el problema.",
        "An agent scanner, a handoff ledger and a Linux endpoint monitor should not look or behave the same. The problem comes first.",
      ),
    );

    // Technical section and contact.
    setHTML(
      "#capacidades .section-heading h2 [data-lang='es']",
      "Qué estoy<br><em>probando.</em>",
    );
    setHTML(
      "#capacidades .section-heading h2 [data-lang='en']",
      "What I’m<br><em>testing.</em>",
    );

    setHTML(
      "#contacto h2 [data-lang='es']",
      "¿Probaste algo<br><em>del laboratorio?</em>",
    );
    setHTML(
      "#contacto h2 [data-lang='en']",
      "Tried something<br><em>from the lab?</em>",
    );
    setText(
      "#contacto .contact-side > p [data-lang='es']",
      "Contame qué probaste, qué no entendiste o qué se rompió. Si fue un bug, pasame la demo y dos pasos para repetirlo.",
    );
    setText(
      "#contacto .contact-side > p [data-lang='en']",
      "Tell me what you tried, what wasn’t clear or what broke. For a bug, send the demo name and two steps to reproduce it.",
    );
  });
})();
