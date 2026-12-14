# Revisión offline de Open Graph

Con Python 3 (stdlib), desde la raíz del repo:

    python3 tools/og-preview-check/check.py --root /checkout/snapshot
    python3 -m unittest discover -s tools/og-preview-check -p 'test_*.py' -v

Sólo lee el head de index.html, projects/index.html y projects/ergo-v2.html
(hasta 256 KiB cada uno). Lee los primeros 33 bytes de la primera imagen
Open Graph: firma PNG, primer IHDR y CRC. No valida el resto del archivo ni
decodifica píxeles. Las propiedades opcionales sólo corresponden a la primera
imagen. twitter:image diferente es informativo; ninguna URL se consulta.

Sólo acepta paths de PNG bajo el origen exacto
https://mattarzu-portfolio.pages.dev, con un máximo de 8 segmentos ASCII,
sin query, fragmento, escapes, segmentos relativos o symlinks. No lee archivos
no regulares ni copia metadatos o paths absolutos a la salida.

- 0 (OK): sin contradicción. REVIEW_ALT y REVIEW_TWITTER_IMAGE no bloquean.
- 1 (CONTRADICTION): falta la imagen, el destino no existe o no coincide una dimensión.
- 2 (INVALID): entrada fuera de alcance, HTML ilegible, declaración inválida
  o cabecera PNG corrupta. Invalid tiene prioridad sobre Contradiction.

La salida JSON no incluye reloj y es determinista. Los oráculos se crean en
directorios temporales, incluso los headers PNG. El hallazgo sobre el checkout
real es informativo, no un contrato para el HTML público. No se prueba lo
que la plataforma social decidió mostrar, ni accesibilidad de una página.
