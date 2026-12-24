# Checklist anti-app-genérica

Suite Playwright determinística para la portada y las páginas públicas del
portfolio. No usa servicios externos ni herramientas como unslop.

Cubre los viewports `390x844` (móvil) y `1440x900` (escritorio):

- botones y enlaces visibles con destino real o cambio observable
- overflow horizontal
- objetivos táctiles de al menos 44 px en controles principales (móvil)
- foco visible con Tab
- `prefers-reduced-motion: reduce`
- accesibilidad básica (`alt`, labels, headings, landmarks) o axe si está instalado
- cero errores de consola y cero 404/500 locales

Sirve el árbol por loopback y bloquea peticiones fuera de ese origen.

## Ejecutar

Desde la raíz, con Playwright Core y un Chromium/Chrome locales:

```bash
PLAYWRIGHT_CORE=/ruta/a/playwright-core \
CHROMIUM_PATH=/ruta/al/chrome \
node tools/anti-generic-checklist/check.mjs
```

Si `playwright-core` se puede resolver desde Node y hay Chrome/Chromium en
`PATH`, alcanza con:

```bash
node tools/anti-generic-checklist/check.mjs
```
