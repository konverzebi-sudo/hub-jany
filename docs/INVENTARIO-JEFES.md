# Inventario de Jefes: funciones, conexiones y mejoras

Estado: primera revisión hecha desde el código (botones, funciones principales, prompts y llamadas a la API). Los detalles de cada widget se confirman al abrirlo. Fecha: 2026-12-10.

## Patrón común
- La IA guía la conversación. No guarda nada por sí sola.
- El usuario confirma el bloque con **"CONFIRMO JEFE"** y se guarda en el almacén del hub (`<hub>:…`).
- Por eso los Jefes están conectados: unos leen lo que otros guardaron.
- Todos usan `claude-sonnet-4-6`.
- Las instrucciones viven en `prompts/system-prompt-*.md` (28 archivos).
- Las librerías compartidas en `api/_lib/` son el pegamento: `campana-temporada`, `enfoque`, `memoria-366`, `ficha-audiencia`, `saldo`, `uso-mensual`, `cache-claude`.

## Jefes

| # | Jefe | Ruta | Widgets y funciones | API y prompt | Lee de | Alimenta a |
|---|---|---|---|---|---|---|
| 1 | ADN del negocio | `/adn` (`ADN.html`) | Identidad, logo y colores, voz y tono, redes, audiencia, catálogo, métricas, customer journey, optimización | Sin IA (guarda `brand-book.*`) | — | Todos |
| 2 | Jefe 366 | `/jefe-366` (`consultor-366.html`) | Builder de la oferta anual con pestañas de perfil, producto, sistema, comunicación; documento maestro | `consultor-366.js`, `system-prompt-documento-maestro.md`, `system-prompt-constructor-oferta-366.md` | ADN | Anuncios, Contenido, WhatsApp, Temporada |
| 3 | Anuncios | `/jefe-anuncios` (`jefe-anuncios.html`) | Seis modos (ideas, detalle, pieza, estilo, targeting, chat); bloque de campaña con conjuntos y anuncios; estilo guardado | `generar-anuncios.js` + 6 prompts `system-prompt-*anuncio*` | ADN, 366, Faro | — |
| 4 | Contenido | `/jefe-contenido` (`jefe-contenido-v2.html`) | Ideas del día, banco de ideas, editor de post (caption y guion), Drive, chat con @ | `generar-guion-organico.js`, `sugerir-contenido.js`, `generar-ideas-366.js`, `check-link.js`; método y 7 ángulos en `system-prompt-contenido-metodo.md` | 366 (memoria), ADN, Finanzas | — |
| 5 | Diseño con IA (Productor IA) | `/jefe-produccion-video` (`consultor-produccion-video.html`) | Pasos de guion, grabación y edición; próximos posts; chat de preproducción y feedback; modos de imagen y video | `consultor-financiero.js` (modos `diseno`, `diseno-imagen`, `diseno-video`), `system-prompt-jefe-diseno.md` | Contenido, Anuncios, Finanzas | — |
| 6 | WhatsApp y Ventas | `/jefe-whatsapp` (`jefe-conversion-ventas.html`) | Etapas frío, tibio, interés, objeciones y cierre; seguimiento, reactivación, preguntas sin respuesta; estrategia por tarjetas | `jefe-conversion.js`, `jefe-estrategia-whatsapp.js`, `system-prompt-jefe-conversion.md`, `system-prompt-jefe-estrategia-whatsapp.md` | Temporada (campaña), `enfoque` | Prospección (contexto) |
| 7 | Faro | `/jefe-radar` (`consultor-radar-mercado.html`) | Referentes, investigación, diagnóstico, tendencias, insights, ficha de audiencia, brief de estilo, historial | `consultor-radar.js` (muchos modos), `system-prompt-consultor-radar.md`, `ficha-audiencia` | Redes (captura del usuario) | Anuncios, Contenido |
| 8 | Finanzas | `/jefe-financiero` (`consultor-financiero.html`) | Cinco calculadoras (situación, costos, producto, simulador, lectura); chat con memoria | `consultor-financiero.js`, `system-prompt-consultor-financiero.md` | Ventas, costos | Contenido, Diseño |
| 9 | Resultados | `/jefe-cierre` (`consultor-cierre.html`) | Diagnóstico numérico, auditoría de tienda o evento, chat | `consultor-cierre.js`, prompts `system-prompt-consultor-cierre-*.md` | Finanzas, enfoque | — |
| 9b | Optimización (Meta Ads) | `/jefe-optimizacion` (`consultor-optimizacion.html`) | Análisis de reportes CSV de campañas, historial, plan de escalamiento | `consultor-financiero.js` (modo `metaads`), `system-prompt-analista-metaads.md` | Anuncios | — |
| 10 | Temporada | `/jefe-temporada` (`jefe-temporada.html`) | Campañas con pestañas, duplicar, eliminar, completitud, chat | `consultor-366.js` (modo `temporada`), `campana-temporada` | 366, ADN | WhatsApp, Agenda |
| 11 | Agenda | `/jefe-agenda` (`consultor-agenda.html`) | Calendario con arrastrar, etapas, eventos, temporadas | Sin IA (`agenda-eventos`) | Temporada | — |
| 12 | Herramientas | `/herramientas` (`jefe-herramientas.html`) | Tarjetas de apps y links; logo, íconos o tarjetas | Sin IA (`herramientas-apps`) | — | — |
| 13 | Prospección | `/jefe-prospeccion` (`jefe-prospeccion.html`) | Importa leads (CSV o tabla), prioriza por potencial, genera mensajes de primer contacto | `sugerir-contenido.js` (modo `prospeccion`), `system-prompt-jefe-prospeccion.md` | Leads | WhatsApp |

## Mejoras propuestas (por impacto)
1. **Historial de chats.** Aplicar a Resultados, Finanzas, Anuncios y Contenido el recorte de 16 mensajes ya usado en 366 y Temporada. Hoy estos chats reenvían 40 mensajes y pagan caché invalidada al pasar de ~38.
2. **Modelo por tarea.** Todo usa Sonnet 4.6. Tareas simples (clasificar leads, resumir) podrían usar un modelo más barato, tras probar calidad.
3. **Carruseles.** No existe modo de carrusel. Es el lugar natural en Diseño con IA, junto con imagen y video.
4. **Higgsfield y Gemini.** Conectarlos en Diseño con IA, con una bolsa de medios separada del tope de texto.
5. **Nombres.** "Diseño con IA" y "Productor IA" son el mismo Jefe. "Resultados" y "Optimización" se traslapan.
6. **Sin IA, con recomendaciones por reglas.** ADN, Agenda y Herramientas pueden mostrar recomendaciones sin gasto de tokens.
7. **Archivos grandes.** `consultor-366.html` supera las 4,800 líneas y `consultor-radar-mercado.html` las 2,400. Separar widgets en componentes.
8. **Una sola base de contexto.** Unir `campana-temporada`, `enfoque` y `memoria-366` en el cerebro de cada hub (por hub, aislado).

## Pendiente de confirmar
- Detalle de cada widget y cómo se comporta al abrirlo.
- Lista exacta de llaves de storage por Jefe (el detector automático salió incompleto).
- Cuáles de las 28 instrucciones están activas en producción.
