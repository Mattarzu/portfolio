// Ilustraciones esquemáticas. Las curvas son decorativas, sin datos de producción.
const renderBlueprint = (() => {
  const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");
  const line = (d, stroke = "#56cfff", width = 1, extra = "") =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
  const rect = (x, y, w, h, fill, stroke = "none", r = 2) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
  const dot = (x, y, r, fill = "#98f6ff") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const group = (transform, shapes) => `<g transform="${transform}">${shapes}</g>`;
  const bars = (levels, color, width = 6) =>
    levels.map((h,i) => rect(i * (width + 4), -h, width, h, color, "none", 1)).join("");

  // Plano isométrico de 266 × 206. Los tres pisos comparten la misma proyección.
  const plane = (height, content) => group(`matrix(.93 .43 -.93 .43 292 ${height})`, content);
  const defs = `<defs>
    <linearGradient id="glass" x2=".8" y2="1">
      <stop stop-color="#184481"/><stop offset=".5" stop-color="#0d345b"/><stop offset="1" stop-color="#0e5592"/>
    </linearGradient>
    <linearGradient id="edge"><stop stop-color="#10abf7"/><stop offset=".55" stop-color="#6efcff"/><stop offset="1" stop-color="#2296ff"/></linearGradient>
    <linearGradient id="metal"><stop stop-color="#0b3567"/><stop offset=".55" stop-color="#1264a9"/><stop offset=".57" stop-color="#071d45"/><stop offset="1" stop-color="#0c3e78"/></linearGradient>
    <linearGradient id="chart" x2="0" y2="1"><stop stop-color="#56f6ff"/><stop offset="1" stop-color="#1da8ff" stop-opacity=".06"/></linearGradient>
    <pattern id="mesh" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M16 0H0V16" fill="none" stroke="#3592d3" stroke-width=".7"/>
    </pattern>
    <filter id="halo" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="3"/>
    </filter>
  </defs>`;

  function slab(y, content, thickness = 14) {
    const face = rect(0, 0, 266, 206, "url(#glass)", "#8bf7ff", 9);
    return `
      ${plane(y, `<g filter="url(#halo)" opacity=".7">${rect(-2,-2,270,210,"none","#17dfff",10)}</g>`)}
      ${group(`translate(0 ${y})`, `
        <path d="M105 89v${thickness}l243 112 186-86v-${thickness}Z" stroke="#278adc" fill="url(#metal)"/>
        ${line(`M106 ${88+thickness}l242 112 185-85`, "url(#edge)", 1.4)}
        ${repeat(16, i => line(`M${128+i*4} ${104+i*1.85}v${thickness-5}`, "#031a37", 2))}
        ${repeat(3, i => dot(365+i*8, 196-i*3.7, 1.6))}
        ${line("M430 166l67-31", "#0e99f2", 3)}
        ${line("M430 166l67-31", "#a5fcff", 3, 'class="flow" stroke-dasharray="17 83"')}`)}
      ${plane(y, face + rect(5,5,256,196,"url(#mesh)","#49a7e1",6) + content)}
    `;
  }

  function dashboard() {
    return `
      ${rect(6,6,254,194,"#0a305a","#4ecbff",6)}
      ${repeat(3, i => dot(17 + i*8, 16, 2.3, ["#90fcff","#51d2ff","#417ac7"][i]))}
      ${rect(77,12,112,7,"#174f87")}
      ${line("M6 26H260M45 26V200","#4887c1")}
      ${rect(11,33,29,23,"#1a72b2","#55deff")}
      ${repeat(4,i => rect(20+(i%2)*7,39+Math.floor(i/2)*7,5,5,"#a2faff","none",0))}
      ${repeat(5,i => line(`M19 ${67+i*21}h14m-14 5h10`, "#448ac1", 2.6))}
      ${rect(56,36,108,72,"#0d4478","#218ecb",5)}
      ${dot(78,58,14,"#117fc3") + dot(78,54,5)}
      <path d="M69 66q9-15 18 0-9 8-18 0" fill="#9df7ff"/>
      ${rect(100,51,48,5,"#78eaff") + rect(100,61,30,3,"#459bce")}
      ${line("M66 81h85M66 91h61", "#4e9ecd", 3)}
      ${rect(175,36,74,72,"#0e3c6d","#2c97df",5)}
      <circle cx="212" cy="72" r="23" fill="none" stroke="#1868b5" stroke-width="9"/>
      <circle cx="212" cy="72" r="23" fill="none" stroke="#46e6ff" stroke-width="9" stroke-dasharray="100 60" transform="rotate(-90 212 72)"/>
      ${line("M201 71l8 8 15-16","#beffff",3)}
      ${rect(56,119,193,70,"#0f4072","#2382c7",5)}
      ${repeat(3,i => line(`M66 ${135+i*18}h172`, "#245988", 1))}
      ${group("translate(68 180)", bars([20,32,21,41,30,44,26,32,45,30,51,40,48,52,38,47],"url(#chart)",7))}
    `;
  }

  function circuit() {
    const traces = repeat(7, i => {
      const y = 69 + i * 11;
      const x = 14 + i%3 * 11;
      const d = `M${x} ${y+28}h30l28-28h32`;
      return dot(x,y+28,2.4) + line(d, "#39bcf9", 1.6)
        + line(d,"#b1ffff",2.3,`class="flow" stroke-dasharray="${5+i} ${95-i}"`);
    });
    return traces + group("rotate(180 133 103)", traces) +
      repeat(10,i => line(`M${88+i*10} 15v170`, "#287abd", 2)) +
      rect(100,82,94,96,"#072953","#5aeeff",6) + rect(110,92,74,76,"#105dab","#43bffa",6) +
      `<text x="147" y="148" text-anchor="middle" fill="#a2feff" font-family="monospace" font-size="30">API</text>`;
  }

  function storage() {
    return repeat(3,i => group(`translate(16 ${16+i*61})`,`
      ${rect(0,0,234,49,"#092950","#329ffc",4)}
      ${repeat(3,j => dot(15+j*9,24,2.5))}
      ${repeat(25,j => line(`M${52+j*6} 12v24`, "#1568b6", 3))}
      ${rect(211,12,11,24,"#2ad3ff")}`));
  }

  function graph() {
    const data = [32,56,28,61,74,45,66,50,99,81,112,76,101,122,97,46,128,104,138,143,115,147,158];
    const d = data.map((v,i) => `${i ? "L" : "M"}${23+i*10} ${181-v}`).join("");
    return rect(12,12,242,182,"#092b56","#3199ed",5) + rect(24,22,218,158,"url(#mesh)")
      + `<path d="${d}V181H23Z" fill="url(#chart)" opacity=".68"/>`
      + line(d,"#76f6ff",3) + line(d,"white",4,'class="flow" stroke-dasharray="12 88"')
      + group("translate(22 181)", bars(data.map(v=>v*.3),"#3889e9"));
  }

  function streams() {
    return repeat(5, i => group(`translate(16 ${30+i*36})`,
      line("M0 0h233","#5aaee6",1.5) +
      line("M0 0h233","#96ffff",3,'class="flow" stroke-dasharray="15 85"') +
      repeat(6, j => rect(6+j*37+i*2,-8,21,16,
        (j+i)%4 ? "#0b407c" : "#52ebff", "#66ecff", 4))
    ));
  }

  function terminal() {
    return rect(14,14,238,178,"#072347","#21b9ef",4) +
      repeat(6,i => group(`translate(30 ${30+i*26})`,line("M0 0l7 6-7 6","#9efcff",3)
        + rect(18,3,28,6,"#42dcfb") + rect(53,3,75+(i*37)%88,6,"#2e7bc1")));
  }

  function report() {
    return rect(14,14,238,178,"#0a3462","#5ebcea",4) +
      rect(30,31,70,8,"#60dcff") + rect(30,47,48,4,"#2a7fb3") +
      repeat(5,i => group(`translate(32 ${68+i*22})`,line("M0 3l6 6 12-12","#82fdff",3)
        + rect(28,1,45 + (i*29)%47,6,"#329bdd")))
      + dot(188,104,47,"#126db4") + dot(188,104,40,"#0b376c")
      + line("M165 102l17 17 32-34","#86ffff",8);
  }

  function guides() {
    const corners = [[103,126],[292,37],[537,152],[348,240]];
    return `<g stroke="#3979a8" stroke-width=".8" fill="none">
      ${repeat(7, i => line(`M${47+i*67} 26v423`, "#2e7196", .7,'stroke-dasharray="2 7" opacity=".6"'))}
      ${repeat(6, i => line(`M20 ${58+i*73}h598`, "#2e7196", .7,'stroke-dasharray="2 7" opacity=".6"'))}
      ${corners.map(([x,y]) => line(`M${x} ${y-24}v265`, "#60b8de", 1,'stroke-dasharray="3 5"')).join("")}
      <path d="M88 342l260 121 205-95M80 346l16-8m244 129 16-8m190-95 14 7M561 152v202m-6-199 12-6m-12 208 12-6"/>
      ${repeat(21,i => line(`M561 ${153 + i*10}h${i%5===0 ? 8:3}`,"#3e7eaa"))}
      ${repeat(4,i => line(`M${i%2?583:43} ${i<2?33:443}h12m-6-6v12`,"#6dadd0",1))}
      <ellipse cx="320" cy="356" rx="281" ry="100" stroke-dasharray="4 6" opacity=".6"/>
    </g>`;
  }

  function leader(x,y,dx,dy,label) {
    const anchor = dx < 0 ? "start" : "end";
    const end = dx < 0 ? 21 : 620;
    return `${line(`M${x} ${y}l${dx} ${dy}H${end}`, "#70bddf",1)}
      ${dot(x,y,8,"#43dfff44") + dot(x,y,3)}
      <text x="${end}" y="${y+dy-9}" text-anchor="${anchor}" fill="#85e9ff" font-family="monospace" font-size="14" letter-spacing="1.3">${label}</text>`;
  }

  function scene(key) {
    const [top, middle, labels] = {
      gym: [dashboard, circuit, ["PWA","API","SQL"]],
      risk: [graph, streams, ["TICKS","REDIS","LEDGER"]],
      audit: [report, terminal, ["HTML","CLI","JSON"]],
    }[key];
    const wires = repeat(4, i => {
      const x = [130,239,375,508][i], y = [143,192,236,169][i];
      const d = `M${x} ${y}v184`;
      return line(d, "#36bcfd",1,'stroke-dasharray="4 6"')
        + line(d,"#8dffff",2.6,'class="flow" stroke-dasharray="8 92"');
    });
    return `<svg viewBox="0 0 640 520" aria-hidden="true" stroke-linejoin="round">
      ${defs + guides() + plane(264,rect(0,0,266,206,"#081936","#285597",10))}
      ${slab(235,storage(),22) + wires + slab(138,middle())}
      <g class="float">${slab(37,top())}</g>
      ${leader(151,112,-60,-48,labels[0]) + leader(490,271,50,-48,labels[1]) + leader(159,363,-58,44,labels[2])}
    </svg>`;
  }

  function thumbnail(key) {
    const picture = key === "gym"
      ? repeat(3, i => group(`translate(${[18,81,139][i]} ${[68,40,87][i]})`,`
          <path d="M0 0l30-15L60 0 30 15Z" stroke="currentColor" fill="#164b70"/>
          <path d="M0 0v52l30 15 30-15V0L30 15Z" stroke="currentColor" fill="#082c52"/>
          ${line("M30 15v52M5 0l25-12L55 0 30 12Z","currentColor")}
          ${repeat(5, j => line(`M4 ${9+j*9}l22 11m8 0 22-11`,j%2?"#288cbd":"currentColor",2))}`))
      : repeat(18,i => {
          const curve = `M9 ${105+i*3}l23 -18 17 8 22 -26 24 12 24 -34 20 17 18 -31 19 12 25 -27`;
          return line(curve,"currentColor",1.3,`opacity="${1-i*.042}"`);
        });
    return `<svg viewBox="0 0 220 176" aria-hidden="true" fill="none">
      <g stroke="currentColor" stroke-width=".65" opacity=".32">
        ${repeat(9,i=>`<path d="M${31+i*20} 6v164M6 ${11+i*19}h208"/>`)}
      </g>
      ${line("M5 119l104 51 106-51-105-51Z","currentColor",.8,'stroke-dasharray="4 4"')}
      ${picture}
    </svg>`;
  }

  return (route) => {
    document.querySelector("figure > svg")?.remove();
    const figure = route.querySelector("figure");
    figure.insertAdjacentHTML("afterbegin", scene(figure.dataset.scene));
    for (const art of route.querySelectorAll(".art:empty")) {
      art.innerHTML = thumbnail(art.dataset.art);
    }
  };
})();
