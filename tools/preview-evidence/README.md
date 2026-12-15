# Offline preview evidence

Run on Node 24 from a reviewer-controlled, quiescent, already-generated preview (not a live checkout or a directory with concurrent writers). No dependencies; does not run the builder, fetch resources, launch commands or publish. Keep the manifest and its independently transmitted digest outside the preview directory.

```sh
node tools/preview-evidence/preview.mjs record PREVIEW SOURCE_COMMIT > manifest.json
sha256sum manifest.json
node tools/preview-evidence/preview.mjs verify PREVIEW manifest.json EXPECTED_MANIFEST_SHA256
```

The v1 manifest is canonical compact UTF-8 JSON plus LF. It declares the 40-digit source commit and lists sorted ASCII relative paths with byte sizes and SHA-256 digests. It records only the Pages root files and the assets, projects and panels trees, excluding backend and docs. Limits: 500 files, 8 MiB per file, 64 MiB total, 2,000 entries and 16 path segments. Extra top-level paths or special files are rejected. Do not feed an untrusted concurrent filesystem or use this as a filesystem sandbox.

Exit codes: 0 MATCH with pin; 1 MISMATCH for a valid manifest not matching the pin or preview; 2 INVALID manifest/arguments or unsafe record input; 3 UNANCHORED for matching bytes without a pin. This verifies inventory and bytes, not author identity, provenance of the build, completeness of the site's content, or the files actually deployed.

```sh
node --test tools/preview-evidence/*.test.mjs
```

### Diagnóstico opcional

    node tools/preview-evidence/preview.mjs verify-details ROOT MANIFEST [PIN]

Este modo no reemplaza `verify`. Devuelve una línea JSON: `verdict`,
`complete`, `added`, `removed`, `changed`, `out_of_scope_count` y
`reason`. Si termina el escaneo, las rutas permitidas se ordenan y las
entradas no permitidas se cuentan sin incluir sus nombres ni entrar en
directorios excluidos. No copia el contenido. Un extra también da MISMATCH.

Con pin incorrecto, no se inspecciona el árbol. Una lectura abortada da
MISMATCH con `complete: false`, listas vacías, recuento nulo y motivo fijo;
no significa que el árbol no tenga diferencias. Con manifiesto válido y
árbol idéntico pero sin pin devuelve UNANCHORED, nunca MATCH. Códigos:
MATCH 0, MISMATCH 1, error de entrada 2, UNANCHORED 3. Se conservan el
formato v1, los límites y la salida original de `record` y `verify`.

Pasá `--help` o `-h` como único argumento para ver el uso de `record`, `verify` y `verify-details`.
