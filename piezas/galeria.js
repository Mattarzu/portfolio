const { proyectos, formatos, descripciones, svg } = piezas;
const elemento = id => document.getElementById(id);
const selector = elemento("proyecto");
const pausa = elemento("pausa");
const reel = elemento("reel");
const reducir = matchMedia("(prefers-reduced-motion: reduce)");
const duracion = 2500;
const total = proyectos.length * duracion;
let tiempo = 0;
let inicio = 0;
let animacion = null;
let ultimo = -Infinity;
let proyectoVisible = -1;

function mostrar() {
  const indice = Math.floor(tiempo / duracion);
  if (indice !== proyectoVisible) {
    proyectoVisible = indice;
    const [nombre, area, a, b, stack] = proyectos[indice];
    reel.setAttribute("aria-label", descripciones[indice]);
    elemento("nombre").textContent = nombre;
    elemento("area").textContent = area;
    elemento("descripcion").textContent = a + " " + b;
    elemento("tecnologias").textContent = stack;
  }
  reel.innerHTML = svg("reel", indice, (tiempo % duracion) / duracion);
}

function avanzar(ahora) {
  if (ahora - ultimo >= 1000 / 24) {
    tiempo = Math.max(0, ahora - inicio) % total;
    mostrar();
    ultimo = ahora;
  }
  animacion = requestAnimationFrame(avanzar);
}

function reproducir(activo) {
  cancelAnimationFrame(animacion);
  if (activo) elemento("aviso").textContent = "";
  inicio = performance.now() - tiempo;
  animacion = activo ? requestAnimationFrame(avanzar) : null;
  pausa.textContent = activo ? "Pausar" : "Reproducir";
}

function saltar(paso) {
  reproducir(false);
  tiempo = (tiempo - tiempo % duracion + paso * duracion + total) % total;
  mostrar();
  elemento("aviso").textContent = descripciones[proyectoVisible];
}

pausa.onclick = () => reproducir(animacion === null);
elemento("previo").onclick = () => saltar(-1);
elemento("proximo").onclick = () => saltar(1);
reducir.addEventListener("change", () => reproducir(false));
mostrar();
reproducir(!reducir.matches);

function plantillas() {
  const i = selector.selectedIndex;
  elemento("estado").textContent = "";
  for (const marco of document.querySelectorAll(".marco")) {
    const img = new Image(...formatos[marco.id]);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg(marco.id, i));
    img.alt = descripciones[i];
    marco.replaceChildren(img);
  }
}

async function descargar(formato) {
  const img = elemento(formato).firstElementChild;
  const nombre = selector.value;
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = formatos[formato];
  try {
    await img.decode();
    if (!img.isConnected) return;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    const enlace = document.createElement("a");
    enlace.download = nombre.replaceAll(" ", "-") + "-" + formato + ".png";
    enlace.href = URL.createObjectURL(blob);
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
    // Cada selección reemplaza las imágenes, incluso si vuelve al mismo proyecto.
    if (img.isConnected) elemento("estado").textContent = "PNG generado · " + enlace.download;
  } catch {
    if (img.isConnected) elemento("estado").textContent = "No se pudo generar el PNG. Volvé a intentar.";
  }
}

for (const [nombre] of proyectos) selector.add(new Option(nombre, nombre));
selector.onchange = plantillas;
for (const boton of document.querySelectorAll("[data-png]")) {
  boton.onclick = () => descargar(boton.dataset.png);
}
plantillas();
