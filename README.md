# Portfolio de Idoia Baztarrika

Web estática bilingüe, sin dependencias npm. El contenido, la navegación y las imágenes están disponibles sin JavaScript. JavaScript añade filtros, menú móvil, pestañas accesibles y ampliación de imágenes.

## Ver la web en Windows

Desde esta carpeta:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File start-server.ps1 -OpenBrowser
```

Abre `http://localhost:3000/` o `http://localhost:3000/es/`. Detén el servidor con Ctrl+C. `-Port 3001` permite utilizar otro puerto. El servidor solo permite archivos incluidos en `data/public-files.json`, devuelve errores HTTP reales y admite peticiones parciales para el vídeo.

El servidor actualiza automáticamente la lista de archivos públicos después de regenerar la web. Si cambias el código del propio servidor, reinícialo una vez para cargar la corrección; también funciona al ejecutarlo de nuevo en la consola de PowerShell de VS Code. El inicio muestra dos proyectos por fila en escritorio, con Sudadera deportiva al final; Works mantiene su orden y sus tres columnas.

## Editar contenido

- `data/site.json`: perfil, CV, contacto y etiquetas en ambos idiomas. La fuente del CV es `WEB_DESIGN/PORTFOLIO IDOIA BAZTARRIKA/ES_IdoiaBaztarrika_CV.pdf`.
- `data/projects.json`: proyectos, orden, selección de portada, textos y premios en español e inglés.
- `data/media-sources.json`: carpetas originales por proyecto y serie.
- `data/archived-media.json`: originales históricos conservados en GitHub que se excluyen de la importación y de las comprobaciones de las galerías actuales.
- `data/image-descriptions.json`: textos alternativos de cada imagen, en español e inglés.
- `scripts/build.mjs`: plantilla compartida de todas las páginas. Los HTML de raíz, `projects/` y `es/` son archivos generados; evita editarlos directamente.
- `css/styles.css` y `js/`: presentación y comportamiento compartidos.

Para regenerar las páginas, con Node.js 22+:

```sh
node scripts/build.mjs
node tests/site.test.mjs
```

En este equipo también puedes usar `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1`, que utiliza Node.js o el runtime incluido en VS Code si Node no está instalado.

## Añadir o actualizar imágenes

Los originales permanecen en `WEB_DESIGN/WORKS`. El número inicial indica la fila, y el número después del guion bajo indica la posición: `1.png`, `1_1.png` y `1_2.png` comparten fila, seguidos por la fila 2. El orden es numérico; 10 viene después de 9. Las imágenes que empiezan por 0 se conservan como bloque inicial. Los sufijos descriptivos, como `4_TARRO 1.png`, no cambian la fila. Cada subcarpeta de una serie, como INDOOR/OUTDOOR, mantiene su propia numeración.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/optimize-images.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build.ps1
```

El optimizador conserva proporciones y orientación, crea JPEG a 480, 960, 1600 y 2400 píxeles como máximo y escribe `data/images.json`. Las portadas se exportan con calidad 95 y las galerías con calidad 88. Las tarjetas utilizan versiones desde 960 píxeles para mejorar la nitidez. Reutiliza las versiones existentes si el original y la calidad de portada no han cambiado. Completa las descripciones nuevas antes de construir; el generador rechaza imágenes sin texto alternativo. En móvil las filas anchas se desplazan horizontalmente y cada imagen se puede ampliar.

MiO se documenta con sus presentaciones de Vidrala y el accésit registrado en el CV. Boisbuchet se basa en `OTHERS/BOISBUCHET/PRESENTACION/Boisbuchet.pdf` y se identifica como trabajo colectivo. Aldap utiliza exclusivamente la portada y las imágenes de `PRODUCT/Aldap`; conserva la ruta interna `harmony` para mantener los enlaces existentes. La página de inicio utiliza el nombre «BZT design» en texto, sin logo personal.

## Preparar una publicación

```sh
node scripts/build.mjs --dist
node tests/site.test.mjs --dist
```

`dist/` contiene exclusivamente archivos públicos. No publiques la carpeta completa del proyecto: contiene documentos y fotografías originales. `_config.yml` excluye esas fuentes cuando GitHub Pages construye desde una rama con Jekyll. También se incluye un flujo manual de GitHub Actions que publica únicamente `dist/`; requiere seleccionar GitHub Actions como fuente en Settings → Pages y ejecutar el flujo manualmente. No se publica nada al construir localmente.

El dominio para canonical, hreflang, Open Graph y sitemap está en `data/site.json`. Los enlaces antiguos `project.html?slug=…` siguen dirigiendo a las fichas disponibles. Los proyectos retirados devuelven un error local; en alojamiento estático, la página de compatibilidad muestra un aviso y el catálogo.

## Verificación

Las pruebas comprueban enlaces, idiomas, contenido estático, metadatos, imágenes, numeración de las carpetas, datos del CV, MiO, Boisbuchet y exclusión de archivos privados. La revisión de navegador incluye filtros, historial, teclado, pestañas, visor, menú y tamaños móviles. Para cambios en el servidor, verificar además 404/405, HEAD, rangos de vídeo y bloqueo de `.git`, `WEB_DESIGN` y rutas fuera de la raíz.

`tests/server.test.ps1` comprueba el servidor abierto. `tests/server-reload.test.ps1` arranca un servidor temporal aislado para verificar que las imágenes nuevas se habilitan al cambiar el manifiesto y que los archivos retirados dejan de servirse.
