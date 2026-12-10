# MAPA DEL TALLER · Tu Primer Asistente con IA
Referencia ligera para Claude. Actualizar SOLO el registro que cambie. No re-analizar Canva ni todo el repo.
Regla: la presentación explica · el mapa conecta · la plataforma ejecuta · la instructora conduce.
Contenido pedagógico/comercial lo definen Jany + ChatGPT; Claude implementa en la plataforma.
Archivo local (no publicar: incluye notas internas y comerciales).

## 1. Arquitectura (verificada 2026-11-12)
| Pieza | Archivo | Qué hace |
|---|---|---|
| Guía del alumno (cara del alumno) | `guia-taller-ia.html` | Objeto `CURSO` → módulos → clases → etapas. Etapa con `embed:'clave'` = iframe de la plataforma; `herramienta:'metas/registro/embudo/historial'` = métricas; `mapa:[...]` = mapa de clase propio. `?vista=ponente` = misma guía + cuadros verdes. Página `#en-vivo` = Clase en vivo. |
| Plataforma (datos y control) | `taller-app/index.html` | Capa `api` demo (localStorage+BroadcastChannel) / Supabase. `?embed=<clave>` = una dinámica; `?embed=prepara`; `?embed=presentacion` = diapositivas sincronizadas. Paneles: alumno, ponente (`#dinamicas`, resultados, proyectar, participación, notas), soporte. `?rol=ponente` solo en demo. |
| Métricas (clase 9) | `js/guia-metricas.js` | Embudo, semáforo, historial. Guarda en localStorage (no en Supabase). |
| Base de datos | Supabase `hub-enexpansion` (ref wyiqigrzcipywvijtchg), SQL `taller-app/supabase/01…08` (01–12 y 14–17 corridos; 13 = carga de notas privadas, pendiente decisión) | talleres, miembros, secciones, actividades(config jsonb), respuestas(destacada), estado_vivo(diapositiva). RPC: resultados_actividad, respuestas_anonimas, respuestas_publicas, participantes_actividad, reiniciar_actividad, destacar_respuesta. |
| Diapositivas | `taller-app/diapos/01..14.jpg` (BORRADOR) | Mapeo en index.html: `DIAPOS`, `DIAPO_DIN` (diapo→dinámica), `DIAPO_NOTA`. Futuro: mapear por page_id de Canva. |
| Métricas de soporte | Panel ponente `#soporte-metricas` (solo lectura); SQL 08 | Tabla `solicitudes_eventos` (trigger guarda cada cambio de estado con now()), `talleres.soporte_objetivos`, RPC `soporte_detalle(t)`, `soporte_sesiones()`, `set_objetivos_soporte`. 1ª respuesta = primer mensaje del equipo con letras/números (emoji no cuenta). Resolución = último paso a 'resuelta'. Reaperturas conservadas. Agregados (promedio, mediana, por hora, máx. simultáneas, carga) se calculan en el navegador. |
| Teleprompter | Vista ponente de «Clase en vivo» (`?embed=presentacion` rol ponente) | `CANVA_PAGINAS` (orden por page_id), `DIAPO_IMG`, `DIAPO_DIN_ID`, `DIAPO_RESULTADOS`. Notas: demo = `taller-app/notas-canva.json` (LOCAL, no publicado); real = tabla `notas_canva` (solo ponente, SQL 12 + carga 13 privada). Botones de la dinámica por diapositiva (`concepto.pagina`). Proyección limpia: manchas + concepto activo (`config.activo`), sin números. |
| Publicar | worktree scratchpad `wt-pub` → rama → PR → merge → GitHub Pages (jefeshub.com) | |

Dinámicas (clave → tipo): dedicas (abierta, publico:'chat') · delegarias (abierta, 'cuadros') · marketing (opciones, burbujas) · historia (quiz improvisa/planifica, visibles) · improvisas (única, extra) · metas/situacion/diagnostico (anteriores) · prework (formulario A–F).

## 1b. Estructura de la guía (2026-11-12)
| Sección | Guía | Módulo de plataforma (bloqueo) | Contenido |
|---|---|---|---|
| 01 PRE | módulo `empieza`, clase `1` (etiqueta PRE) | `empieza` | Brief (embed `prepara`, % y palomeado automático al 100 %), ChatGPT/Gemini, manual, acceso + cuenta regresiva (`SESION.inicio = 2026-12-03T11:00 -06:00`, jueves 3 dic 11 a.m.), Ten esto a la mano, Antes de empezar, recordatorios. Página suelta: `/brief.html`. |
| 02 ROMPEHIELO | módulo `calienta`, clase `2` | `calienta` | Mapa de la clase, D1 `dedicas` (mural), soporte (botón de prueba), D2 `delegarias`. |
| 03 CALIENTA MOTORES | módulo `motores`, clase `2M` (etiqueta 03), `bloqueado:true` | `modulo-2` (bloqueada hasta que Jany la abra) | Historia de Jany (diap. 11–13), D3 `marketing`, D4 `historia`, extra `improvisas`, resultados. |
| IA · SUPERPROMPT | módulo `superprompt`, clase `SP` (etiqueta IA), `bloqueado:true` | `modulo-3` | Diap. 32: tarjeta Jefe de Marketing IA (`?embed=superprompt`): copia instrucciones + contexto del PRE-BRIEF (bloques A–F) + respuestas propias de dinámicas (dedicas, delegarias, marketing, historia). Ruta V0.1 activa, V0.2–V0.6 próximamente. Colores de marca: se detectan del logotipo al subirlo (bloque E, `extraerColores`), el participante los ajusta y aprueba → `datos.marca {colores, aprobado}` → van al SUPERPROMPT. Estilo/tono: aún sin campos → «No proporcionado». |
| 04… | clases 3–9 con etiquetas 04–10 (solo pantalla) | — | Sin cambios. |
Bloqueo: `BLOQUEOS_ACTIVOS = false` en la guía (Jany: «por ahora muéstralo todo»); poner true para reactivar. La guía lee el estado de secciones con un iframe oculto `?embed=estado`; la ponente abre/bloquea con `?embed=seccion&s=<clave>` (cuadro verde arriba de la clase).

## 2. Decisiones aprobadas
- Nombre: **Tu Primer Asistente con IA**; asistente = **El Hubcito**; plataforma = **Hub de Jefes**. No usar "Asesor" (taller-app aún lo dice → cambiar cuando se autorice).
- Estilo visual = el de la guía (barra morada, contenido blanco, etiqueta lima CLASE). Solo agregar, nunca borrar.
- Clase en vivo 1–14 = borrador. Canva = archivo maestro editable; no modificarlo.
- Documento maestro (Claude Docs): https://claude.ai/artifact/TgVRVXFCHqRKWdpEzGbDUj
- Acceso con correo: se configura cuando exista la landing. Hoy todo en demo (config.js vacío).

## 3. Mapa de diapositivas (Canva DAHaqJctIyE, 75 págs; 61–75 = versión anterior)
Estado plataforma: ✅ existe · ⏳ falta · ❓ definir · — sin plataforma. 🟩 = actividad (fondo verde).
| # | Tema | Actividad / plataforma | Estado |
|---|---|---|---|
| 1 | Portada | Clase en vivo, sin actividad (guion en doc maestro, por aprobar) | ✅ borrador |
| 2 | Te prometo | — | — |
| 3 | Jany acompaña en vivo | — (explicación) | — |
| 4 | Manual del Hubcito | La guía = manual interactivo | ✅ |
| 5 | QR → entran al manual | QR debe apuntar a https://jefeshub.com/guia-taller-ia.html | ✅ (confirmar destino del QR) |
| 6 | Empieza por aquí → Continuar donde me quedé → Calentando motores | Guía: portada, botón continuar, clase 2 | ✅ |
| 7 🟩 | Ejercicio 1 · ¿A qué te dedicas? (SE ACTIVA AQUÍ) | `dedicas` config `mural:true` → mural tipográfico #C9F507 con @usuario; Jany abre/cierra desde cuadro verde o Panel; Proyectar = mural pantalla completa | ✅ (SQL 07) |
| 8 | Chat de soporte técnico (no es El Hubcito) | Botón "🛟 Ayuda técnica" en la guía → `?embed=ayuda` (solicitudes + chat existentes) | ✅ |
| ? 🟩 | Dinámica 2 · ¿Qué delegarías? | `delegarias` config `telefono:true, ultimas:6`: teléfono horizontal sobre #C9F507, 6 más recientes sin nombres; Panel ve todas + respuestas de apoyo (`config.apoyo`, no cuentan); Proyectar = teléfono pantalla completa. En la guía aparece en Clase 3 › etapa 1 (reemplazó a «Tus metas») y también en Clase 2 | ✅ (SQL 09–10; nº de diapositiva por confirmar) |
| ? 🟩 / 19 | Dinámica 3 · ¿Qué parte del marketing te cuesta más? (toques) | `marketing` config `toques:true, conceptos:[{id,nombre,clase,estado}]`. Consola en Panel y cuadro verde: publicar uno a uno, siguiente sugerido, respaldo individual, editor de conceptos. Celular: botones, toques ilimitados (datos.toques/conteo/opciones). Proyección: manchas que crecen; `mostrar_resultado` = pantalla diap. 19 (balance sin Operación, top, participantes). | ✅ (SQL 11–12) · 27 conceptos tomados de las notas de Canva (págs. 14–15) — conservados |
| 14–19 🟩 | Dinámica 3 · 4 conceptos con mancha fija (modo `categorias`, ACTUAL) | `marketing` config `modo:'categorias', categorias:[{id,nombre,desc,color,x,y,imagen,estado}]`, `activo`. Alumno: imagen-botón del concepto activo (seleccionar/quitar, anti doble toque; los pasados quedan 'Ya pasó'). datos `{sel, historial, opciones}` → personas por concepto. Proyección: título + 4 manchas fijas que crecen por personas (topes: sin encimarse, sin invadir título ni tarjeta) + tarjeta del concepto activo. Consola: activar/siguiente, personas, respaldo. Imágenes: `taller-app/diapos/conceptos/{editar,analizar,campanas,contenido}.png` (pendientes de Jany). | ✅ (SQL 14) — reemplazado por modo `bloques` |
| 14–22 🟩 | Dinámica 3 · modo `bloques` (ACTUAL, aprobado 2026-11-13) | 25 conceptos g03–g27 con `bloque` (contenido 8, campanas 8, editar 6, analizar 3; 🔴11 🟢14; g01–g02 Operación sin bloque). Alumno: botones de concepto publicados uno a uno (toques). Proyección: 4 manchas fijas crecen por TOQUES del bloque (opción B), sin números; tarjeta del concepto activo. Diap. 22 (`mostrar_resultado`): POR PERSONAS — cada participante pesa 1, reparte según conceptos distintos 🔴/🟢; global + 4 bloques + top por personas; barra blanca/verde. Números completos solo en consola de ponente. | ✅ código + SQL 17 corrido |
| 9–13 | Mi historia, IA cambia negocios, formación, pacas, tiempo | `historia`: Jany revela preguntas | ✅ |
| 14 🟩 | ¿Marketing o improvisando? | `historia` resultado individual | ✅ |
| 15,18,25,36,38,40,41,44,46,49,52,54,56,58 | Notas internas (tablas) | No mostrar a alumnos | — |
| 16–17 | 3 creencias / ¿Y si el problema no es la IA? | — | — |
| 19–22 | Frase cierre, empresas invierten, tiempo que ahorra IA, áreas IA | — | — |
| 23 🟩 | Dinámica 5 · Prompt | Copiar prompt (cuál) | ⏳❓ |
| 24 | Abre ChatGPT (3 pasos + prompt) | Prompt ≠ clase 4 guía → unificar | ❓ |
| 26 | Elegir producto estrella (bloques 1–3, pausa) | ¿Prepara/ficha? | ❓ |
| 27 🟩 | Contenido orgánico vs campañas pagadas | ¿qué contestan? | ❓ |
| 28,30 | Orgánico / Campañas (detalle) | — | — |
| 29 🟩 | 10 ideas de contenido | ¿pegar resultado de ChatGPT? | ⏳❓ |
| 31 🟩 | 3 ideas de campaña (+32 Catálogo Pinterest) | idem | ⏳❓ |
| 33 🟩 | Haz tu imagen | idem (clase 6 guía) | ⏳❓ |
| 34 🟩 | Haz tu video | idem (clase 7 guía) | ⏳❓ |
| 35 | Ejemplos y resultados | — | — |
| 37 | Métricas (embudo) | Clase 9 métricas | ✅ (localStorage) |
| 39,42,43 | Siguiente paso: equipo digital, 10 Jefes, qué incluye | Oferta | ❓ |
| 45,48,51 🟩 | Curso grabado vs asistente, %, escalera | texto de plantilla | ❓ |
| 47 | Calendario de implementación | — | ❓ |
| 53,55 | Testimonios / Para quién es | — | — |
| 57 🟩 | Formas de pago | ¿botones de pago? | ❓ |
| 59 | En blanco | — | ❓ |
| 60 | Diagnóstico (versión anterior) | — | — |

## 4. Pendientes técnicos
- Cambiar "Asesor" → "Asistente" en taller-app + SQL (talleres.nombre, bienvenida) — al autorizar.
- Actividades 23, 27, 29–34 y oferta — al recibir definición.
- Métricas y casillas de la guía a Supabase (hoy solo navegador).
- Contador de conectados en vista ponente de la guía.
- @usuario: hoy = nombre de perfil o el @ que escribe el participante (datos.usuario). Confirmar con Jany.
- Clase en vivo (borrador) usa la numeración vieja de diapositivas (DIAPO_DIN) → actualizar al exportar la versión final.
- Mapear diapositivas por page_id de Canva y exportar versión final (JPG 1600 px).
- Acceso real con correo (Redirect URL, config.js).

## 5. Observaciones para recomendar
- «¿Qué delegarías?» está en Clase 2 y en Clase 3 (misma dinámica, mismas respuestas): decidir en cuál se queda.
- «Tus metas» (metas) ya no aparece en la guía; sigue guardada en «Dinámicas anteriores» del Panel.
- Las 3 dinámicas anteriores (metas/situacion/diagnostico) repiten temas de 5–7 → candidatas a quitar (decide Jany).
- Clases 4–8 de la guía (prompts) ya cubren contenido/imagen/video/plan → reutilizar para 29–34 en vez de duplicar.
