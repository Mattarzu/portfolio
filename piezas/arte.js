// El mismo dibujo vectorial se usa para previsualizar, exportar e inspeccionar en Node.
const piezas = (() => {
  const proyectos = [
    ["AgentScan", "Seguridad de agentes", "Auditoría local de agentes de IA,", "servidores MCP y skills.", "Python   /   CLI   /   SARIF", "#5cffe2"],
    ["Agent Ledger", "Flujos multiagente", "Registra cada traspaso entre agentes", "y el consumo por tarea aceptada.", "Handoffs   /   Memoria", "#80caff"],
    ["Redwatch", "Seguridad en Linux", "Monitorea amenazas en Linux", "con reglas y heurística local.", "ClamAV   /   YARA   /   systemd", "#b5a4ff"],
    ["VerifAudit Core", "Evidencia de pruebas", "Contrasta pruebas reportadas por IA", "con código y evidencia guardada.", "Python   /   CLI   /   Offline", "#6ce9ff"],
    ["Economy", "Finanzas personales", "Registra movimientos en ARS y USD", "y proyecta el flujo de caja.", "FastAPI   /   Next.js   /   PostgreSQL", "#8affc9"]
  ];
  const formatos = { reel: [1200, 630], og: [1200, 630], cuadrado: [1080, 1080], vertical: [1080, 1920] };
  const iconos = [
    '<circle cx="-14" cy="-14" r="53"/><path d="M24 24L78 78M-36 -14H8M-14 -36V8"/>',
    '<path d="M-64 -64V30Q-64 60 -34 60H47M64 40V-26Q64 -60 34 -60H-42M-8 24L19 -3L-8 -30M-64 -3H14"/><circle cx="-64" cy="-64" r="13"/><circle cx="64" cy="60" r="13"/>',
    '<path d="M0 -86L70 -58V0Q70 48 0 86Q-70 48 -70 0V-58ZM-40 0H-19L-4 -27L15 22L28 0H43"/>',
    '<path d="M-59 -78H17L59 -36V78H-59ZM17 -78V-36H59M-31 10L-9 32L33 -10"/>',
    '<path d="M-74 -70V68H79M-47 22L-12 -15L17 6L72 -55M30 -55H72V-13"/>'
  ];
  const serie = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join("");
  const descripciones = proyectos.map(([nombre, area, a, b, stack], i) =>
    `${nombre}. ${area}. ${a} ${b} ${stack.replace(/\s+/g, " ")}. Matías Mercado · ${i + 1} de ${proyectos.length}.`
  );

  function dibujo(i, color, fase) {
    const placa = "M0 -94L178 0L0 94L-178 0Z";
    const giro = 72 * i + fase * 72;
    return `<g fill="none" stroke="#497597">
      <circle r="223" stroke-dasharray="2 9" stroke-width="5"/>
      <circle r="205" opacity=".55"/>
      <path d="M-255 0H255M0 -250V250M-212 -112L212 112M-212 112L212 -112" stroke-dasharray="4 7"/>
      <g transform="rotate(${giro})" stroke="${color}">
        <path d="M0 -223A223 223 0 0 1 112 -193M0 223A223 223 0 0 1 -112 193" stroke-width="5"/>
        <circle cy="-223" r="6" fill="${color}"/>
      </g>
      ${serie(3,j => `<g transform="translate(0 ${(1-j)*(62+8*Math.sin(2*Math.PI*fase))})">
        <path d="M-178 0V14L0 108L178 14V0" fill="#102b50" stroke="${color}"/>
        <path d="M0 94V108L178 14V0" fill="#071630"/>
        <path d="${placa}" fill="url(#chip)" stroke="${color}" stroke-width="2"/>
        <path d="${placa}" transform="scale(.88)" stroke="${color}" opacity=".54"/>
        ${serie(7,k=>`<path d="M${-146+k*9} ${24+k*4.75}v6" stroke="${color}" stroke-width="4"/>`)}
        <path d="M28 87l42 -22" stroke="${color}" stroke-width="4"/>
      </g>`)}
      <g transform="matrix(.85 .45 -.85 .45 0 ${-62-8*Math.sin(2*Math.PI*fase)})" stroke="${color}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">${iconos[i]}</g>
      ${serie(4,k=>`<path transform="rotate(${k*90})" d="M-198 -175v-23h23" stroke="${color}" stroke-width="2"/>`)}
    </g>`;
  }

  function svg(formato, i, fase = 0) {
    const [w,h] = formatos[formato];
    const [nombre,area,a,b,stack,c] = proyectos[i];
    const horizontal = w > h, alto = h > w;
    const x = horizontal ? 66 : 80;
    const y = horizontal ? 302 : alto ? 1270 : 794;
    const cx = horizontal ? 907 : 540, cy = horizontal ? 315 : alto ? 652 : 386;
    const escala = horizontal ? 1 : alto ? 1.8 : 1.05;
    const base = alto ? 1720 : h-53;
    const titulo = horizontal ? (i === 3 ? 62 : 74) : (i === 3 ? 98 : 113);
    const texto = (px,py,size,str,fill="#f0f7ff",tipo="mono") =>
      `<text x="${px}" y="${py}" font-size="${size}" fill="${fill}" ${tipo==="mono" ? 'font-family="DejaVu Sans Mono, monospace" letter-spacing="2"' : tipo==="bold" ? 'font-weight="bold" letter-spacing="-3"' : ""}>${str}</text>`;
    const cabecera = alto ? 195 : 78;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="DejaVu Sans, sans-serif">
      <title>${descripciones[i]}</title>
      <defs>
        <radialGradient id="fondo"><stop stop-color="#163d68"/><stop offset="1" stop-color="#060f1e"/></radialGradient>
        <linearGradient id="chip" x2=".8" y2="1"><stop stop-color="#225892"/><stop offset="1" stop-color="#0a1e3c"/></linearGradient>
        <pattern id="grid" patternUnits="userSpaceOnUse" width="36" height="36"><path d="M36 0H0V36" stroke="#7ab5ed" opacity=".15" fill="none"/></pattern>
      </defs>
      <rect width="${w}" height="${h}" fill="#060f1e"/>
      <circle cx="${cx}" cy="${cy}" r="${400*escala}" fill="url(#fondo)"/>
      <rect width="${w}" height="${h}" fill="url(#grid)"/>
      <g transform="translate(${cx} ${cy}) scale(${escala})">${dibujo(i,c,fase)}</g>
      <path transform="translate(${x} ${cabecera-23})" d="M0 24L12 0L24 24L36 0L48 24" stroke="${c}" stroke-width="6" fill="none"/>
      ${texto(x+70,cabecera,23,"MATÍAS MERCADO")}
      ${texto(w-x-115,cabecera,19,`0${i+1} / 05`,c)}
      ${texto(x,y-(horizontal?96:130),horizontal?19:26,area.toUpperCase(),c)}
      ${texto(x-4,y,titulo,nombre,"#f3f9ff","bold")}
      ${texto(x,y+(horizontal?66:78),horizontal?28:40,a,"#c9daed","normal")}
      ${texto(x,y+(horizontal?106:134),horizontal?28:40,b,"#c9daed","normal")}
      <path d="M${x} ${base-44}H${w-x}" stroke="#365578"/>
      ${texto(x,base,horizontal?17:22,stack,"#abc4e0")}
      ${serie(5,k=>`<rect x="${w-x-146+k*31}" y="${base-13}" width="22" height="10" fill="${k===i?c:"#365578"}"/>`)}
    </svg>`;
  }
  return { proyectos, formatos, descripciones, svg };
})();
if (typeof module !== "undefined") module.exports = piezas;
