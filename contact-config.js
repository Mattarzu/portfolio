// Public frontend config for the ALLFICTION Labs contact backend.
// No secrets here. Provider and Telegram credentials live only in the backend.
window.MMLAB_CONTACT_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/contact";
window.MMLAB_AI_CHAT_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/ai-chat";
window.MMLAB_AUTOMATION_ANALYZE_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/automation-analyze";
window.MMLAB_AUTOMATION_HEALTH_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/automation-health";
window.MMLAB_AGENT_RUN_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/agent-run";
window.MMLAB_AGENT_HEALTH_ENDPOINT = "https://mmlab-contact-api.mattm2.workers.dev/agent-health";
window.MMLAB_AI_ENABLED = true;
window.ALLFICTION_AI_ENDPOINT = window.MMLAB_AI_CHAT_ENDPOINT;
window.ALLFICTION_AUTOMATION_ENDPOINT = window.MMLAB_AUTOMATION_ANALYZE_ENDPOINT;
window.ALLFICTION_AUTOMATION_HEALTH_ENDPOINT = window.MMLAB_AUTOMATION_HEALTH_ENDPOINT;
window.ALLFICTION_AGENT_ENDPOINT = window.MMLAB_AGENT_RUN_ENDPOINT;
window.ALLFICTION_AGENT_HEALTH_ENDPOINT = window.MMLAB_AGENT_HEALTH_ENDPOINT;
window.ALLFICTION_AI_ENABLED = true;

// Visual layers are isolated from the production contact/AI/i18n behaviour.
// V4 establishes the editorial identity; V5 adds progressive enhancement;
// V6 owns the concrete copy; V7 adds contextual navigation and adaptive motion;
// V8 warm yellow; V9 Automation Lab; V10 AF Agent; V11 intent routing; V12 scoped tool policy + brief context; V13 conversion handoff; V14 conversion state sync. V15 reliability gate.
(() => {
  const v4Revision = "20261211-lab";
  const v5Revision = "20261215-bitacora";
  const v6Revision = "20261226-flagships";
  const v7Revision = "20261224-nav";
  const v8Revision = "20260813-v8";
  const v9Revision = "20260815-v15b4";
  const v10Revision = "20260813-v10";
  const v11Revision = "20261215-bitacora";
  const v13Revision = "20260813-v14";
  const v15Revision = "20260813-v15b1";

  const ensureStylesheet = (selector, href, datasetKey) => {
    if (document.querySelector(selector)) return;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = href;
    stylesheet.dataset[datasetKey] = "true";
    document.head.appendChild(stylesheet);
  };

  const ensureScript = (selector, src, datasetKey, onload) => {
    const existing = document.querySelector(selector);
    if (existing) {
      if (typeof onload === "function") onload();
      return existing;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.dataset[datasetKey] = "true";
    if (typeof onload === "function") script.addEventListener("load", onload, { once: true });
    document.head.appendChild(script);
    return script;
  };

  ensureStylesheet(
    "link[data-allfiction-v4]",
    `./assets/css/home-v4.css?v=${v4Revision}`,
    "allfictionV4",
  );

  const loadV15 = () => {
    ensureStylesheet(
      "link[data-allfiction-v15]",
      `./assets/css/home-v15.css?v=${v15Revision}`,
      "allfictionV15",
    );
    ensureScript(
      "script[data-allfiction-v15]",
      `./assets/js/home-v15.js?v=${v15Revision}`,
      "allfictionV15",
      () => document.documentElement.classList.add("design-v15"),
    );
  };

  const loadV13 = () => {
    ensureStylesheet(
      "link[data-allfiction-v13]",
      `./assets/css/home-v13.css?v=${v13Revision}`,
      "allfictionV13",
    );
    ensureScript(
      "script[data-allfiction-v13]",
      `./assets/js/home-v13.js?v=${v13Revision}`,
      "allfictionV13",
      () => {
        document.documentElement.classList.add("design-v13");
        loadV15();
      },
    );
  };

  const loadV11 = () => {
    ensureStylesheet(
      "link[data-allfiction-v11]",
      `./assets/css/home-v11.css?v=${v11Revision}`,
      "allfictionV11",
    );
    ensureScript(
      "script[data-allfiction-v11]",
      `./assets/js/home-v11.js?v=${v11Revision}`,
      "allfictionV11",
      () => {
        document.documentElement.classList.add("design-v11");
        loadV13();
      },
    );
  };

  const loadV10 = () => {
    ensureStylesheet(
      "link[data-allfiction-v10]",
      `./assets/css/home-v10.css?v=${v10Revision}`,
      "allfictionV10",
    );
    ensureScript(
      "script[data-allfiction-v10]",
      `./assets/js/home-v10.js?v=${v10Revision}`,
      "allfictionV10",
      loadV11,
    );
  };

  const loadV9 = () => {
    ensureStylesheet("link[data-allfiction-v9]", `./assets/css/home-v9.css?v=${v9Revision}`, "allfictionV9");
    ensureStylesheet("link[data-allfiction-v9-grid]", `./assets/css/af9.css?v=${v9Revision}`, "allfictionV9Grid");
    ensureStylesheet("link[data-allfiction-v9-core]", `./assets/css/af9-core.css?v=${v9Revision}`, "allfictionV9Core");
    ensureStylesheet("link[data-allfiction-v9-controls]", `./assets/css/af9-controls.css?v=${v9Revision}`, "allfictionV9Controls");
    ensureStylesheet("link[data-allfiction-v9-output]", `./assets/css/af9-output.css?v=${v9Revision}`, "allfictionV9Output");
    ensureScript(
      "script[data-allfiction-v9]",
      `./assets/js/home-v9.js?v=${v9Revision}`,
      "allfictionV9",
      loadV10,
    );
  };

  const loadV8 = () => {
    ensureStylesheet(
      "link[data-allfiction-v8]",
      `./assets/css/home-v8.css?v=${v8Revision}`,
      "allfictionV8",
    );
    loadV9();
  };

  const loadV7 = () => {
    ensureStylesheet(
      "link[data-allfiction-v7]",
      `./assets/css/home-v7.css?v=${v7Revision}`,
      "allfictionV7",
    );
    ensureScript(
      "script[data-allfiction-v7]",
      `./assets/js/home-v7.js?v=${v7Revision}`,
      "allfictionV7",
      loadV8,
    );
  };

  const loadV6 = () => {
    ensureScript(
      "script[data-allfiction-v6]",
      `./assets/js/home-v6.js?v=${v6Revision}`,
      "allfictionV6",
      loadV7,
    );
  };

  const loadV5 = () => {
    ensureStylesheet(
      "link[data-allfiction-v5]",
      `./assets/css/home-v5.css?v=${v5Revision}`,
      "allfictionV5",
    );
    ensureScript(
      "script[data-allfiction-v5]",
      `./assets/js/home-v5.js?v=${v5Revision}`,
      "allfictionV5",
      loadV6,
    );
  };

  ensureScript(
    "script[data-allfiction-v4]",
    `./assets/js/home-v4.js?v=${v4Revision}`,
    "allfictionV4",
    loadV5,
  );
})();
