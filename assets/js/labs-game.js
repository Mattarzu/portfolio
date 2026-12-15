(() => {
  const player = document.querySelector("[data-labs-player]");
  const host = document.querySelector("[data-labs-frame]");
  const full = document.querySelector("[data-labs-game-link]");
  if (!player || !host || !full) return;

  const title = () => document.documentElement.lang.startsWith("en")
    ? "¿Quién tocó prod? interactive game"
    : "Juego interactivo ¿Quién tocó prod?";
  let frame;
  player.addEventListener("toggle", () => {
    if (!player.open || frame) return;
    frame = document.createElement("iframe");
    frame.title = title();
    frame.setAttribute("sandbox", "allow-scripts");
    frame.referrerPolicy = "no-referrer";
    frame.src = full.href;
    host.appendChild(frame);
  });
  document.addEventListener("allfiction:language", () => {
    if (frame) frame.title = title();
  });
  player.hidden = false;
})();
