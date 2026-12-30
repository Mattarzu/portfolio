(() => {
  const english = () => document.documentElement.lang === "en-GB";
  const copy = (es, en) => english() ? en : es;

  function statusLabel(status) {
    if (status === "ok") return "OK";
    if (status === "attention") return copy("Atención", "Attention");
    if (status === "completed") return copy("Completado", "Completed");
    return status || copy("Sin datos", "No data");
  }

  function setText(root, selector, value) {
    const node = root.querySelector(selector);
    if (node) node.textContent = value;
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(document.documentElement.lang, {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  async function loadData(root) {
    const source = root.dataset.redwatchSource || "./assets/data/redwatch-public.json";
    const response = await fetch(source, { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo cargar redwatch-public.json");
    return response.json();
  }

  function render(root, data) {
    if (!data) {
      root.dataset.redwatchStatus = "error";
      setText(root, "[data-rw-status]", copy("Error al cargar Redwatch", "Could not load Redwatch"));
      setText(root, "[data-rw-last]", copy("Datos no disponibles.", "Data unavailable."));
      return;
    }
    const fmt = new Intl.NumberFormat(document.documentElement.lang);
    const summary = data.summary || {};
    const scans = Array.isArray(data.recent_scans) ? data.recent_scans : [];
    const last = scans[0];
    const privacy = data.privacy || {};

    root.dataset.redwatchStatus = data.status || "unknown";

    setText(root, "[data-rw-status]", `${statusLabel(data.status)} · ${data.os || "Linux"} · ${data.engine || "ClamAV"}`);
    setText(root, "[data-rw-files]", fmt.format(summary.total_files_scanned || 0));
    setText(root, "[data-rw-infected]", fmt.format(summary.total_infected_count || 0));
    setText(root, "[data-rw-quarantined]", fmt.format(summary.total_quarantined_count || 0));
    setText(root, "[data-rw-scans]", fmt.format(summary.total_scans_exported || 0));

    let scan = copy("Todavía no hay escaneos exportados.", "No scans have been exported yet.");
    if (last) {
      const status = statusLabel(last.status);
      const files = fmt.format(last.files_scanned || 0);
      const infected = fmt.format(last.infected_count || 0);
      const start = formatDate(last.started_at);
      scan = copy(
        `${status} · perfil ${last.profile} · ${files} archivos · ${infected} detecciones · iniciado ${start}.`,
        `${status} · ${last.profile} profile · ${files} files · ${infected} detections · started ${start}.`,
      );
    }
    setText(root, "[data-rw-last]", scan);

    const fields = [
      [copy("Rutas sanitizadas", "Paths sanitised"), privacy.paths_sanitized],
      [copy("Hashes incluidos", "Hashes included"), privacy.hashes_included],
      [copy("Nombres originales incluidos", "Original names included"), privacy.original_file_names_included],
      [copy("Rutas de cuarentena incluidas", "Quarantine paths included"), privacy.quarantine_paths_included],
    ];
    const flags = fields.map(([key, value]) => `${key}: ${value ? copy("sí", "yes") : "no"}`);
    setText(root, "[data-rw-privacy]", flags.join(" · "));
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-redwatch-panel]").forEach(async (root) => {
      const data = await loadData(root).catch(() => null);
      const update = () => render(root, data);
      document.addEventListener("allfiction:language", update);
      update();
    });
  });
})();
