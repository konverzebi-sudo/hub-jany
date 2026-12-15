# Hub de Jefes: contexto y pendientes (respaldo, 2026-12-10)

Para retomar el trabajo en un chat nuevo sin volver a explicar todo. Léelo completo antes de tocar código.
Detalle de cada Jefe: `docs/INVENTARIO-JEFES.md`. Backend de imágenes y video: `docs/PRODUCTOR-VIDEO-Y-TOKENS.md`.

## Dónde está todo
- **Repo:** `D:\A_ CLAUDE CONTROL\hub-jany-agentes` (GitHub `konverzebi-sudo/hub-jany`, rama `main`). Cada cambio se hace en un worktree aparte a partir de `origin/main` (ej. `D:\A_ CLAUDE CONTROL\hub-jany-ficha-wt`); `main` está ocupada en el repo principal.
- **Producción:** https://agentes.jefeshub.com (Vercel, se publica solo al mezclar a `main`; tarda ~1 minuto).
- **Hub de Jany en pruebas:** el que abre `agentes.jefeshub.com` (datos propios de Jany). Cada hub guarda sus datos con prefijo `<hub>:<llave>` y nada se mezcla entre clientes (hay prueba que lo verifica).
- **Stack:** HTML estático + funciones de Vercel en `api/*.js` (Hobby: máximo 12 funciones, ya estamos en 12: **no crear archivos nuevos en `api/`**, usar `api/_lib/` o ampliar uno existente). Almacenamiento: `/api/storage/:key` (GET público, POST con token), cliente en `js/storage-client.js` (`window.storage`).
- **IA:** Anthropic `claude-sonnet-4-6` con instrucciones en `prompts/system-prompt-*.md` y `prompts/reglas-calidad-contenido.md`. Caché en `api/_lib/cache-claude.js`. Tope de gasto por hub en `api/_lib/saldo.js` (US$15 cada 30 días; `jefeshub` sin tope; paquete extra $750 MXN, Stripe pendiente).
- **Pruebas:** `npm test` (286 en verde, sin red ni costo; simulador en `tests/helpers/simulador.js`).

## Cómo trabaja Jany (reglas que aplican siempre)
- Respuestas en español sencillo, corto, directo. Los cambios se entregan en un PR por tema; Jany dice «mezcla» y se mezcla con `gh pr merge <n> --repo konverzebi-sudo/hub-jany --merge`. Nunca mezclar sin su OK.
- **Nada de pago sin aprobación explícita y tope de gasto** (Gemini/Veo, Higgsfield, imágenes extra, Stripe).
- Antes de preguntar algo, revisar el código: Jany se molesta si se pregunta lo que la plataforma ya tiene (carpetas de Drive, carruseles, etc.).
- Verificar en vivo cuando se pueda, **sin gastar**: llamar a `/api/...` directo desde el navegador del hub con `fetch` en vez de usar los botones que generan imágenes.
- No escribir `\n` dentro de cadenas con scripts de Python por heredoc (se vuelven saltos reales y rompen el JS); usar la herramienta de edición.

## Modelo de la plataforma (lo que Jany definió)
- **ADN:** información general de la empresa, redes, ubicación y el registro de productos/servicios. Cada producto es **366** (siempre activo) o de **Temporada** (campaña).
- **Jefe 366 y Jefe de Temporada** guardan la ficha completa de cada producto o campaña: compradores, miedos, motivaciones, dolores, aspiraciones, cómo hablarles, comunicación y sistema. **Son la base de todo.** Todo Jefe debe tomarlas como referencia.
- **Pastilla de arriba** (producto/servicio/campaña) y **@ en el buscador** (llamar a un Jefe, producto o campaña) son las dos formas de elegir enfoque.
- Porcentaje de llenado por producto: `js/avance-marca.js` y tablero (`js/tablero-hub.js`). El tablero ya es la vista de solo lectura del «cerebro central»; no hay que construir otra.

## Lo que ya está en producción (PR mezclados)
- Historial de chat recortado a 16 mensajes en 366, Temporada, Resultados, Finanzas, Diseño, Anuncios (chat) y Contenido (pregunta): #1102 y #1118.
- Diseño con IA: tono natural, botón «Guardar en mi Drive» (#1106), ficha del producto/campaña elegidos (#1109), @ (#1111).
- Finanzas (#1112), Temporada y Optimización (#1113): ficha y/o @ con el módulo compartido `js/arroba-jefes.js`. Servidor: `contextoEnfoque` en `api/consultor-financiero.js` (lo usan Diseño, Finanzas y Meta Ads).
- Interruptor `MODELO_SIMPLE` (#1119) en `api/sugerir-contenido.js`: sin la variable de Vercel sigue en Sonnet 4.6. Ese endpoint **no registra uso de tokens**.
- Nombre único «Jefe de Diseño con IA» en el tablero (#1122). «Optimización» es un módulo dentro de Resultados.
- Inventario y mapa real de conexiones (#1104, #1105, #1108).
- Prompt de video del Jefe de Diseño (#1328, `prompts/system-prompt-prompt-medios.md`): colores de marca con nombre y hex obligatorios (Visionaria: negro #0F0E0C, lima #C9F507, blanco hueso #F6F7F1, oliva #5D6055); video de 8 a 10 s porque Gemini corta clips de más de 10 s; voz de 18 a 24 palabras. Pendiente: tratar el logo principal del ADN como obligatorio (hoy el prompt solo lo recomienda) y que la pantalla de Visionaria ofrezca descargarlo. Sin probar todavía con un video real.

## Qué Jefes ya leen el 366 y Temporada
- **Sí:** 366, Temporada, Contenido (guion orgánico), Anuncios, Resultados, WhatsApp y (desde esta sesión) Diseño, Finanzas y Optimización.
- **No (por ahora):** Faro, Agenda, Prospección, Herramientas. Faro, Agenda y Prospección no tienen chat libre; Prospección recibe oferta y tono desde su propia página.

## Verificado el 2026-12-10 (lo que otros chats dejaron en `main`)
- `prompts/reglas-calidad-contenido.md` existe y lo cargan `api/generar-anuncios.js` (Anuncios) y `api/generar-guion-organico.js` (Contenido): texto que suena a persona; 5 estructuras de carrusel (Lista de valor, Resultado y prueba, Trucos con nombre, Opinión sin miedo, Paso a paso); imágenes con texto corto, zona segura y formatos 4:5 (1080×1350), 1:1 y 9:16 (1080×1920).
- Carpetas de Drive «Referencias de estilo» y «Mis referencias» (`js/nube-drive.js`, 6 carpetas de «Hub de Jefes»): las leen Productor IA / Diseño (`consultor-produccion-video.html`), «Mi estilo» de Anuncios (`jefe-anuncios.html`) y Contenido (`jefe-contenido-v2.html`, Producir).
- Skills instaladas en Claude (no son parte de la plataforma): stop-slop, copywriting, copy-editing, social, content-strategy, marketing-psychology, image, video, ui-ux-pro-max.
- **PR abierto de otro chat:** #1123 `feat/editor-copy-disenio` (Jefe de Contenido: generar copy para redes/WhatsApp + panel de Diseño con IA; toca `api/sugerir-contenido.js` y `jefe-contenido-v2.html`). No pisarlo: confirmar con Jany antes de editar esos archivos. Los demás PR abiertos (#1032, #913, #830, #812, #783, #509, #508, #363, #85, #77, #76, #22) son de otros temas.

## Pendientes, en orden
1. **Mejorar el Jefe de Diseño con IA para hacer imágenes, videos, carruseles y todo** (lo que sigue ahora). Hoy ya hay: imágenes (OpenAI, `IMGGEN_MODEL`, tope diario 15, cliente por defecto 'rancho-seco'), carrusel por láminas 1080×1350 con receta, estilos (`js/estilos-imagen.js`, 27), referencias de Drive y guardado en Drive. Falta:
   - Carruseles: aplicar las 5 estructuras y reglas de `reglas-calidad-contenido.md` y el skill de carruseles de Jany (**Jany debe compartirlo**; no está en el repo). Coordinar con el otro chat que trabaja carruseles.
   - Video: Gemini Veo (código en `consultor-financiero.js`, agente `diseno-video`) está apagado: falta `GEMINI_API_KEY` y confirmar el modelo vigente. Higgsfield no está programado. Ambos son de pago.
   - Que Diseño use la ficha del producto/campaña (ya) también al generar imágenes y láminas, no solo en el chat.
   - «Material crudo» y «Videos de referencia» de Drive: la app solo ve archivos que ella subió (permiso `drive.file`), así que hay que decidir con Jany cómo leerlos.
2. **Bolsa de medios:** saldo aparte, recargable, para imágenes y video, separado del tope de texto de US$15. Requiere aprobación y tope de Jany.
3. **Fichas faltantes en el hub de Jany:** 7 de 13 productos sin ficha del 366 (tienen: Capacitación 1 a 1, Hub de Jefes, Taller NO DISEÑES, Hubcito, Contrata a tu Primer Jefe IA, Capacitación Grupal + Hub de Jefes) y el perfil de cliente 366 está vacío. Mientras no se llenen, los Jefes trabajan con el ADN.
4. Conectar Faro, Prospección, Herramientas y Agenda a la ficha del producto elegido (Jany lo ofreció; empezar por Faro y Prospección).
5. Hallazgos menores: `api/sugerir-contenido.js` no cuenta contra el tope; al abrir Finanzas hay un 401 en consola y el aviso «este navegador perdió el permiso para guardar en la nube» (permiso de Drive, no de estos cambios); medir el gasto real por Jefe para decidir si US$15 alcanzan; `consultor-366.html` supera 4,800 líneas.

## Para empezar el siguiente chat
1. Leer este archivo y `docs/INVENTARIO-JEFES.md`.
2. `git fetch origin main` y crear un worktree nuevo desde `origin/main`.
3. Revisar PR abiertos (`gh pr list --repo konverzebi-sudo/hub-jany`) para no chocar con los otros dos chats (carruseles y Jefe de Contenido).

## Director de carrusel (PR feat/director-carrusel)
- Nuevo agente `diseno-plan` en `api/consultor-financiero.js` (`handlePlanCarrusel`): texto (barato), usa la ficha 366/Temporada + `prompts/system-prompt-director-carrusel.md` + `reglas-calidad-contenido.md`. Devuelve estructura, 3 ganchos, plan por lámina (titular ≤8 palabras, apoyo, visual) y caption.
- `diseno-imagen` acepta `plan` y diseña cada lámina con su texto EXACTO (sin repetir ideas).
- UI en `jefe-contenido-v2.html`: en carrusel «Diseñar con IA» arma el plan editable (sin gastar imágenes) → «Diseñar las N láminas». Botón «Dar retro» (notas + imágenes/videos de referencia) mejora el plan y marca láminas cambiadas.
- Pendiente: llevarlo también a la página del Jefe de Diseño; probar con una generación real (gasta imágenes, pedir OK).
