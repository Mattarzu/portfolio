# ALLFICTION: recorrido con JavaScript deshabilitado

Desde un checkout público limpio, Node 24 y Playwright Core 1.57.0/Chromium
de la caché de QA:

    PLAYWRIGHT_CORE=/cache/playwright-core CHROMIUM_PATH=/cache/chromium \
      node --test tools/no-js-journey/*.test.mjs

Se registran las versiones. Sin instalación ni fetch en la compuerta.
Sirve sólo un snapshot local por loopback; bloquea las solicitudes del
navegador fuera de ese origen. SNAPSHOT_ROOT permite elegir otro checkout.
No se abre la versión pública. Los rojos sintéticos no dependen del
snapshot. Se usa teclado real y geometría/estilo para verificar el foco.

## Cotejo inicial: base 7dd97875

Chromium 140.0.7339.0 cacheado, Playwright Core 1.57.0, Node 24.24.0.
Nueve controles sintéticos pasan: recorrido sano y tres rojos
independientes por tamaño, y el contracontrol con JavaScript. El snapshot
real llega al catálogo en ambos tamaños pero se detiene en el enlace de
ERGO: el link recibe foco y tiene contorno, pero su ancestro
`article.catalog-card.reveal` tiene opacidad computada 0. El catálogo no
carga la hoja noscript que sí tiene la portada. No es un fallo del fixture
y no se afirma que la ficha/retorno en el snapshot hayan pasado. El
comando conserva ese rojo en la rama; arreglarlo requiere otro corte de
HTML/CSS. No es una evaluación de accesibilidad de todo el sitio.
