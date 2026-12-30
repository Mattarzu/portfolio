# Comprobar i18n sin almacenamiento

Desde la raíz, con Node 24 o posterior y sin instalar dependencias, ejecutá

    node --test tools/i18n-storage-smoke/*.test.mjs
    I18N_SCRIPT=/checkout/base/assets/js/i18n.js node --test tools/i18n-storage-smoke/*.test.mjs

Las ocho pruebas cubren fallos de lectura y escritura, cambios de idioma,
eventos y URL. La preferencia `allfiction_language` tiene prioridad sobre
`mmlab_language`. Si una clave falla, se sigue intentando usar la otra.
La segunda orden permite comparar una versión anterior del script.

Si ya tenés Playwright Core 1.57.0 y Chromium, podés probar el navegador con

    PLAYWRIGHT_CORE=/cache/playwright-core CHROMIUM_PATH=/cache/chromium node tools/i18n-storage-smoke/browser.mjs

Sirve el árbol por loopback, intercepta y bloquea las solicitudes externas
del navegador y detecta rutas que escapan a /portfolio/. No visita producción.
Usar SITE_ROOT=/checkout/base OBSERVE_BASE=1 para registrar los rojos del
snapshot base en ese mismo harness. Si el entorno tolera loopback en un
namespace sin egress, correr también allí.

Con almacenamiento disponible o bloqueado, la prueba comprueba que la portada
y el catálogo carguen sin errores. En Router LLM usa el selector original
y el botón visible de la cabecera. Solo `i18n.js` inicializa el idioma.
Se espera un evento al iniciar y uno por cada cambio, conservando la ruta,
los demás parámetros de consulta y el fragmento.
