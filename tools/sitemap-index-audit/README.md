# Auditoría offline de sitemap ALLFICTION

Desde la raíz de portfolio, con Python 3 stdlib:

    python3 tools/sitemap-index-audit/check.py --root /ruta/al/snapshot
    python3 -m unittest discover -s tools/sitemap-index-audit -p 'test_*.py' -v

El auditor sólo lee el sitemap y el HTML de raíz, projects y panels. El
único origen representado es https://mattarzu-portfolio.pages.dev; mapea
index.html al directorio con barra y conserva los demás nombres .html. No
simula rewrites, no ve robots HTTP, no consulta Google, no abre una conexión
ni analiza la copia GitHub Pages bajo /portfolio/.

- **0 / OK**: sin contradicción comprobada. REVIEW_UNLISTED es una revisión
  editorial informativa, no una orden de indexación.
- **1 / CONTRADICTION**: sitemap duplicado, destino local ausente, destino
  noindex/none o canonical ausente, ambiguo o distinto.
- **2 / INVALID**: entrada inaccesible, XML inválido, URL fuera de alcance,
  enlace simbólico, archivo no regular o límites excedidos. No se informa
  un resultado parcial.

Salida JSON v1 ordenada por ruta y código. Límites: 256 documentos incluyendo
el sitemap, 2.048 entradas examinadas, 256 KiB por documento, 16 MiB total,
8 niveles de directorios. Mayúsculas y puntuación editorial no se usan como
prueba de indexación. Se ignoran OG, hreflang y el contenido fuera de head;
sólo se revisa la meta robots genérica. No se siguen enlaces ni se hacen
fetches. Las pruebas generan HTML sintético en temporales; no fijan el
contenido publicado o los cambios de #40 como golden.
