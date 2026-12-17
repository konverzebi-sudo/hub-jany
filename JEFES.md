# JEFES.md — estado de cada Jefe

Resumen hecho el **30 nov 2026** a partir de las conversaciones guardadas (`~/.claude/projects/D--A--CLAUDE-CONTROL-hub-jany*/*.jsonl`)
y del código en `origin/main`. Sirve para que una conversación nueva sepa dónde quedó cada Jefe **sin releer
conversaciones viejas**. Al terminar un trabajo en un Jefe, actualiza su sección (máximo unas líneas).

**Estado general de ramas:** todo el trabajo de los Jefes está **mergeado en `main`**. No quedan ramas de Jefes
sin mergear (las ramas de los worktrees `hub-jany-*` ya entraron por squash). Los PRs abiertos que quedan son del
taller, de landings o viejos (#22, #76, #77, #85), no de los Jefes. Excepción: #812 (robot del Hub, fondo claro) sigue abierto.

"Conversación" = primeros 8 caracteres del archivo `.jsonl` donde se trabajó más ese Jefe (carpeta `-agentes` o `hub-jany`).

---

## Pendientes que tocan a varios Jefes

- **Aviso viejo "Token incorrecto"**: sigue en ADN, 366, Agenda, Faro, Contenido, WhatsApp (y hubs.html). Temporada ya
  tiene el aviso nuevo con enlace a Hubs → 🔑 Acceso. Se ofreció cambiarlos todos al mismo texto (27 nov); no se hizo.
- **Clave aparte para los links de acceso** (30 nov, conv. `9c210ce8`): hoy los links `?k=` dependen del token maestro de
  Vercel; si cambia, se rompen todos. Propuesta: clave fija aparte en `api/storage/[key].js` + variable nueva en Vercel.
  Conviene hacerlo **antes** de dar accesos a alumnos/clientes. Esperando que Jany diga si lo preparamos.
- **Sugerencias al picar el chat** (`window.__jnSugerir` de `js/jefes-nav.js`): hechas en Faro, 366 y Temporada.
  Faltan Resultados y Agenda; Productor, Finanzas, Anuncios y Contenido tienen algo parecido, sin revisar uno por uno.
- **Respaldo de datos de clientes**: hay respaldo manual por hub desde `/hubs` (#859). El respaldo automático semanal
  no está hecho (falta decidir dónde guardar).
- **Widget "sección 2 (cuadro blanco)"** del buscador: falta que Jany diga qué página es.
- **Buscador `/buscar`** (`buscador-jefes.html`): `@` etiqueta Jefe + producto/campaña (#846, #877 en línea 30 nov).
- Vercel Hobby tiene límite de publicaciones por día. Si se pasa, lo mergeado no sale hasta ~24 h después (pasó el 25 nov).

---

## ADN del negocio — `/adn`

- **Qué hace:** cuestionario de 9 pasos que llena el brand book del hub (`<hub>:brand-book.*`). Todos los Jefes leen de aquí.
- **Funciones:** 1 Identidad · 2 Logo y Colores · 3 Voz y Tono · 4 Redes y Contenido · 5 Audiencia · 6 Catálogo (con columna
  **Código** para nombrar anuncios, #369; grupos de productos) · 7 Métricas · 8 Customer Journey · 9 Optimización. 9 combinaciones
  de letras con muestra de la marca; "Ver sección completa" en cada paso; "Copiar prompt"; guía de bienvenida.
  Prellenado para clientes: `/pre-hub`, `/adn-previo`, `/adn-previo-admin`.
- **Archivos:** `ADN.html`, `adn-previo*.html`. Sin API propia (usa `api/storage`).
- **Rama/PR:** en `main`. Últimos: estándar de marca (11 nov), código de anuncios #369. Se quitó de la lista de la barra (#874):
  ahora el icono del ADN va abajo junto a "Ocultar barra" y "?".
- **Pendiente:** cambiar el aviso "Token incorrecto" (5 lugares).

## Jefe 366 (antes "Evergreen") — `/jefe-366`

- **Qué hace:** estrategia de venta todo el año por producto: oferta, perfil de cliente, sistema y comunicación 366, con chat guiado.
- **Funciones:** cuadros por producto (Producto 366, Cliente ideal, Sistema, Comunicación) con "Confirmar y guardar (CONFIRMO JEFE)";
  chat con adjuntos (.txt de WhatsApp, capturas, varios .txt); "Generar Documento Maestro"; descargar estrategia en Word;
  "Copiar prompt para otra IA"; "Pedir revisión general"; vista dividida; metas de campaña; la tarjeta "Hablemos de…" se quitó: la
  pastilla de producto va en el mapa (en el lugar del Jefe), con su %; el paso 2 tiene el botón PROMPT para copiar un prompt a otra IA. **Memoria compartida** `api/_lib/memoria-366.js`
  (#301): ideas y guiones de Contenido leen el 366 por producto y no repiten ideas (guarda las últimas 60).
  **Sistema 366 (dic 2026, #1281–#1303):** tabla de 5 etapas (Etapa + estrategia, Qué haremos, Factor clave, Métrica; el chat da 3 bloques GUARDAR por etapa: `Tu Sistema 366`, `Factor clave 366`, `Métrica 366`); se quitó "Contexto general". **Plan de implementación:** 3 grupos (Corto 1–4 sem., Mediano 5–8, Largo 9+), manita ⠿ para arrastrar, se reordena por fecha y las fechas pasan al Jefe de Agenda (`espejarPlan366`, origen `plan366`). **Secuencia de seguimiento:** tabla de 3 columnas (Nombre de la secuencia / Qué lo activa / Lista de mensajes, primero 💬 y los demás ➕); una secuencia = UNA fila, solo títulos (los textos se desarrollan en el Jefe de WhatsApp). `parsearFilasTabla` abre fila nueva cuando se repite una etiqueta.
  **Ecosistema (dic 2026):** "Ver/Crear ecosistema" (Sistema para vender 366) abre en ventana el MISMO mapa de la sección 3 del Jefe de Anuncios (`/<hub>/jefe-anuncios?ecosistema=1&embed=1`); sin embed abre esa sección 3 directo. El mapa junta los links de `brand-book.ecosistema-web` y las secuencias de `366-sistema` con `armarEcosistema` (`js/mapa-campana.js`, idempotente, nodos con `eco`): contenido/historias/anuncios/objetivo/páginas sin datos salen claritos con "Próximamente" (`prox`); la secuencia del demo cuelga de la landing, las de compra/clientes del acceso y las demás del objetivo.
- **Archivos:** `consultor-366.html`; API `api/consultor-366.js`, `api/generar-ideas-366.js`, `api/_lib/memoria-366.js`; prompt `prompts/system-prompt-constructor-oferta-366.md`.
- **Rama/PR:** en `main` (último #1303 + el del ecosistema). Conversaciones: `e8184c4e` (agentes, la más larga), `27acbb30`.
- **Pendiente:** el Jefe de WhatsApp (`api/jefe-estrategia-whatsapp.js`, `formatearSistemas366`) todavía no lee `secuencia_seguimiento` para desarrollar los textos; probar el arrastre (manita) del Plan en navegador. Finanzas y Sugerir contenido todavía no leen la memoria 366 (el Faro sí, vía `ficha-audiencia`). La memoria del
  chat sigue siendo "últimos 4,000 caracteres"; se propuso un resumen fijo para gastar menos tokens (no hecho).

## Jefe de Anuncios — `/jefe-anuncios`

- **Qué hace:** arma campañas de Meta Ads: ideas por ángulo, piezas (guiones, copies, prompts de imagen/video) y estructura de Ads.
- **Funciones:** campañas guardadas; "Generar ideas" y detalle de seleccionadas; piezas en acordeón; "Completar campos de Meta";
  **Mapa de campaña, tarjetas tipo Jefe (dic 2026):** Campaña de contenido y Campaña de anuncios son tarjetas grandes con encabezado del Jefe, lista de piezas con miniatura + "En proceso · vie 11 dic" y botón "Trabajar con Jefe de…". Los anuncios de las 3 etapas van en UNA sola tarjeta separados por una línea (mapas viejos se juntan solos con `migrar`). El mapa pasa `estado/fecha/miniatura` de cada pieza desde `piezasParaMapa` y `onIr` navega al Jefe.
  **Mapa: piezas en ventana (dic 2026):** picar una pieza abre su ficha en ventana (Anuncios: `abrirPostModal`; Contenido: iframe del Jefe de Contenido con `?embed=1#post=<id>`, modo ventana que solo muestra el editor y avisa con postMessage `mapa-cerrar`). "+ Nuevo anuncio / post" abre la ficha vacía ya ligada al producto (`#nuevo=<producto>`) y al cerrar se conecta a la tarjeta (`host.__mapa.refrescar`). Las tarjetas grandes se agrandan con la esquina (`n.w/n.h`, doble clic = ver todo `n.todo`) y la lista se desliza.
  **Mapa: objetivo de Meta (dic 2026):** al picar la tarjeta "Objetivo de Meta Ads" se abre una ventana con los 6 objetivos y sus subobjetivos (catálogo `META_OBJ` en `js/mapa-campana.js`); se guarda `objetivo` y `sub` en el nodo.
  **Mapa: Inversión (dic 2026):** al agregar Pixel e Inversión (o picar el círculo) se abre una ventana: monto en MXN, `periodo` (por día / total) y `nivel` (por campaña / por conjunto de anuncios). La Campaña de contenido y la de anuncios sugieren "Objetivo de Meta Ads" en su "+".
  **Mapa: nodos con icono (dic 2026):** Objetivo, WhatsApp, Landing y sus páginas (pago, gracias, acceso) y los seguimientos de correo/WhatsApp se ven como en el diseño de Jany: círculo gris con icono + etiqueta lima ("Campaña de: Ventas", "Seguimiento correo"), WhatsApp/Landing con borde punteado lima, páginas en cuadro gris. El "+" grande con línea punteada va al final de cada cadena (`htmlDisco` en `js/mapa-campana.js`).
  **Mapa: Tu ecosistema completo por producto (dic 2026):** en ese mapa cada producto tiene su propio ecosistema (tarjeta de producto colgada de la raíz con SUS anuncios y SU contenido); lo revuelto de antes se reparte solo al abrir (	raerPiezasPorProducto). Las piezas llevan producto.
  **Estructura de Ads** (campaña → conjunto con Presupuesto y Mercado → anuncios, #350; arriba "+ Nueva campaña" y "Mapa de campaña",
  abajo las campañas creadas en cajas grises; ya no hay pestaña "Lista de campañas"); en el Mapa, la tarjeta del producto
  ofrece "+" para contenido, anuncios (de cualquier etapa), Landing page, WhatsApp, correo, Pixel y Método de pago; el título que se edita en la campaña se guarda en la pieza original (Anuncios o Contenido); nombres de anuncio
  `C1JT_001_ A_ Idea` (código del ADN + T/3 + consecutivo + etapa, #369, se renombran solos al abrir); "Mi estilo" para prompts;
  **Copy por red (dic 2026):** en "Copy para publicar" hay un bloque con un texto para Instagram, TikTok y Facebook (según las redes marcadas)
  y el caption de WhatsApp, cada uno con 📋 Copiar. "Crear copy por red" lo escribe la IA (tipo `copy_redes` en `api/generar-anuncios.js`)
  y solo trabaja al pulsar el botón; los campos son `copy_ig`, `copy_tt`, `copy_fb` y `caption_whatsapp`.
  tarjetas "Todas las publicaciones" con previa del video aunque no haya miniatura (#530); pieza elegida del Productor IA en negro;
  tutorial de 3 fases y chat flotante (globito); links de trabajo (Business Manager) que no se borran.
- **Archivos:** `jefe-anuncios.html`; API `api/generar-anuncios.js`.
- **Rama/PR:** en `main` (#530 del 18 nov; marca de IA #826 del 25 nov). Conversación: `c2c134e7` (agentes).
- **Reglas de calidad** (PR #1094, en línea 9 dic): detalle, piezas y chat cargan `prompts/reglas-calidad-contenido.md` (texto que suena a persona, carruseles, imágenes).
- **Pendiente:** ninguno abierto en la conversación. Revisar si tiene sugerencias al picar el chat.
- **Logo o @ (dic 2026):** bloque abajo del creador de piezas (`js/marca-logo.js`); en la pieza de imagen queda escrito en el prompt para el Jefe de Diseño.

## Jefe de Contenido — `/jefe-contenido`

- **Qué hace:** planea y escribe contenido orgánico (posts e historias) con banco de ideas y guiones.
- **Funciones:** banco de ideas con tabla de ángulos; "Ideas para hoy" (3 al día, "Otras 3"); generar ángulos e ideas; posts e historias
  con estados (en proceso, programado, atrasado) y calendario; guion etiquetado (gancho, guion, caption, notas); "Copy para publicar"
  sin la pregunta final del chat (#382); `@` para etiquetar producto/campaña/Jefe; recibe posts del Faro; botón a Jefe Productor IA;
  material final/para editar; links de trabajo (carpeta de Drive); barra con `<<` y filtro de producto. **✨ Producir** (#879): en el
  editor del post se elige Cuadrada / Portada reel / Historia / Carrusel (2–6 láminas) y la imagen se crea ahí con la idea del post
  (ajuste y foto de referencia opcionales); "Usar como miniatura". Mismo generador que el Productor (`api/consultor-financiero.js`).
- **Nombre del post (dic 2026):** el código (`Cc_VIS_p_12`) va en la franja verde de arriba del editor y junto a "Reel" en las tarjetas; ya no hay caja "Nombre del post". Al guardar un archivo en Drive el nombre es código + "_ " + título (`nombreArchivoPost`).
- **Arrastrar con el dedo (dic 2026):** `js/arrastre-tactil.js` hace que las tarjetas `draggable="true"` (tablero, calendario, basura)
  se puedan mover en el celular: dedo quieto ~0.35 s y se arrastra. También cargado en Anuncios y Productor para cuando tengan tarjetas arrastrables.
  #880 y #881 (en línea, 30 nov): la medida exacta va con `IMGGEN_MODEL_MEDIDA` (gpt-image-2; chatgpt-image-latest solo da
  medidas fijas) y si llega otra proporción la imagen entra completa con orilla difuminada (no se corta el texto). Medida exacta 1088×1360 / 1088×1920 para no cortar el texto, muestra de las letras del ADN como imagen
  «letras» y carrusel con receta de láminas (portada, solo texto, dato, persona, producto recortado, cierre).
- **Archivos:** `jefe-contenido-v2.html`, `selector-historias-contenido.html`, `js/formatos-imagen.js` (tamaños, compartido con Productor); API `api/generar-guion-organico.js`, `api/sugerir-contenido.js`.
- **Rama/PR:** en `main` (#382 del 11 nov; marca de IA #826). Producir: PR #879 (`feat/producir-imagenes`, worktree `hub-jany-producir`), sin mergear. Conversación: `6b850b4d` (agentes).
- **Publicar** (PR #960, 3 dic, sin mergear): botón lima en la vista previa del post → Facebook / Instagram (Post, Reel, Historia →
  Meta Business Suite) o TikTok (TikTok Studio); copia el copy y abre la red. Google Fotos con portada (`api/check-link.js?gfotos=`).
  Logo grande quieto; solo se mueve mientras la IA piensa (`body.jn-pensando`). Aviso fijo + "Reconectar" si se pierde el permiso de guardar.
- **Reglas de calidad** (PR #1094, en línea 9 dic): guion, chat y prompts de imagen cargan `prompts/reglas-calidad-contenido.md`
  (A texto humano, B carruseles con 5 estructuras y guion lámina por lámina, C imágenes). Láminas del generador más fuertes en `api/consultor-financiero.js`.
- **Pendiente:** posts viejos con la pregunta pegada en el copy hay que limpiarlos a mano. `sugerir-contenido.js` no lee la memoria 366.
  Que el Jefe escuche el audio de los videos (paso 2: Gemini, falta `GEMINI_API_KEY` en Vercel).
- **Imágenes y videos en el chat** (#1099 en línea 10 dic; videos PR `feat/contenido-video-chat`): se arrastran, pegan o se usa el clip.
  Un video se vuelve 4 fotos (`fotogramasDeVideo`) que ve Claude; el archivo no se guarda. Al usar la respuesta en un post se ofrece
  subirlo al Drive del cliente (`js/nube-drive.js`, carpeta Hub de Jefes / Contenido). PR `feat/contenido-video-al-post`: con
  "Usar en Contenido" se sube solo y queda en `linkFinal` (listo para publicar); Publicar lo comparte en el celular o lo baja en la compu
  (archivo en memoria o `JHNube.bajarBlob` desde Drive).
- **Video en el post y Publicar** (#1103–#1121, en línea 10 dic): la imagen/video del chat se busca en toda la plática; en el editor se
  arrastra un video o "📎 Subir video" (en celular el botón pide solo video o solo foto según el formato, porque Android con ambos enseña
  solo fotos) → vista previa, miniatura y Drive (si el permiso venció pide clic "Guardar en mi Drive"). Drive recuerda permiso ~1 h y la
  cuenta (`login_hint`) en localStorage. Publicar va en el pie con Cancelar/Guardar. Celular: al abrir el post el video se precarga de
  Drive (`precargarVideoParaPublicar`) y Publicar abre Compartir del teléfono con el video (puntitos mientras carga). Instagram/TikTok
  no toman el texto: queda en el portapapeles. La miniatura con ▶ no es el video: si Material dice "Todavía no hay material", no hay video.
- **Copy y panel de diseño** (#1123, en línea 10 dic): bajo "Copy para Publicar" hay botones "Generar copy para redes / para WhatsApp"
  (`api/sugerir-contenido.js` modo `copy`; la marca se lee del ADN: identidad, tono, redes). Panel "Te conecto con el Jefe de Diseño con
  IA": Imágenes, Video, Carrusel (productor en carrusel), Guion de video. Notas vive dentro de Más opciones.
- **Folio del post** (#1125, en línea 10 dic): al elegir producto el post recibe `folio` = `Cc_<CÓDIGO marca>_<p|h>_<NN>`
  (`asignarFolioPost`, contador `siguienteNumeroCc`); no cambia si cambia el producto. Lo que se sube a Drive desde el post usa ese nombre.
- **Carrusel en 3 tamaños** (#1127, en línea 10 dic): en Producir → Carrusel se elige Cuadrado 1:1, Oficial 4:5 (default) o Historias 9:16
  (`FORMAS_CARRUSEL`; se manda `forma` a `api/consultor-financiero.js`). También en el Jefe de Diseño con IA (ver su sección).
- **Vista previa limpia** (#1128, en línea 10 dic): post completo (`ajustarTelefonoPreview`), logo del ADN en el círculo, carrusel
  deslizable (láminas solo en la sesión, `editorCtx.laminas`), folio como etiqueta arriba del título (las imágenes se descargan con él),
  botones de copy en blanco tras el primero (`copyIA`), prompt oculto hasta pedirlo, Cancelar/Guardar junto a Publicar.
- **Copy editable en la vista previa** (#1131): tocar el copy de la tarjeta lo edita (contenteditable, se refleja en el cuadro);
  el copy toma hasta la mitad del alto y la imagen el resto. Post sin título toma la 1a línea del copy (#1130).
- **Tablero** (#1132): En proceso/Programado/Publicados con `wcardTira` (vista completa); Ideas con `wcardIdea` (chiquita);
  idea con miniatura/material pasa a En proceso al guardar; arrastrar tarjetas entre etapas (solo mouse). Pendiente: láminas del carrusel en Drive para verlas en la tarjeta.
- **Sin tira de Próximos posts/historias** (#1133): `#widget-host` oculto; el tablero abre solo en 'ambos' al cargar (sin scroll).
- **Herramientas en IDEAS** (#1134): `#agent-tabs` y `#tools-host` se meten en la sección IDEAS del tablero en cada `render()`
  (refs `AGENT_TABS_EL`/`TOOLS_HOST_EL`). Botones: Ideas con IA (5 ganchos a pedido, Desarrollar/Retroalimentar; ya no se arman solas),
  IA para <producto> (366), Usa este gancho… (banco), IA por ángulos. La sección suelta "Ideas para hoy" quedó oculta.
- **Sin franja de links arriba** (#1136): `pintarIconos()` ya no pinta `#cx-icons` (se asomaba vacío al abrir); carpeta, Business Manager
  e Inspiración viven solo en "Links de trabajo" de la barra de la izquierda (`js/jefes-nav.js`).
- **Material de referencia (dic 2026):** lo que se sube como material del post (imagen, o 3 cuadros del video) se guarda con el post (`refImgs`, JPEG reducido) y «Crear prompt» lo usa como material real cuando la caja del medio está vacía (`refGuardado` → `api/generar-guion-organico.js`). Hacer video (texto) aún no lo usa.
- **Hacer video (dic 2026):** el aviso de cobro es un cuadro verde centrado con monito (no el aviso del navegador); mientras se genera sale el robotito «Tu Jefe está trabajando» (`window.__jnPensando`). Al Higgsfield va solo el texto útil (sin links, hashtags ni «Video en Drive»). Bloqueo por moderación = no se cobra.
- **Pendientes (solo si Jany los pide):** guardar las láminas del carrusel en Drive (hoy solo viven en la sesión) para verlas en el tablero;
  arrastrar tarjetas entre etapas en celular (hoy solo con mouse).
- **Cómo probar en local:** `.claude/launch.json` → "video-chat-wt" apunta a la carpeta del worktree en turno (cámbiala antes de
  `preview_start`). Los datos reales se pueden ver solo leyendo en agentes.jefeshub.com (`state.contenido`); en local no hay API.
- **Logo o @ (dic 2026):** bloque abajo de «Más opciones» en el editor del post (`js/marca-logo.js`); se manda como `marca` a `api/consultor-financiero.js` en «Imágenes con IA».

## Jefe Productor IA — `/jefe-produccion-video`

- **Qué hace:** convierte la idea de un post en guion de grabación, checklist de edición e imágenes con IA.
- **Funciones:** pestañas Guion / Grabación / Edición; "Próximos posts" (toma los de Contenido); tipos de grabación que funcionan;
  checklist antes de grabar y de edición con apps de IA (logos oficiales); **crear imagen** con colores y logo de la marca, en 4 formatos
  (#879: Cuadrada 1080×1080, Portada reel 1080×1920, Historia 1080×1920, Carrusel 1080×1350 por láminas); modo **"Dejar mi foto tal cual"** y
  modo "que la IA la reimagine" (#349); "Usar en el post" / "Guardar en el post"; marca "Hecho con IA" (#826); chat oculto hasta picarle.
- **Carrusel a Drive (dic 2026):** botón "Guardar las N láminas en mi Drive" (suelto) y "☁ Guardar todas en Drive" (desde un post):
  carpeta `Cc_…_carrusel` dentro de Contenido o Creaciones IA sin usar, con `Cc_…_L1.png`, `_L2`… (`guardarLaminasEnDrive`).
- **Paso 2 (PR #882):** al tocar la barrita en Crear imagen, la pantalla baja sola al paso 2.
- **Diseño nuevo (PRs #884, #886 y el de esta rama):** al abrir solo se ve la caja; al tocarla se despliegan dos columnas: (1) ¿Qué quieres crear? Imagen/Video, Formato (Post, Carrusel, Historia, Portada), **Estilo creativo** (27 estilos de `js/estilos-imagen.js`, tal cual), Cantidad 1/2/4, **Referencias** (hasta 3, arrastrar o clic); (2) Ejemplos de formatos con fotos de producto que sube la persona (por hub) y Tips del Jefe Creativo.
- **Dos cajitas + logo/@ (dic 2026):** 1ª cajita = **Material de referencia** (solo para imitar composición y diseño; no todo sale, se adapta a la marca; se guarda en la carpeta «Referencias de estilo» del Drive). 2ª cajita = **Material para la publicación** (hasta 3 imágenes que SÍ salen, se mandan como `material` y se guardan en «Mis referencias»). Casilla **Agregar logotipo o @**: logo del ADN o el @ escrito como texto (se manda `marca: {modo, texto, posicion}`), siempre centrado abajo o arriba con margen (en historias respeta las franjas que tapa la app). Se quitó el «Material extra» de un post.
- **Memoria de diseños (dic 2026):** al aprobar (✓) o pedir cambios con comentario (✕), el navegador guarda en `<hub>:productor-memoria` (máx. 40, solo texto: pedido, estilo, formato, nota). `api/consultor-financiero.js` (`textoMemoriaDiseno`) lo lee y lo suma al prompt de imagen como «lo que la marca ya dejó claro». Aviso «Tu Jefe recuerda N decisiones» y botón «Borrar lo aprendido». Pendiente si Jany lo pide: guardar las imágenes aprobadas como referencias de estilo en el Drive.
- **Selector y nombres (dic 2026):** botón «Elegir de mis archivos» en cada cajita (lista las fotos de «Referencias de estilo» / «Mis referencias» del Drive, sin subirlas otra vez). Al guardar no se duplica (mismo nombre o peso). El material nuevo pide **nombre clave** y **cuándo usarla** (índice `<hub>:productor-material`); si la persona no pone material, el Jefe busca en ese índice por palabras del pedido y usa hasta 2 (avisa cuáles). Pendiente: memoria de lo que se aprueba/rechaza (hoy `retrosPropuestas` solo dura la sesión).
- **Banco de referencias (PR #883):** cada hub sube una vez hasta 6 imágenes de tipo y estilo (storage `<hub>:productor-banco`); se mandan las primeras 3. **Material extra de la publicación:** una imagen + texto con qué hacer con ella (solo imagen).
- **Video con Gemini:** listo en el servidor (agente `diseno-video`), desactivado hasta poner `GEMINI_API_KEY` y `GEMINI_VIDEO_MODEL`. Ver `docs/PRODUCTOR-VIDEO-Y-TOKENS.md`.
- **Investigación de videos y ahorro de tokens (1 dic 2026):** `docs/PRODUCTOR-VIDEO-Y-TOKENS.md`.
- **Pasos y resultado (17 dic 2026):** la caja baja al **paso 2** («¿Qué quieres crear?», debajo de Imagen/Video) al abrir las opciones; Formato pasa a **3**. Abajo: botones GALERÍA, APPS y CHECKLIST (el de checklist incluye «Nada más poderoso como verte en cámara»), con Tips al lado. Cada imagen generada trae **💾 Guardar** (Material crudo, Jefe de Anuncios o Jefe de Contenido, en Drive; Contenido usa el código Cc_) y **💬 Retroalimentación** (suma los cambios, usa la imagen como referencia y genera otra propuesta). Pendiente: que Contenido abra directo la publicación; la vista previa de la columna derecha.
- **Archivos:** `consultor-produccion-video.html`, `js/estilos-imagen.js`; las imágenes van por `api/consultor-financiero.js` (OpenAI; video: Gemini).
- **Pendiente:** filtros y control de tokens (después); probar en línea con la IA real; claves en Vercel cuando se enciende el video; confirmar el modelo de video activo; el catálogo de estilos excluye el `00-superprompt` (es un guion de preguntas para chat).
- **Carrusel en 3 tamaños** (11 dic): al elegir Carrusel salen Cuadrado 1:1 / Oficial carrusel 4:5 (default) / Historias 9:16
  (`FORMAS_CARRUSEL`, `formaSuelto` en el generador y `st.forma` en «crear imagen» del post); se manda `forma` a `api/consultor-financiero.js`
  y la imagen se recorta con `FI.ajustar` al tamaño elegido.
- **Logo o @ de la marca (dic 2026):** la elección (qué logo de los de tu ADN, o tu @ en texto, y si va abajo o arriba) está en `js/marca-logo.js`, compartido con Contenido y Anuncios. Se guarda por hub en el navegador (`<hub>:marca-logo-pref`). El logo sale del ADN (`brand-book.visual.logos`).

## Jefe de WhatsApp y Ventas — `/jefe-whatsapp`

- **Qué hace:** manual de respuestas de WhatsApp por etapa del cliente y consejero de qué contestar.
- **Funciones:** "Generar Estrategia de WhatsApp" y "Actualizar Estrategia con IA"; etapas (Primer contacto–Frío, Presentación–Interés,
  Calificación–Tibio, Objeciones, Cierre–Ardiendo, Seguimiento, Reactivación); Banco de Conversaciones; Preguntas sin respuesta;
  pegar lo que dijo el cliente (o captura) y el Jefe aconseja; auditoría de objeciones; contexto de 366 y Temporada; `@` para etiquetar
  producto, campaña o Jefe (#801); widget del buscador con `@` de producto (#877, 30 nov). Versión Rancho Seco aparte.
- **Archivos:** `jefe-conversion-ventas.html`, `jefe-conversion-ventas-rancho-seco.html`; API `api/jefe-conversion.js`,
  `api/jefe-estrategia-whatsapp.js`.
- **Rama/PR:** en `main` (#801 del 25 nov, #877 del 30 nov). Conversaciones: `34017261`, `611f43b1` (agentes).
- **Pendiente:** cambiar "Token incorrecto". Probar el `@` con la IA real.

## Jefe del Faro (antes Radar) — `/jefe-radar`

- **Qué hace:** investiga mercado, competencia y referentes, y propone ideas de contenido.
- **Funciones:** tus referentes y cuentas por plataforma; subir capturas / pegar texto / lectura automática; "Investigar en la web";
  diagnóstico y análisis general; tendencias; "Dame 10 ideas accionables"; **Idea del día** con robot dentro de la tarjeta, post armado
  en formato Contenido, revisar/corregir/confirmar y botón "Trabajar con el Jefe de Contenido" (#499); desde dic 2026 ya **no se genera sola al
  abrir**: sale con el botón "Generar la idea de hoy" (igual que Ideas con IA en Contenido); **Ficha de audiencia**
  (ADN + Temporada + 366 resumidos, `api/_lib/ficha-audiencia.js`); brief de estilo para Contenido y Anuncios; "Mis números"; historial.
  Reglas en `docs/reglas-consultor-radar.md`.
- **Archivos:** `consultor-radar-mercado.html`, `js/idea-dia-hub.js`; API `api/consultor-radar.js`.
- **Rama/PR:** en `main` (#499 del 18 nov, Faro en blanco #820). Conversación: `1fcee2d0` (agentes).
- **Pendiente:** análisis de perfiles con herramienta externa (ScrapeCreators) se platicó, con costo; no se activó. Probar el salto real a
  Contenido con la IA. Cambiar "Token incorrecto".

## Jefe de Finanzas — `/jefe-financiero`

- **Qué hace:** consejero financiero de marketing: costos, márgenes, lectura de resultados y simulador.
- **Funciones:** chat tipo Google (solo la caja; se abre al picar/escribir, "Ocultar ▴", #261/#340) con memoria y seguimiento;
  módulos 1 Situación actual · 2 Costos y margen · 3 366 Día 2 · 4 Lectura de resultados · 5 Simulador 366; por producto (filtro con ✓
  verde si el producto tiene 366 completo o campaña, #275); buscador con sugerencias.
- **Archivos:** `consultor-financiero.html`; API `api/consultor-financiero.js` (también genera imágenes del Productor).
- **Rama/PR:** en `main` (#340 del 1 nov). Conversaciones: `aa82fee0`, `6b850b4d` (agentes).
- **Pendiente:** no lee la memoria 366 compartida. Revisar sugerencias al picar el chat.
- Ojo: "Finanzas → Casa Jany" es otra página personal (`x/casa.html`), no es este Jefe.

## Jefe de Resultados — `/jefe-cierre` (+ Meta Ads en `/jefe-optimizacion`)

- **Qué hace:** diagnostica por qué no se cierran ventas, según el canal, y analiza reportes de Meta Ads.
- **Funciones (cierre):** "¿Por qué canal cierras?" (WhatsApp/Mensajes, Tienda Online/Landing, Cita/Llamada/Evento, Meta Ads);
  diagnóstico numérico; auditar mi evento / analizar evento de referencia; filtro de producto/campaña arriba y `@` para etiquetar
  producto, campaña o 7 Jefes (lee lo guardado en ese Jefe, #368); hacer landing con contexto.
- **Funciones (Meta Ads):** subir CSV y "Analizar con IA" (dashboard en HTML); instrucciones de columnas y prompt para Claude/extensión con
  el link del Administrador de Anuncios; tutorial imprimible; historial de reportes; resumen exprés, radiografía en 6 pasos, plan de escalamiento.
- **Archivos:** `consultor-cierre.html`, `consultor-optimizacion.html`, `js/meta-tablero.js`; API `api/consultor-cierre.js`.
- **Rama/PR:** en `main` (#368 del 24 nov). Conversaciones: `34017261`, `9c210ce8`, `c847c545`, `f03da7c7` (agentes).
- **Mapa de campaña → WhatsApp (dic 2026):** en la ventana de WhatsApp, WhatsApp de seguimiento y Campaña de WhatsApp, el botón **Pedir sugerencia al Jefe de WhatsApp y Ventas** guarda el mapa y manda a `/jefe-whatsapp?sugerir=mapa` (datos por `sessionStorage` `jh-sugerir-wa`: producto, objetivo, link de la landing y **dónde está el paso en la cadena**: tras landing, pago, gracias, acceso o chat). El Jefe pone el filtro en ese producto y contesta solo en su chat (`/api/jefe-conversion`).
- **Mapa: tarjeta de Historias (dic 2026):** las historias ya no van dentro de la tarjeta de contenido; tienen su propia tarjeta `historias` (**JEFE DE CONTENIDO · HISTORIAS**, etiqueta HIST, ids `h-<id>`) con `+ Campaña de historias` y `+ Nueva historia` (ventana del Jefe de Contenido con `#nueva-historia=<producto>`). Las historias que ya estaban conectadas en contenido pasan solas a la nueva tarjeta al `Traer lo que ya hicimos`.
- **Mapa: barra nueva (13 dic 2026):** quedan 3 botones. `+ Nuevo Ecosistema` (ventana para elegir un producto del Jefe 366 o del Jefe de Temporada y abrir su mapa), `Traer lo que ya hicimos` (ventana con lo que existe en los otros Jefes y aún no está en el mapa: se elige qué y en qué tarjeta acomodarlo) y `Acomodar` (`alinear()`: ordena columnas y quita encimados SIN cambiar quién cuelga de quién ni el orden). Se quitaron `+ Campaña de contenido/historias/anuncios` (las tarjetas se crean con el `+` de cada tarjeta o con Traer).
- **Mapa de campaña → Resultados (dic 2026):** en la ventana de Landing / Página de pago / Gracias / Acceso, el botón **Analizar con Jefe de Resultados** guarda el mapa y manda a `/jefe-cierre?ruta=tienda&analizar=mapa`; los datos (link, fase, producto, objetivo Meta) van por `sessionStorage` (`jh-analizar-mapa`), no en la URL. Además del link, el mensaje trae los pasos del mapa y un resumen de los anuncios y el contenido de ese producto (el Jefe revisa si la página cumple lo que prometen y si la cadena tiene huecos). Resultados abre Tienda online / Landing, pone el filtro en ese producto y manda solo el mensaje con modo `audit-tienda` (lee el link con web_fetch).
- **Pendiente:** no tiene sugerencias al picar el chat. Afinar cómo resume lo de Contenido, Anuncios y Faro al etiquetarlos.

## Jefe de Temporada — `/jefe-temporada`

- **Qué hace:** arma campañas de temporada (Buen Fin, Navidad…) de principio a fin.
- **Funciones:** crear/duplicar/eliminar campaña; módulos Definición, Producto, Perfil de cliente de campaña, Metas/fechas/leads
  necesarios, Estrategia de comunicación, Estrategia de base de datos, Esqueleto de ads, Precampaña, Postcampaña, Calendario final;
  "Guardar (CONFIRMO JEFE)"; Documento Maestro; "Revisar qué falta"; "Recuperar lo ya confirmado"; vista dividida (esquina derecha);
  "Lo que viene" con días que faltan; aviso de guardado sin permiso con enlace a Hubs → 🔑 Acceso (29 nov). Otros Jefes leen las
  campañas vía `api/_lib/campana-temporada.js`.
- **Etiqueta @ de producto:** en el chat, escribir `@` lista los productos; al enviar, la página calcula qué partes del 366 le faltan
  (`js/jefes-foco.js` → `faltan366De`) y el Jefe lo responde (`api/consultor-366.js` → `temporadaFormatearEtiquetas366`). Sin cambios en el documento.
- **Archivos:** `jefe-temporada.html`; sin API propia (usa `api/storage` y el `_lib`).
- **Rama/PR:** en `main` (29 nov, directo desde conversación `9c210ce8`).
- **Pendiente:** botones "Copiar" por campo en el Documento Maestro y unificar las fechas de la campaña (dicho el 24 nov, sin confirmar
  que se hizo). En el dispositivo de Jany falta abrir su link de acceso para poder guardar.

## Jefe de Agenda — `/jefe-agenda`

- **Qué hace:** calendario de producción: qué toca hoy y la secuencia de cada campaña.
- **Botón + (dic 2026):** junto a "+ Nueva temporada" hay un "+" con 5 caminos: Nuevo post (ventana del Jefe de Contenido, `#nuevo=`),
  Nueva campaña (Jefe de Temporada con `?nueva=1`), Crear sitio web (texto listo para mandarle al Jefe del Faro), Diseñar mi campaña
  (elige producto, copia el contenido y abre el Jefe de Diseño con IA) y Revisar resultados (Jefe de Resultados).
- **Arrastrar tareas (dic 2026):** en el calendario, una tarea de Contenido, Anuncios o Temporada se arrastra a otro día (con mouse): la fecha
  cambia en la Agenda y se actualiza en su origen (`moverEvento` en `consultor-agenda.html`). Las etapas de campaña ya se movían así. En celular se mantiene el dedo un momento sobre la tarea (o la etapa) y se arrastra (`arrastreTactil`).
- **Funciones:** temporadas del mes (nueva/borrar); "Qué toca hoy" como checklist y "Pendientes de hoy" con atrasados; hoy en color;
  secuencia de etapas (Define, Estrategia, Graba, Edita, WhatsApp, Arma campaña, Arranque, Revisa, Optimiza) donde si se atrasa una se
  recorren las siguientes; **línea de tiempo con círculos**: los días se editan solo al tocar una etapa (#365); alargar/acortar un día;
  "Tu contenido esta semana" (en el buscador).
- **Miniaturas y publicar desde la Agenda** (PR `feat/agenda-miniaturas-hoy`, sin mergear): cada post/historia del día sale como
  miniatura (imagen del Jefe de Contenido, color por estado); al tocarla se abre vista previa con gancho, texto, copiar texto,
  descargar imagen, marcar publicado y guardar. Guardar escribe en el Jefe de Contenido (`agente-contenido`) y en el espejo de la Agenda.
- **Pendientes de hoy:** campaña en curso con "Ver cómo va" (Jefe de Resultados); post de hoy como "Hacer la publicación de hoy";
  bloque "Lo que viene" (mañana y en 2 días); "Se quedaron atrás" como antes.
- **Archivos:** `consultor-agenda.html`, `js/agenda-proceso.js`.
- **Pendiente:** el texto editado no llega solo a Jefe de Temporada ni a Anuncios (no guardan el texto del post). Si Jefe de Contenido
  está abierto al guardar desde la Agenda, puede pisar el cambio (guarda todo su estado). "Según el 366" no se leyó directo.
- **Rama/PR:** en `main` (#359 y #365, 2 nov). Conversación: `3d46c475` (agentes).
- **Pendiente:** no tiene sugerencias al picar el chat. Cambiar "Token incorrecto".

## Jefe de Herramientas — `/herramientas`

- **Qué hace:** catálogo de apps de diseño/IA recomendadas, editable.
- **Funciones:** vista en tarjetas o íconos; secciones; "+" para agregar app; clic derecho (o mantener presionado) para editar; subir o
  pegar logo propio (se recorta a 128 px y se guarda con la app); restaurar lista original.
- **Archivos:** `jefe-herramientas.html`.
- **Rama/PR:** en `main` (1 nov). Conversación: `880caeb5` (hub-jany).
- **Pendiente:** ninguno abierto.

## Jefe de Prospección — `/jefe-prospeccion` (solo hub de Jany)

- **Qué hace:** genera mensajes de primer contacto por WhatsApp para negocios locales levantados en campo.
- **Funciones:** listas de leads; agregar a mano o cargar `.csv` arrastrando (con vista previa de columnas: nombre, teléfono, giro,
  potencial, motivo); potencial Alto/Medio/Bajo; "Generar mensajes pendientes"; checklist por etapa con palomita y fecha (#829).
- **Archivos:** `jefe-prospeccion.html`.
- **Rama/PR:** en `main` (#829 del 25 nov). Conversación: `3a7b22d0` (agentes).
- **Pendiente:** decidir cómo dar seguimiento a quien contesta por WhatsApp (manual, exportar chat, CRM o API). Probar con la lista real.
  Evaluar **Treg** (treg.to) para conseguir prospectos: se propuso prueba chica con el $1 gratis, sin tocar el hub; falta saber si da
  celulares/WhatsApp en México. Esperando decisión de Jany.
