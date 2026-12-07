# Taller "Tu Primer Asistente con IA" — estado, decisiones y pendientes

Taller: **3 de diciembre de 2026, 11:00** (hora del centro de México). Actualizado: 2026-12-07.

Este documento es el respaldo del trabajo hecho en el chat. Con esto se puede retomar en una conversación nueva sin perder nada.

## Dónde vive cada cosa

- **Guía del alumno y del ponente:** `guia-taller-ia.html` → `jefeshub.com/guia-taller-ia.html`
  - Vista de ponente: `?vista=ponente` (panel del ponente, candados, cuadros de la clase en vivo).
  - Pestaña "Clase en vivo": la reunión de Zoom y la presentación (o el ejercicio) en dos cuadros. Ocupa todo el ancho de la pantalla.
  - Portada: el botón "¡IMPORTANTE LLENAR ANTES DEL TALLER!" y las tarjetas verdes llevan a El Pre, sección 1, etapa 1.
- **Plataforma (brief, presentación, control, resultados):** `taller-app/index.html` → `jefeshub.com/taller-app/`
  - Brief: `jefeshub.com/brief.html` (embebe `taller-app/?embed=prepara`). **No pide correo**: las respuestas se guardan en el navegador de cada persona.
- **Zoom:** `taller-app/zoom.html` (cliente embebido). La firma sale del caso `zoom-firma` en `api/storage/[key].js`.
- **Configuración pública:** `taller-app/config.js` (URL de Supabase, clave publicable, número y clave de la reunión). **Nunca** la secret key.
- **SQL de Supabase:** `taller-app/supabase/01` a `21`. Están corridos en el proyecto `hub-enexpansion` (ref `wyiqigrzcipywvijtchg`), incluido el 21 (`estado_clase`).

## Qué está hecho y en línea

- **Portada:** cuenta regresiva; se quitó la tarjeta de progreso; las tres tarjetas verdes (botón de importante, "01 Brief previo" y "El Pre") llevan a El Pre etapa 1; la tarjeta de El Pre dice "Te toma 10 minutos".
- **Módulos bloqueados** antes de la clase (solo PRE visible). Botón "Encender todos" en Control.
- **El Pre:**
  - Solo "⏱ Te toma 10 minutos" (se quitaron etapas y prompts). Título "Te dejo el paso a paso 👇".
  - Etapa 1 "Llena el brief antes de la clase": un solo botón, **HAZ CLICK AQUI Y LLENA TU BRIEF**. Al abrirlo, el formulario queda a la vista y el botón se oculta.
  - Etapa 2 "Bienvenido a la plataforma": botón "Ver guía de la plataforma" con la explicación (barra lateral, clases punto a punto, clase en vivo, soporte por chat).
  - Pasos de ChatGPT y Gemini: "Activa tu cuenta de…". El de ChatGPT sugiere el plan básico si no deja crear imágenes.
  - Etapa 6: "Guarda la guía en tu celular", con instrucciones para iPhone y Android.
  - Lista "Ten esto a la mano": agua, brief al 100 %, acceso rápido a la página, ChatGPT y Gemini con plan básico, mentalidad, buen internet, logotipo en el brief, fotos del producto.
  - Quitó la barra de progreso del brief: en la portada de El Pre sale el **% grande** (ahí irá el video de entrada).
- **Brief:** Bloque A con una sola pregunta ("Haz una descripción breve de a qué te dedicas"); redes separadas (Facebook, Instagram, TikTok, WhatsApp); sin correo.
- **Clase en vivo, vista de ponente:**
  - Panel con los números PRE y 01–10 con candado. Cada número muestra sus actividades; solo las marcadas como actividad tienen botón **Abrir / Cerrar** (▶ / ❚❚). Los demás pasos solo aparecen con su nombre.
  - Cerrar la clase: círculo gris con candado (abrir sigue en verde).
  - Control de los dos cuadros con íconos (presentación, mi cara, ejercicio, nada).
  - El texto de bienvenida: "Me encanta que estés aquí. Vamos a poner atención e intención…".
  - La vista de ponente sin el formulario de correo.
- **Alumno en la guía:** no muestra el panel del ponente, aunque el navegador tenga sesión de ponente.
- **Estado compartido:** la tabla `estado_clase` existe en Supabase. Candados y cuadros se guardan en la nube y se actualizan en tiempo real. Solo escribe quien tenga sesión de ponente.
- **Zoom:** la reunión y la clase en vivo funcionan; el ID personal y la clave están en `config.js`.
- **Documento "Mejoras Taller IA":** casi todas las correcciones están en línea (ver lista de pendientes para las que faltan).

## Zoom (reunión de prueba y clase)

- App de Zoom: **General app 255**, con Meeting SDK activado. Está en modo *Development*.
- Variables en Vercel (proyecto `hub-jany`): `ZOOM_SDK_KEY` y `ZOOM_SDK_SECRET`. Nunca en el código.
- Reunión: **ID personal 621 533 1135**. No cambia nunca. La cuenta exige clave de acceso. El link de invitación ya trae la clave adentro.
- Sala de espera: **apagada** para las pruebas. Para la clase del 3 de diciembre hay que decidir si se vuelve a activar.
- Plan Básico: las reuniones con 3 o más personas se cortan a los **40 minutos**. Para la clase completa hace falta un plan de pago (Zoom Workplace Pro). Conviene contratarlo unos días antes del 3 de diciembre.
- Participantes: no instalan nada, entran desde el navegador. Pueden hablar si el anfitrión no los silencia al entrar.

## Supabase

- Proyecto: `hub-enexpansion` (plan gratis). El plan gratis permite 2 proyectos activos en la organización. Optica One es de otro cliente y no se toca.
- Los proyectos gratis se pausan después de una semana sin actividad. Revisar antes de la clase.
- URL pública: `https://wyiqigrzcipywvijtchg.supabase.co` (está en `config.js`).
- Verificar que la tabla existe: consulta `select count(*) from public.estado_clase;` en el SQL Editor.

## Lo que falta

1. **Entrar como ponente** en `jefeshub.com/taller-app/` con tu correo. Sin sesión de ponente, los candados y los cuadros no se guardan para los alumnos.
2. **Lista de invitados** (tabla `invitados`): el correo del ponente con rol `ponente`, y los correos de quienes van a probar, con rol `alumno`. Hay que pasar los correos y se arma el SQL para que lo corra Jany en el SQL Editor.
3. **Marcar qué pasos de las otras clases son actividades** (`actividad: true` en la guía), para que tengan el botón Abrir / Cerrar.
4. **Unir cada etapa de la guía con su actividad real del Panel** (las dinámicas que se responden de verdad).
5. **Ver los avances del brief en la nube:** hoy el brief se guarda en el navegador de cada persona, así que el ponente no ve inscritos ni completados.
6. **Texto "Consigue tu equipo de 10 Jefes":** no encontrado. Falta saber en qué pantalla va.
7. **Dudas de Jany:** landings con cuenta regresiva (12 h y 48 h), mapas de calor, sección por usuario.
8. **Zoom:** que el anfitrión pueda iniciar la reunión desde la página (hoy se inicia desde la app de Zoom o zoom.us). Decidir si se vuelve a activar la sala de espera para la clase.
9. **Pago del plan de Zoom** (40 minutos): decidir la fecha; no pagar antes de tiempo.
10. **Video de entrada** en la portada de El Pre (el espacio ya está; falta grabarlo).
11. **Liberar espacio en C:**: pendiente general.

## Brief por cuenta y respuestas en el panel (2026-12-01)

- El brief **pide entrar** (correo y contraseña) también en `brief.html`: se guarda en la cuenta (tabla `respuestas`, actividad `prework`), así que celular y computadora ven lo mismo.
- Mientras escribe, se guarda solo en la nube 2 s después de dejar de escribir (el bloque se marca listo solo con su botón). El borrador local se usa solo si es más nuevo que lo de la nube.
- Quien lo llenó antes sin cuenta: al entrar **en ese mismo equipo**, lo escrito se sube solo (`rescatarBriefLocal`). Las fotos de entonces no se pueden recuperar: tiene que volver a subirlas.
- Panel de ponente (`jefeshub.com/taller-app/`, entrar con cuenta de rol ponente) → **🗂️ Respuestas del brief**: cada inscrito con sus respuestas completas, fotos, buscador, copiar y descargar todo en Excel (CSV).
## Diseños navideños (2026-12-01)

- Etapa nueva en Imágenes IA, después de "Diseños de referencia": **Diseños navideños** (`ESTILOS_NAVIDAD`, mismo formato que `ESTILOS_IMAGEN`; las tarjetas abren con `data-estilo="n<índice>"`). Numeración N1, N2…
- N1 Muñeco de jengibre (`img/estilos/navidad-01-*`). Se agregó la línea de adornos del árbol con `[COLORES DE MI MARCA]`; el resto del escenario se dejó cálido y dorado.
- N2 En las manos de Santa (`img/estilos/navidad-02-*`): sin token de colores (el fondo rojo de terciopelo es parte del concepto).
- N3 La mano del Grinch (`img/estilos/navidad-03-*`): prompt tal cual de Jany, con aviso en la tarjeta (personaje con dueño; Jany lo decidió el 2026-12-02). Campo nuevo `subes`: fotos del producto solo que se muestran en la ventana como "la foto que subes".
- SQL 23 (`respuestas_mural`: cada negocio por separado en la dinámica 1) **ya lo corrió Jany** el 2026-12-02.
- SQL 24: la dinámica 3 de la Master Class pasa a los 25 conceptos (modo `bloques`), copiados de primer-agente.
- Jany va a mandar 5 en total.

## Semana del taller: últimos cambios y clase en vivo (2026-12-02 al 12-07)

Respaldo del chat largo de preparación y del día de la clase. Todo lo de esta lista está **mergeado y en línea**.

### Guía (`guia-taller-ia.html`)

- **Desbloqueo en pareja:** al abrir "Empieza por aquí" (clase 1) también se abre "Rompehielo" (clase 2) (`alternarClase`).
- **Nombres de las dinámicas:** diapositiva 4 = "Dinámica 1 · ¡Presume TU NEGOCIO!" (misma pregunta de "a qué te dedicas"); diapositiva 9 = "Dinámica 2 · ¿Qué delegarías?" (`LINEA_TIEMPO`).
- **Sección 10b "¡Obtén tu Hub de Jefes!"** (clase `9H` en `CURSO`):
  - tablero de muestra interactivo (no funciona de verdad) en `taller-app/hub-muestra.html`: 12 Jefes con ejemplos de una pizzería, marketing y ventas. Todos los botones llevan a la página de venta.
  - abajo, foto con precio (`img/hub-obten-abajo.webp`): **$3,700 HOY**, $5,800 tachado, a todo lo ancho, fondo blanco. Lleva a `https://clase.jefeshub.com/landing-hub-de-jefes-page`.
- **Todo el manual al 80 %** en pantallas de 900 px o más (`html { zoom: .8 }`), y la barra morada llega hasta abajo (`aside { top:0; bottom:0 }`).
- **Panel del ponente:** botón de candado por sección dentro del detalle; en "10 · Análisis del taller", botón **Enviar todos al Hub** (manda a todos los alumnos a la sección del Hub).
- **"Abrir en ChatGPT"** primero copia el prompt y luego abre ChatGPT; "Copiar prompt" solo copia (ya no abre la ventana grande).
- **Logo sin fondo:** en "Borra el fondo" hay un botón que descarga el logo que el alumno subió en el brief (`taller-app/?embed=marca&descargar=1`).
- **Zoom y plan B de YouTube**, junto al círculo de Zoom (mismo estilo):
  - 🎥 azul = Zoom
  - ▶ rojo = YouTube para la computadora
  - 📱 rojo = YouTube para el celular
  - El canal activo lleva un aro lima.
  - **Un clic** abre el link (el de Zoom abre la sesión: `https://zoom.us/s/6215331135`).
  - **Doble clic** elige ese canal como transmisión oficial para los alumnos.
  - **Clic derecho** permite ver o editar el link.
  - Links guardados (llave `planblinks`):
    - computadora: `https://youtube.com/live/ApTTHVXGKHQ?feature=share`
    - celular: `https://youtube.com/live/Aj37bqUkIm4?feature=share`
  - El plan B quedó **apagado** (llave `planb`).
  - El panel verde de plan B se quitó; solo quedan los dos links que se pueden editar.

### Plataforma (`taller-app/index.html`)

- **Dinámica 3:** los botones se pintan según cuántos toques tienen, de azul oscuro (pocos) a rojo (muchos), y debajo aparece la leyenda de colores.
- **Logo de ChatGPT** arreglado (`img/prompts/logo-chatgpt.svg`).
- **Superprompt:** guía a los alumnos a la sección Imágenes IA para hacer imágenes y videos.
- **Brief:** botón para descargar el logo sin fondo.
- **Balance:** las métricas tienen nombres más claros.

### YouTube como respaldo (cómo se armó)

- La transmisión se hizo desde YouTube Studio, en "Transmitir en vivo", eligiendo el **celular** como cámara. El link del celular se puede volver a usar.
- Va con retraso de varios segundos; para bajarlo, se elige "latencia ultrabaja" en la configuración de la transmisión.

### Durante la clase (3 dic)

- **Cámara de Zoom:** en el cuadro del ponente de la guía sale "Tu Zoom está en la app de Zoom". Así está hecho: Jany se ve en la app de Zoom. Si la cámara sale negra, hay que cerrar YouTube u otra app que esté usando la cámara.
- **Audio:** revisar que el botón diga "Silenciar", elegir el micrófono correcto en la flecha junto a Audio, darle permiso de micrófono en Windows y usar "Probar altavoz y micrófono".
- **Capacidad:** se revisó para 15 alumnos. Supabase, Vercel y Pages aguantan, y RLS está activado en todas las tablas del taller.
- **Alumna con problema de acceso:** está en `invitados`, pero reportó que no podía entrar. Quedó pendiente ver qué mensaje le salía.

### PR que se dejaron sin mergear (por decisión de Jany)

- **#508** (cada alumno entra con su correo en la guía) y **#830** (página de gracias, crear cuenta solo con pago): tocan el ecosistema de pagos y accesos, así que **no se mergean**.
- **#509** (docs viejos): este documento ya lo reemplaza.
- En una tanda se mergearon también **#748** (cambio al guardado con token maestro, de seguridad), **#855** y **#960** (no son del taller). Falta que Jany decida si se revierte #748.

### Pendientes

1. Decidir si se revierte o se revisa #748.
2. Campos de la campaña: decidir si el prompt solo da el texto o una lista por objetivo para copiar y pegar en el mismo chat. Se preguntó y no hubo respuesta.
3. Cambiar la clave de Zoom (`1111`): está visible en `taller-app/config.js`. Se cambia en Zoom y luego en el archivo.
4. Resolver el acceso de la alumna que no pudo entrar.

### Cuidados técnicos

- `guia-taller-ia.html` tiene saltos de línea CRLF: al editar con scripts, revisar que cada búsqueda encuentre el texto. Un `indexOf` que da -1 duplicó el archivo en #993; se cerró y se rehízo como #994.
- `taller-app/index.html` tiene saltos LF.
- Antes de subir: revisar la sintaxis de los `<script>` con `node --check` y correr `npm test` (252 pruebas).
- `notas-canva-finales.sql` es privado: no se sube.

## Reglas de trabajo (de Jany)

- Textos en primera persona de Jany, español sencillo. "Jefe", nunca "agente". Cambios aditivos.
- No inventar contenido ni cifras (por ejemplo, qué plan de ChatGPT permite crear imágenes: las fuentes no coinciden; se dejó un texto neutral). Preguntar antes de cambios grandes.
- Mergear **solo** cuando Jany diga "mergea". Antes de mergear, crear PR y esperar.
- Nada de claves, tokens ni datos personales en el código, en URLs ni en mensajes. La secret key y las claves de Zoom solo en Vercel.
- Trabajar en worktrees dentro de `_claude_tmp` (el disco C: está lleno).
- Supabase: Jany corre el SQL en el SQL Editor. Nunca se corre desde aquí.
- No tocar el ecosistema de pagos y accesos (GHL → ghl-pago → invitados, verificar-pago, crear-clave, links de los correos). Tampoco se cambia nada en GoHighLevel: solo en nuestra plataforma.

## Cómo retomar en un chat nuevo

1. Leer este documento y `CLAUDE.md`.
2. Ver los PR abiertos: `gh pr list --repo konverzebi-sudo/hub-jany`.
3. Cambios en la guía: `guia-taller-ia.html`. Cambios en la plataforma: `taller-app/index.html`. Verificar sintaxis y correr `npm test` antes de subir.
4. Publicar en Pages tarda unos minutos: revisar `gh api repos/konverzebi-sudo/hub-jany/pages/builds/latest`.
