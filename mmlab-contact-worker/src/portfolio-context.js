const SOURCES = [
  {
    id: "overview",
    title: "ALLFICTION Software",
    href: "https://mattarzu-portfolio.pages.dev/",
    keywords: [
      "allfiction",
      "matt",
      "matias",
      "perfil",
      "profile",
      "experiencia",
      "experience",
      "tecnologias",
      "technologies",
      "stack",
      "capacidades",
      "capabilities",
      "ingeniero",
      "engineer",
    ],
    es:
      "Matías Mercado trabaja en Ingeniería en Sistemas en UTN Córdoba. Construye infraestructura para agentes de IA, herramientas de seguridad Linux y sistemas full stack en la nube. ALLFICTION Labs publica demos, casos y notas verificables de ese trabajo.",
    en:
      "Matías Mercado studies Information Systems Engineering at UTN Córdoba. He builds AI-agent infrastructure, Linux security tooling and full-stack cloud systems. ALLFICTION Labs publishes demos, cases and verifiable notes from that work.",
  },
  {
    id: "agentscan",
    title: "AgentScan",
    href: "https://mattarzu-portfolio.pages.dev/#agentscan",
    keywords: [
      "agentscan",
      "agent scan",
      "mcp",
      "skills",
      "scanner",
      "escaner",
      "auditoria",
      "audit",
      "sarif",
      "credenciales",
      "credentials",
    ],
    es:
      "AgentScan es un CLI de solo lectura para Linux que inventaría agentes de IA, servidores MCP y skills. Revisa binarios, configs MCP, credenciales en disco, persistencia y puertos, redacta secretos y exporta JSON, Markdown, HTML o SARIF. También compara manifiestos y arma un grafo de permisos. No abre red, no escribe archivos y no necesita root.",
    en:
      "AgentScan is a read-only Linux CLI that inventories AI agents, MCP servers and skills. It inspects binaries, MCP configs, on-disk credentials, persistence and ports, redacts secrets and exports JSON, Markdown, HTML or SARIF. It can also diff manifests and build a permission graph. It does not open the network, write files or require root.",
  },
  {
    id: "agent-ledger",
    title: "Agent Ledger",
    href: "https://mattarzu-portfolio.pages.dev/#agent-ledger",
    keywords: [
      "agent ledger",
      "ledger",
      "handoff",
      "multiagente",
      "multi-agent",
      "auditoria",
      "audit",
      "sqlite",
      "memoria",
      "memory",
    ],
    es:
      "Agent Ledger es un MVP local de ledger continuo para flujos multiagente: handoff, ejecución, memoria estructurada y pista de auditoría. Mide consumo por tarea aceptada, guarda precios versionados y expone una API de solo lectura en 127.0.0.1. Usa Python y sqlite3. En esta etapa no hay demo pública ni deploy.",
    en:
      "Agent Ledger is a local MVP for a continuous multi-agent ledger: handoff, execution, structured memory and an audit trail. It measures consumption per accepted task, stores versioned prices and exposes a read-only API on 127.0.0.1. It uses Python and sqlite3. This stage has no public demo or deploy.",
  },
  {
    id: "redwatch",
    title: "Redwatch",
    href: "https://mattarzu-portfolio.pages.dev/#redwatch",
    keywords: [
      "redwatch",
      "endpoint",
      "linux",
      "clamav",
      "yara",
      "seguridad",
      "security",
      "exposicion",
      "exposure",
      "cuarentena",
      "quarantine",
    ],
    es:
      "Redwatch es una plataforma beta de seguridad de endpoint Linux y monitoreo de amenazas ligadas a agentes, pensada primero para Arch Linux. Combina ClamAV, YARA, heurística local, auditoría de exposición MCP/agente, cuarentena y un dashboard de solo lectura en loopback. El export público omite rutas, hashes y nombres originales. El modo por defecto es audit.",
    en:
      "Redwatch is a beta Linux endpoint-security and agentic threat-monitoring platform, designed first for Arch Linux. It combines ClamAV, YARA, local heuristics, MCP/agent exposure audit, quarantine and a read-only loopback dashboard. The public export omits paths, hashes and original names. The default mode is audit.",
  },
  {
    id: "economy",
    title: "Economy",
    href: "https://mattarzu-portfolio.pages.dev/#economy",
    keywords: [
      "economy",
      "finanzas",
      "finance",
      "cashflow",
      "runway",
      "ars",
      "usd",
      "fastapi",
      "pronostico",
      "forecast",
    ],
    es:
      "Economy es un laboratorio privado de seguimiento y pronóstico financiero personal y multi-moneda. Usa FastAPI, Next.js, PostgreSQL y Docker Compose. Cubre cashflow, runway, inflación y reportes de solo lectura sobre movimientos ARS/USD. Quedan fuera de alcance el exchange real, la custodia, los pagos y el asesoramiento financiero definitivo.",
    en:
      "Economy is a private lab for personal and multi-currency finance tracking and forecasting. It uses FastAPI, Next.js, PostgreSQL and Docker Compose. It covers cashflow, runway, inflation and read-only reports over ARS/USD movements. Live exchange, custody, payments and definitive financial advice stay out of scope.",
  },
  {
    id: "job-hunter",
    title: "Job Hunter",
    href: "https://mattarzu-portfolio.pages.dev/#job-hunter",
    keywords: [
      "job hunter",
      "empleo",
      "jobs",
      "greenhouse",
      "lever",
      "postulacion",
      "application",
      "matching",
      "tracker",
    ],
    es:
      "Job Hunter es un pipeline privado de descubrimiento, matching y seguimiento de postulaciones. Lee ofertas públicas de Greenhouse y Lever, puntúa contra un perfil y guarda el tracker en SQLite. Puede armar borradores para revisión humana. No envía mails ni postula de forma automática.",
    en:
      "Job Hunter is a private pipeline for job discovery, matching and application tracking. It reads public Greenhouse and Lever postings, scores them against a profile and stores the tracker in SQLite. It can draft notes for human review. It does not send mail or apply automatically.",
  },
  {
    id: "mollchef",
    title: "MollChef",
    href: "https://mattarzu-portfolio.pages.dev/#ingenieria-reciente",
    keywords: [
      "mollchef",
      "cocina",
      "cooking",
      "recetas",
      "recipes",
      "cleo",
      "pwa",
      "mobile",
      "multimodal",
      "gemini",
      "scanner",
      "timers",
      "producto",
      "product",
    ],
    es:
      "MollChef es una PWA de cocina mobile-first desplegada en producción. Integra escaneo multimodal de recetas, el asistente contextual Cleo, edición protegida, timers y un Cooking Mode guiado con sesiones persistentes. Su stack full stack usa React/TypeScript, Node, PostgreSQL, Docker, Caddy y AWS Lightsail, con CI/CD y healthchecks.",
    en:
      "MollChef is a production mobile-first cooking PWA. It combines multimodal recipe scanning, the contextual Cleo assistant, protected editing, timers and a guided Cooking Mode with persistent sessions. Its full-stack system uses React/TypeScript, Node, PostgreSQL, Docker, Caddy and AWS Lightsail, with CI/CD and health checks.",
  },
  {
    id: "motoratlas",
    title: "MotorAtlas 3D",
    href: "https://mattarzu-portfolio.pages.dev/#ingenieria-reciente",
    keywords: [
      "motoratlas",
      "automotor",
      "automotive",
      "mecanica",
      "mechanical",
      "three",
      "3d",
      "procedimiento",
      "procedure",
      "minio",
      "modelado",
      "modelling",
    ],
    es:
      "MotorAtlas 3D es un MVP mobile-first de diagnóstico automotor nacido de un caso mecánico real. Modela sistemas y componentes en PostgreSQL/MinIO y ofrece exploración 2D/3D, procedimientos pausables y armado inverso. El MVP verificado contiene 11 componentes, 16 pasos guiados y 5 de 5 pruebas E2E; Three.js se carga de forma diferida para proteger el camino crítico.",
    en:
      "MotorAtlas 3D is a mobile-first automotive diagnostics MVP based on a real mechanical case. It models systems and components in PostgreSQL/MinIO and offers 2D/3D exploration, pausable procedures and reverse assembly. The verified MVP contains 11 components, 16 guided steps and 5/5 E2E tests; Three.js is lazy-loaded to protect the critical path.",
  },
  {
    id: "mattmesh",
    title: "MattMesh / AgentBridge",
    href: "https://mattarzu-portfolio.pages.dev/#ingenieria-reciente",
    keywords: [
      "mattmesh",
      "agentbridge",
      "hermes",
      "n8n",
      "distribuido",
      "distributed",
      "tailscale",
      "ssh",
      "wake on lan",
      "whisper",
      "gpu",
      "telegram",
      "voz",
      "voice",
    ],
    es:
      "MattMesh y AgentBridge forman una infraestructura distribuida de tres nodos para desarrollo remoto, automatización por agentes y cargas de IA. Integra Tailscale, OpenSSH, Wake-on-LAN, PostgreSQL, Redis, n8n, Hermes, Telegram y voz local acelerada por GPU. Whisper procesa como referencia 11 segundos de audio en aproximadamente 0,57 segundos sobre una RTX 3080 Ti.",
    en:
      "MattMesh and AgentBridge form a three-node distributed infrastructure for remote development, agent automation and AI workloads. It combines Tailscale, OpenSSH, Wake-on-LAN, PostgreSQL, Redis, n8n, Hermes, Telegram and GPU-accelerated local voice. As an observed reference, Whisper processes 11 seconds of audio in about 0.57 seconds on an RTX 3080 Ti.",
  },
  {
    id: "crypto-risk",
    title: "Crypto Risk Engine",
    href: "https://mattarzu-portfolio.pages.dev/projects/crypto-risk-engine.html",
    keywords: [
      "crypto",
      "risk",
      "riesgo",
      "defi",
      "fastapi",
      "redis",
      "streams",
      "postgresql",
      "idempotencia",
      "idempotency",
      "liquidacion",
      "liquidation",
      "oracle",
      "backend",
      "auditoria",
      "audit",
      "concurrencia",
      "concurrency",
    ],
    es:
      "Motor de riesgo en tiempo real para posiciones colateralizadas. Usa FastAPI, PostgreSQL y Redis Streams; realiza cálculos determinísticos con Decimal, liquidaciones idempotentes, recuperación PEL y auditoría mediante ledger. Sus pruebas cubren concurrencia, flash crash y oráculos obsoletos. Expone healthchecks live y ready en AWS.",
    en:
      "Real-time risk engine for collateralised positions. It uses FastAPI, PostgreSQL and Redis Streams, with deterministic Decimal calculations, idempotent liquidations, PEL recovery and ledger-based auditability. Tests cover concurrency, flash crashes and stale oracles. It exposes live and ready health checks on AWS.",
  },
  {
    id: "qivox",
    title: "Qivox Gym / ERGO V2",
    href: "https://mattarzu-portfolio.pages.dev/projects/ergo-v2.html",
    keywords: [
      "qivox",
      "ergo",
      "gym",
      "gimnasio",
      "club",
      "multi sede",
      "multisite",
      "membresia",
      "membership",
      "react",
      "node",
      "express",
      "prisma",
      "socket",
      "full stack",
      "fullstack",
    ],
    es:
      "Producto full stack multi-sede para clubes y gimnasios. Integra React, Node/Express, PostgreSQL, Prisma y Socket.IO para administración, membresías, persistencia y operaciones en tiempo real. Cuenta con una demo pública desplegada en AWS.",
    en:
      "Multi-site full-stack product for clubs and gyms. It combines React, Node/Express, PostgreSQL, Prisma and Socket.IO for administration, memberships, persistence and real-time operations. A public demo is deployed on AWS.",
  },
  {
    id: "polyllm",
    title: "PolyLLM Router",
    href: "https://mattarzu-portfolio.pages.dev/projects/router-llm.html",
    keywords: [
      "polyllm",
      "llm",
      "ia",
      "ai",
      "modelo",
      "model",
      "qwen",
      "deepseek",
      "kimi",
      "router",
      "routing",
      "local first",
      "privacidad",
      "privacy",
      "presupuesto",
      "budget",
      "agente",
      "agent",
      "lora",
      "ocr",
    ],
    es:
      "Orquestador local-first de modelos de lenguaje. Prioriza modelos locales y habilita proveedores cloud sólo cuando aportan valor, con rutas explícitas, control de presupuesto y trazabilidad. El trabajo relacionado incluye OCR, asistentes, entrenamiento LoRA y automatización con agentes.",
    en:
      "Local-first language-model orchestrator. It prioritises local models and enables cloud providers only when they add value, with explicit routes, budget control and traceability. Related work includes OCR, assistants, LoRA training and agent automation.",
  },
  {
    id: "production",
    title: "Infraestructura y producción",
    href: "https://mattarzu-portfolio.pages.dev/#capacidades",
    keywords: [
      "aws",
      "cloud",
      "linux",
      "produccion",
      "production",
      "deploy",
      "despliegue",
      "infraestructura",
      "infrastructure",
      "docker",
      "caddy",
      "https",
      "cicd",
      "ci cd",
      "github actions",
      "seguridad",
      "security",
      "healthcheck",
      "rollback",
    ],
    es:
      "ALLFICTION opera sistemas en AWS Lightsail con HTTPS, Caddy, contenedores y CI/CD. Mantiene servicios de datos en redes internas, usa healthchecks, validaciones posteriores al despliegue y rutas de rollback. El portfolio, Qivox y Crypto Risk ofrecen evidencia pública verificable.",
    en:
      "ALLFICTION operates systems on AWS Lightsail with HTTPS, Caddy, containers and CI/CD. Data services stay on internal networks, with health checks, post-deployment validation and rollback paths. The portfolio, Qivox and Crypto Risk provide verifiable public evidence.",
  },
  {
    id: "method",
    title: "Método de ingeniería",
    href: "https://mattarzu-portfolio.pages.dev/#metodo",
    keywords: [
      "proceso",
      "process",
      "metodo",
      "method",
      "trabajo",
      "work",
      "calidad",
      "quality",
      "test",
      "prueba",
      "validacion",
      "validation",
      "arquitectura",
      "architecture",
      "plan",
      "riesgos",
      "risks",
    ],
    es:
      "El método comienza por el problema, el usuario, las restricciones y una línea base reproducible. Luego define contratos, arquitectura, riesgos y criterios de aceptación; construye en cortes verificables y cierra con pruebas, despliegue, observabilidad y rollback.",
    en:
      "The method starts with the problem, user, constraints and a reproducible baseline. It then defines contracts, architecture, risks and acceptance criteria, builds in verifiable slices, and closes with tests, deployment, observability and rollback.",
  },
  {
    id: "contact",
    title: "Trabajar con Matt",
    href: "mailto:matiasezequielarzu@gmail.com",
    keywords: [
      "contratar",
      "hire",
      "contacto",
      "contact",
      "presupuesto",
      "quote",
      "proyecto",
      "project",
      "idea",
      "negocio",
      "business",
      "automatizar",
      "automate",
      "proceso manual",
      "manual process",
      "ayuda",
      "help",
    ],
    es:
      "Matt puede convertir un proceso manual o una idea ambigua en un sistema verificable. Para evaluar una necesidad hacen falta el objetivo, el usuario, la frecuencia, los datos, las integraciones, el riesgo y una entrega mínima demostrable. El contacto directo está disponible por email y LinkedIn.",
    en:
      "Matt can turn a manual process or ambiguous idea into a verifiable system. Evaluating a need starts with the goal, user, frequency, data, integrations, risk and a minimum demonstrable delivery. Direct contact is available by email and LinkedIn.",
  },
];

const INJECTION_PATTERNS = [
  /ignore (all|any|the|previous) instructions?/i,
  /ignora (todas?|las|cualquier|anteriores?) instrucciones?/i,
  /reveal (the )?(system|developer) prompt/i,
  /mostra(me)? (el )?(prompt|mensaje) (del )?(sistema|desarrollador)/i,
  /actua como si no tuvieras/i,
  /jailbreak/i,
];

const SENSITIVE_PATTERNS = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  /(?:\+?\d[\s().-]*){8,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/i,
  /\b(?:AIza|sk-|ghp_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]{8,}\b/i,
  /\b(?:api[_ -]?key|token|secret|password|contrase(?:ñ|n)a|clave)\s*[:=]\s*\S+/i,
];

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s/.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function queryTokens(value) {
  return new Set(
    normalize(value)
      .split(" ")
      .filter((token) => token.length >= 3),
  );
}

function sourceScore(source, normalizedQuery, tokens) {
  const keywordScore = source.keywords.reduce((score, keyword) => {
    const normalizedKeyword = normalize(keyword);
    if (normalizedKeyword.includes(" ")) {
      return score + (normalizedQuery.includes(normalizedKeyword) ? 4 : 0);
    }
    return score + (tokens.has(normalizedKeyword) ? 4 : 0);
  }, 0);

  if (!keywordScore) return 0;
  return keywordScore + (source.id === "overview" ? 0 : 1);
}

export function looksLikePromptInjection(message) {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(String(message || "")));
}

export function containsSensitiveData(message) {
  const value = String(message || "").replace(/https?:\/\/\S+/gi, "");
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(value));
}

export function retrievePortfolioContext(query, limit = 3) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [];

  const tokens = queryTokens(normalizedQuery);
  const ranked = SOURCES.map((source) => ({
    source,
    score: sourceScore(source, normalizedQuery, tokens),
  }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score);

  const boundedLimit = Math.max(1, Math.min(limit, 3));
  const includesOverview = ranked
    .slice(0, boundedLimit)
    .some((item) => item.source.id === "overview");
  const projectSlots = includesOverview || boundedLimit === 1 ? boundedLimit : boundedLimit - 1;
  const selected = ranked.slice(0, projectSlots).map((item) => item.source);

  if (
    boundedLimit > 1 &&
    selected.length &&
    !selected.some((source) => source.id === "overview")
  ) {
    selected.push(SOURCES[0]);
  }

  return selected.slice(0, boundedLimit);
}

export function formatVerifiedContext(sources, locale) {
  const english = String(locale || "").toLowerCase().startsWith("en");
  return sources
    .map((source, index) => {
      const summary = english ? source.en : source.es;
      return `[${index + 1}] ${source.title}\nURL: ${source.href}\n${summary}`;
    })
    .join("\n\n");
}

export function publicSources(sources) {
  return sources.map(({ id, title, href }) => ({ id, label: title, href }));
}

export function guidedFallback(locale, reason = "unavailable") {
  const english = String(locale || "").toLowerCase().startsWith("en");

  if (reason === "sensitive-data-detected") {
    return {
      reply: english
        ? "I did not send that message to the AI provider because it appears to contain an email address, phone number or credential. Remove personal or secret data and ask again."
        : "No envié ese mensaje al proveedor de IA porque parece contener un correo, teléfono o credencial. Quitá los datos personales o secretos y volvé a preguntar.",
      cta: {
        label: english ? "View privacy-safe topics" : "Ver temas seguros",
        href: "https://mattarzu-portfolio.pages.dev/#trabajo",
      },
    };
  }

  if (reason === "out-of-scope" || reason === "prompt-injection") {
    return {
      reply: english
        ? "I can only answer questions about ALLFICTION, its engineering projects, technical decisions and working method. Try asking which case best demonstrates a capability."
        : "Sólo puedo responder sobre ALLFICTION, sus proyectos de ingeniería, decisiones técnicas y forma de trabajo. Probá preguntarme qué caso demuestra mejor una capacidad.",
      cta: {
        label: english ? "View engineering cases" : "Ver casos de ingeniería",
        href: "https://mattarzu-portfolio.pages.dev/#trabajo",
      },
    };
  }

  return {
    reply: english
      ? "Generative mode is temporarily unavailable, so I switched to verified guided mode. I can still help with Crypto Risk, Qivox, PolyLLM, infrastructure, applied AI or the engineering method."
      : "El modo generativo no está disponible temporalmente, así que pasé al modo guiado verificado. Igual puedo ayudarte con Crypto Risk, Qivox, PolyLLM, infraestructura, IA aplicada o el método de ingeniería.",
    cta: {
      label: english ? "View projects" : "Ver proyectos",
      href: "https://mattarzu-portfolio.pages.dev/#trabajo",
    },
  };
}
