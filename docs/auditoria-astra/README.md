# ALLFICTION · Revisión de UI para Astra 6.3

## Antes → después

- Portada personal y titular de software general → laboratorio creativo y de
  producto, con apps visuales, demos y experimentos como punto de entrada.
- Dos llamados en el hero, incluido el chat → una acción principal, «Explorar
  proyectos». AF Intelligence sigue accesible y su sección va después de la
  evidencia. Las fichas y sus destinos conservan el contenido existente.
- Copy del hero reescrito por capas de JS → una fuente en el HTML para ES/EN.
  Sin JS, se ve español con navegación y fichas; no aparecen controles
  que dependan de scripts. Con JS siguen disponibles el selector y `?lang=en`.

## Capturas de la portada

| | Antes (main e93210f) | Después |
|---|---|---|
| Escritorio 1440×900 | [Antes](antes-desktop.jpg) | [Después](despues-desktop.jpg) |
| Móvil 390×844 | [Antes](antes-movil.jpg) | [Después](despues-movil.jpg) |

## Próxima pasada: seis mejoras para evaluar

1. **Jerarquía móvil:** que asome una primera tarjeta antes del panel de marca.
2. **Etiquetas:** distinguir demo pública, caso documentado y sistema histórico
   con texto, no solo color; evitar que «online» sugiera que todas las demos lo están.
3. **Tarjetas:** mostrar primero captura real y qué puede hacer el visitante;
   dejar stack, métricas y detalles técnicos en la ficha.
4. **Legibilidad:** revisar contraste de rótulos pequeños, foco y tamaño táctil
   del acceso flotante de AF Intelligence; el corte no certifica WCAG.
5. **Contacto:** presentar canales verificados junto al formulario y hacer
   explícito en qué consiste contactar al laboratorio y qué datos se solicitan.
6. **Diferenciación:** conservar MattMercado como perfil y CV, Milussem Labs
   como laboratorio técnico y ALLFICTION como catálogo de experiencias.

## Reproducción

Desde la raíz, con Playwright instalado localmente, apuntá `PLAYWRIGHT` al
módulo. `CHROMIUM` permite elegir binario. Ejecutá
`SKIP_CAPTURE=1 node docs/auditoria-astra/validar.cjs`.
Sirve solo por loopback y no contacta AI, Worker ni destinos externos.
Para regenerar el «antes», poné `BEFORE_ROOT` en un checkout de `e93210f`.
