# Comprobar i18n sin almacenamiento

Node 24, desde la raíz. No instalar nada durante la prueba:

    node --test tools/i18n-storage-smoke/*.test.mjs
    I18N_SCRIPT=/checkout/base/assets/js/i18n.js node --test tools/i18n-storage-smoke/*.test.mjs

La base debe tener cuatro rojos (getter/getItem en lectura y getter/setItem
en escritura) y dos verdes. Head debe dar seis verdes.

Con Playwright Core 1.57.0 y Chromium cacheados (se probó 140.0.7339.0):

    PLAYWRIGHT_CORE=/cache/playwright-core CHROMIUM_PATH=/cache/chromium node tools/i18n-storage-smoke/browser.mjs

Sirve el árbol por loopback, intercepta y bloquea las solicitudes externas
del navegador y detecta rutas que escapan a /portfolio/. No visita producción.
Usar SITE_ROOT=/checkout/base OBSERVE_BASE=1 para registrar los rojos del
snapshot base en ese mismo harness. Si el entorno tolera loopback en un
namespace sin egress, correr también allí.

El control de la ficha ejecuta el selector DOM de i18n.js, incluso cuando el
shell público lo oculta. La inicialización normal de Router LLM emite dos
eventos porque portfolio-shell.js vuelve a aplicar el idioma. El script de
portada home-v3.js no usa i18n.js. Sus errores por storage denegado, como los
de portfolio-shell.js y main.js en la ficha, se registran por separado y no
constituyen un pase de la UI pública. No se modifica ninguno en este corte.
El smoke comprueba que la portada sigue funcionando con storage sano y que
la ficha conserva prefijo, ruta, query, fragmento y evento al usar i18n.js.
No habilitar merge como corrección del selector público cuando esos errores
aún bloquean el control visible y no se ha resuelto o acordado ese alcance.
