// Select the visible ES/EN text before first paint. The page scripts still own
// persistence, metadata, events and subsequent language changes.
(() => {
  function readStored(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  const language = new URLSearchParams(location.search).get("lang")
    || readStored("allfiction_language") || readStored("mmlab_language") || navigator.language;
  if (/^en/i.test(language)) document.documentElement.lang = "en-GB";
})();
