# Borrador Atom offline

Desde la raíz, con Python 3.11+ y sin dependencias:

    python3 tools/project-changelog-feed/build.py MANIFEST CATALOGO
    python3 -m unittest discover -s tools/project-changelog-feed -v

El manifiesto JSON usa schema `allfiction-changelog/v1`, con `entries`:
cada entrada lleva `id` (UUID canónico), `slug`, `title`, `summary`,
`updated` (UTC YYYY-MM-DDTHH:MM:SSZ) y `status` (approved/draft).
El catálogo usa schema `allfiction-project-slugs/v1` y una lista `slugs`.
Los tests fabrican entradas, no usan publicaciones reales.

Se incluyen sólo aprobadas con slug conocido. Las fechas son editoriales;
no se usa reloj, Git ni sitemap. Éxito: XML en stdout. Entrada inválida:
exit 2, motivo fijo en stderr y stdout vacío. No hay red, escritura de
feed ni autorización de publicación.

Usá `--help` o `-h` como único argumento para ver el uso y los dos argumentos requeridos.
