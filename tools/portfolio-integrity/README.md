# Integridad offline del portfolio

Desde la raíz, con Node 24 o posterior y sin instalar paquetes, ejecutá

```sh
node --test tools/portfolio-integrity/
node tools/portfolio-integrity/integrity.mjs
node tools/portfolio-integrity/integrity.mjs --root /ruta/a/una/copia
```

La CLI sale con 0 si no encuentra problemas y con 1 si los hay. `checkIntegrity(root)`
y `checkI18n(root)` devuelven hallazgos `{ rule, file, detail }` ordenados por archivo,
regla y detalle. Los tests mutan copias de los archivos públicos en el directorio
temporal del sistema y las eliminan al terminar.

## Cobertura

- **Rutas.** Revisa `href`, `src`, `srcset`, `poster` y `url(...)` de CSS, incluidos
  estilos en HTML. Resuelve directorios a `index.html`, ignora la consulta y valida
  fragmentos HTML contra `id` o `a[name]` en destino. Solo en `404.html` aplica
  `legacy404References` del script de publicación. Cada `loc` de
  `https://mattarzu-portfolio.pages.dev` debe apuntar a un HTML existente.
- **Idiomas.** Ejecuta los cinco scripts de traducción en orden en `node:vm` y lee
  los idiomas publicados por `assets/js/i18n.js`. Compara las claves finales con
  `es-AR` y admite vacíos cuando la base también está vacía, como `hero.lead`.
  Revisa `data-i18n`, `data-i18n-attr` (coma o punto y coma) y los sufijos
  `.meta.title` y `.meta.description` de `data-i18n-page` en HTML o body.
  La única excepción es `data-i18n="nav.roadmap"` en `projects/router-llm.html`.
  Un test sin excepciones falla si deja de faltar o de usarse. En ese momento
  retirala de `KNOWN_MISSING_I18N_KEYS`.
- **Accesibilidad.** Exige idioma, título, viewport, un solo `h1` y `main`,
  imágenes con `alt` (puede estar vacío), IDs únicos y referencias válidas en
  `label[for]`, `aria-labelledby`, `aria-describedby` y `aria-controls`.
  Busca nombres en botones e inputs visibles, incluidas etiquetas envolventes.
- **Seguridad.** Rechaza manejadores inline, URLs ejecutables o `data:text/html`,
  HTTP en scripts, imágenes, iframes, hojas de estilo y enlaces, y enlaces
  `_blank` sin `noopener` ni `noreferrer`. La ausencia de `_headers` o CSP pasa.
  Si hay CSP en una línea de `_headers` o en un meta, rechaza `'unsafe-eval'`
  y `'unsafe-inline'` para scripts, incluido `default-src` cuando se hereda.
  No hay excepciones documentadas para scripts inline.

## Límites

Lee del disco los HTML de la raíz, `projects/` y `panels/`, y los CSS de esas
ubicaciones y `assets/`. Omite `.git/`, `dist/` y `node_modules/`. No consulta Git,
así que también revisa archivos locales nuevos. El análisis estático admite
atributos multilínea e ignora comentarios. No reproduce un navegador, la
visibilidad por CSS ni el DOM generado por JS. No consulta sitios externos.
Usá solo copias de confianza porque `node:vm` ejecuta el código de i18n.
