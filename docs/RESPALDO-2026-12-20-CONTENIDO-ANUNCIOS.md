# Respaldo de la conversación — 20 dic 2026 (Contenido, Anuncios, Mapa)

Estado al cerrar el chat. La estructura y los botones de Jefe de Contenido, Jefe de Anuncios y Jefe de Diseño con IA
quedaron bien. **Lo que sigue (decisión de Jany): solo detallitos de diseño, imágenes, videos y prompts** en esos tres Jefes.

## Ya en línea (PRs #1416–#1448)
- **Contenido** (`jefe-contenido-v2.html`): cuadro Material con la imagen (no el link), clic derecho / mantener = Editar, Quitar, Agregar;
  Miniatura sin botón "Quitar"; Emojis + Copiar (ícono) dentro del cuadro del copy, con todos los emojis y buscador;
  panel de video con 4 botones del mismo tamaño en un renglón, la caja "¿Qué le cambiarías al prompt?" solo sale al pulsar Mejorar, Dictar dentro del cuadro.
- **Anuncios** (`jefe-anuncios.html`): el popup es igual al de Contenido (1180 px, Miniatura + Material, botones de copy con IA para redes y WhatsApp,
  panel de video igual). Se borró "📁 Archivos del anuncio". Vista previa del reel completa y centrada (marco `min(560px,56vh)`, fondo negro, contain).
- **Elegir material** (`js/elegir-material.js`): "¿De dónde lo tomamos?" = de tu dispositivo / del material / un link (`data-em-link`).
  Vista de portada de Drive privado con `JHNube.miniaturaDe` (`js/nube-drive.js`). Cuadros de referencia (`js/pr-zonas.js`): fotos chicas acumuladas, visor, menú clic derecho.
- **Prompts**: regla de "zona segura del texto" en `prompts/system-prompt-pieza-anuncio.md` y `prompts/system-prompt-prompt-video.md`
  (el texto del reel no se corta en la vista previa).
- **Mapa de campaña** (`js/mapa-campana.js`): los anuncios/posts/historias nuevos que ya tienen producto se conectan solos a la tarjeta de ese producto
  (`conectarFaltantes`); los anuncios del mapa muestran su vista previa como Contenido.
- Se probó un botón "ojo" para ver ideas anteriores en el Generador (#1428) y Jany lo pidió quitar (#1446): las ideas ya salen solas. No volver a ponerlo.

## Pendientes / cosas a vigilar
- Una pieza quitada a mano de una tarjeta del mapa se vuelve a conectar sola al reabrir (si molesta, guardar las quitadas).
- Videos privados de Drive sin imagen guardada salen con el cuadro "AD" en el mapa.
- Nada de esto se probó con la IA real ni con clics sobre datos reales; confirmar cuando Jany lo use.
- Tamaño de fotos en cuadros pr-zonas: se reforzó con CSS pero no se confirmó visualmente.

## Cómo se trabaja (recordatorio)
Rama desde `origin/main` → PR → mergear solo con "mergea" → confirmar en línea con curl (Vercel tarda 40–80 s). `npm test` debe pasar. Español sencillo; "Jefe", nunca "agente".
