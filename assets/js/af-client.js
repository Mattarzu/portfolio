// Shared by AF Intelligence, the agent and the intent router.
(() => {
  // These are URL strings for DOM properties, never HTML fragments.
  function safeHref(value, { allowMail = false } = {}) {
    const href = typeof value === "string" ? value.trim() : "";
    if (!href || href.startsWith("//") || /[\\\s\p{Cc}\p{Cf}]/u.test(href)) return null;
    if (/^(?:#|\.{0,2}\/|projects\/)/.test(href)) return href;

    const mail = allowMail && /^mailto:[^@/?#]+@[^@/?#]+$/i.test(href);
    if (!mail && !/^https:\/\/[^/]/i.test(href)) return null;
    try {
      const url = new URL(href);
      if (url.username || url.password) return null;
      return url.protocol === (mail ? "mailto:" : "https:") ? url.href : null;
    } catch {
      return null;
    }
  }

  const sessions = new Map();
  function sessionId(key) {
    if (sessions.has(key)) return sessions.get(key);
    let value;
    try {
      value = sessionStorage.getItem(key);
    } catch {
      // Storage access may be disabled for this page.
    }
    if (!value) {
      value = globalThis.crypto?.randomUUID?.() || `af-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      try {
        sessionStorage.setItem(key, value);
      } catch {
        // The in-memory id still groups requests for the lifetime of this page.
      }
    }
    sessions.set(key, value);
    return value;
  }

  window.ALLFICTION_CLIENT = Object.freeze({ safeHref, sessionId });
})();
