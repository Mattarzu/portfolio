# Comprobar i18n sin almacenamiento

Node 24, desde la raíz. No instalar nada durante la prueba:

    node --test tools/i18n-storage-smoke/*.test.mjs
    I18N_SCRIPT=/checkout/base/assets/js/i18n.js node --test tools/i18n-storage-smoke/*.test.mjs

La base histórica previa a la corrección de i18n daba cuatro fallos y dos
aciertos. En el Draft #63 se esperan seis aciertos.

Con Playwright Core 1.57.0 y Chromium cacheados (se probó 140.0.7339.0):

    PLAYWRIGHT_CORE=/cache/playwright-core CHROMIUM_PATH=/cache/chromium node tools/i18n-storage-smoke/browser.mjs

Sirve el árbol por loopback, intercepta y bloquea las solicitudes externas
del navegador y detecta rutas que escapan a /portfolio/. No visita producción.
Usar SITE_ROOT=/checkout/base OBSERVE_BASE=1 para registrar los rojos del
snapshot base en ese mismo harness. Si el entorno tolera loopback en un
namespace sin egress, correr también allí.

El recorrido comprueba la portada, el catálogo y la ficha de Router LLM en
ambos prefijos. Los tres modos de almacenamiento deben funcionar sin errores
de página. El selector DOM de i18n.js se ejercita incluso cuando el encabezado
público lo oculta. Al iniciar Router se esperan dos eventos de idioma, uno por
i18n.js y otro por portfolio-shell.js. Al volver a español se espera un único
evento adicional y se comprueba que se preserven ruta, parámetros y fragmento.
`OBSERVE_BASE=1` mantiene el registro de errores para las bases históricas.
