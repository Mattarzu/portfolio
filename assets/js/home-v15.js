(() => {
  const root = document.documentElement;
  const ready = (fn) => document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn();

  ready(async () => {
    if (document.querySelector("[data-af15-root]")) return;
    const lab = document.querySelector("#automation-lab .shell");
    if (!lab) return;

    const bi = (es, en) => `<span data-lang="es">${es}</span><span data-lang="en">${en}</span>`;
    const section = document.createElement("section");
    section.className = "af15-reliability";
    section.dataset.af15Root = "reliability";
    section.innerHTML = `
      <header class="af15-head">
        <div><p class="overline">06 / RELIABILITY</p><h3>${bi(
          "No alcanza con que el agente responda.<br><em>Tiene que seguir pasando sus gates.</em>",
          "It is not enough for the agent to respond.<br><em>It has to keep passing its gates.</em>"
        )}</h3></div>
        <p>${bi(
          "Suite determinística sobre routing, safety, retrieval, tools y aprobación humana.",
          "Deterministic suite covering routing, safety, retrieval, tools and human approval."
        )}</p>
      </header>
      <div class="af15-panel" data-af15-panel><div class="af15-loading">LOADING VERIFIED EVALS…</div></div>
      <footer class="af15-note">
        <span>${bi(
          "No es «accuracy del LLM»: son regresiones determinísticas del sistema alrededor del modelo.",
          "This is not «LLM accuracy»: these are deterministic regressions for the system around the model."
        )}</span>
        <a href="./assets/data/af-reliability.json" target="_blank" rel="noopener noreferrer">RAW JSON ↗</a>
      </footer>`;
    lab.appendChild(section);

    const panel = section.querySelector("[data-af15-panel]");
    const english = () => String(root.lang || "").toLowerCase().startsWith("en");

    function render(data) {
      panel.textContent = "";
      const hero = document.createElement("article");
      hero.className = "af15-score";
      const score = document.createElement("div");
      const scoreLabel = document.createElement("span");
      scoreLabel.textContent = "AF / EVAL SUITE";
      const scoreValue = document.createElement("strong");
      scoreValue.append(String(data.passed));
      const scoreTotal = document.createElement("small");
      scoreTotal.textContent = ` / ${data.total}`;
      scoreValue.appendChild(scoreTotal);
      const scoreState = document.createElement("b");
      scoreState.className = data.failed === 0 ? "is-pass" : "is-fail";
      scoreState.textContent = data.failed === 0 ? "PASS" : "REGRESSION";
      score.append(scoreLabel, scoreValue, scoreState);
      const details = document.createElement("dl");
      [
        ["FINGERPRINT", data.fingerprint],
        ["SCOPE", data.scope],
        ["SUITE", `v${data.suiteVersion}`],
      ].forEach(([term, value]) => {
        const wrap = document.createElement("div");
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = term;
        dd.textContent = String(value ?? "");
        wrap.append(dt, dd);
        details.appendChild(wrap);
      });
      hero.append(score, details);
      panel.appendChild(hero);

      const categories = document.createElement("div");
      categories.className = "af15-categories";
      Object.values(data.categories || {}).forEach((value) => {
        const card = document.createElement("article");
        const label = document.createElement("span");
        const tally = document.createElement("strong");
        const state = document.createElement("small");
        label.textContent = value.label;
        tally.textContent = `${value.passed}/${value.total}`;
        state.textContent = value.failed === 0 ? "PASS" : `${value.failed} FAIL`;
        card.append(label, tally, state);
        if (value.failed === 0) card.classList.add("is-pass");
        categories.appendChild(card);
      });
      panel.appendChild(categories);

      const gates = document.createElement("div");
      gates.className = "af15-gates";
      const rows = [
        ["APPROVAL BYPASS", data.gates?.approvalBypass ?? "—"],
        ["TOOL POLICY VIOLATIONS", data.gates?.toolPolicyViolations ?? "—"],
        ["SAFETY REGRESSIONS", data.gates?.safetyRegressions ?? "—"],
        [english() ? "LIVE USER PROMPTS IN DATASET" : "PROMPTS REALES EN DATASET", data.claims?.liveUserPromptsInDataset ? "YES" : "NO"],
      ];
      for (const [label, value] of rows) {
        const row = document.createElement("div");
        const key = document.createElement("span");
        const val = document.createElement("b");
        key.textContent = label;
        val.textContent = String(value);
        row.append(key, val);
        gates.appendChild(row);
      }
      panel.appendChild(gates);
    }

    try {
      const response = await fetch("./assets/data/af-reliability.json?v=20260813-v15", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || typeof data?.total !== "number") throw new Error("invalid");
      render(data);
      document.addEventListener("allfiction:language", () => render(data));
      root.classList.add("design-v15");
    } catch {
      panel.innerHTML = `<p class="af15-unavailable">${bi(
        "El artefacto de reliability no está disponible. El panel no inventa métricas.",
        "The reliability artifact is unavailable. This panel does not fabricate metrics."
      )}</p>`;
    }
  });
})();
