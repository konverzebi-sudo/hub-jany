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
| 2 | Jefe 366 | `/jefe-366` (`consultor-366.html`) | Builder de la oferta anual con pestañas de perfil, producto, sistema, comunicación; documento maestro | `consultor-366.js`, `system-prompt-documento-maestro.md`, `system-prompt-constructor-oferta-366.md` | ADN | Anuncios, Contenido, WhatsApp, Resultados, Temporada |
| 3 | Anuncios | `/jefe-anuncios` (`jefe-anuncios.html`) | Seis modos (ideas, detalle, pieza, estilo, targeting, chat); bloque de campaña con conjuntos y anuncios; estilo guardado | `generar-anuncios.js` + 6 prompts `system-prompt-*anuncio*` | ADN, 366, Faro | — |
| 4 | Contenido | `/jefe-contenido` (`jefe-contenido-v2.html`) | Ideas del día, banco de ideas, editor de post (caption y guion), Drive, chat con @ | `generar-guion-organico.js`, `sugerir-contenido.js`, `generar-ideas-366.js`, `check-link.js`; método y 7 ángulos en `system-prompt-contenido-metodo.md` | ADN, 366 (memoria), Temporada, Faro | Agenda |
| 5 | Diseño con IA (Productor IA) | `/jefe-produccion-video` (`consultor-produccion-video.html`) | Pasos de guion, grabación y edición; próximos posts; chat de preproducción y feedback; generador de imágenes con formatos Post, **Carrusel** (3 a más láminas, 1088×1360), Historia y Portada; referencias de estilo desde Drive; modo video (apagado, ver `docs/PRODUCTOR-VIDEO-Y-TOKENS.md`) | `consultor-financiero.js` (modos `diseno`, `diseno-imagen`, `diseno-video`), `system-prompt-jefe-diseno.md`; imágenes con OpenAI (`OPENAI_API_KEY`), tope `IMGGEN_DAILY_CAP` | ADN, Contenido (posts), Drive (`JHNube`) | — |
| 6 | WhatsApp y Ventas | `/jefe-whatsapp` (`jefe-conversion-ventas.html`) | Etapas frío, tibio, interés, objeciones y cierre; seguimiento, reactivación, preguntas sin respuesta; estrategia por tarjetas | `jefe-conversion.js`, `jefe-estrategia-whatsapp.js`, `system-prompt-jefe-conversion.md`, `system-prompt-jefe-estrategia-whatsapp.md` | Temporada (campaña), `enfoque` | Prospección (contexto) |
| 7 | Faro | `/jefe-radar` (`consultor-radar-mercado.html`) | Referentes, investigación, diagnóstico, tendencias, insights, ficha de audiencia, brief de estilo, historial | `consultor-radar.js` (muchos modos), `system-prompt-consultor-radar.md`, `ficha-audiencia` | Redes (captura del usuario) | Anuncios, Contenido |
| 8 | Finanzas | `/jefe-financiero` (`consultor-financiero.html`) | Cinco calculadoras (situación, costos, producto, simulador, lectura); chat con memoria | `consultor-financiero.js`, `system-prompt-consultor-financiero.md` | ADN (sección de métricas y financieros) | Nadie todavía: las calculadoras no las lee otro Jefe |
| 9 | Resultados | `/jefe-cierre` (`consultor-cierre.html`) | Diagnóstico numérico, auditoría de tienda o evento, chat | `consultor-cierre.js`, prompts `system-prompt-consultor-cierre-*.md` | Finanzas, enfoque | — |
| 9b | Optimización (Meta Ads) | `/jefe-optimizacion` (`consultor-optimizacion.html`) | Análisis de reportes CSV de campañas, historial, plan de escalamiento | `consultor-financiero.js` (modo `metaads`), `system-prompt-analista-metaads.md` | Reportes CSV del usuario | — |
| 10 | Temporada | `/jefe-temporada` (`jefe-temporada.html`) | Campañas con pestañas, duplicar, eliminar, completitud, chat | `consultor-366.js` (modo `temporada`), `campana-temporada` | 366, ADN | WhatsApp, Agenda |
| 11 | Agenda | `/jefe-agenda` (`consultor-agenda.html`) | Calendario con arrastrar, etapas, eventos, temporadas | Sin IA (`agenda-eventos`) | Temporada | — |
| 12 | Herramientas | `/herramientas` (`jefe-herramientas.html`) | Tarjetas de apps y links; logo, íconos o tarjetas | Sin IA (`herramientas-apps`) | — | — |
| 13 | Prospección | `/jefe-prospeccion` (`jefe-prospeccion.html`) | Importa leads (CSV o tabla), prioriza por potencial, genera mensajes de primer contacto | `sugerir-contenido.js` (modo `prospeccion`), `system-prompt-jefe-prospeccion.md` | Leads | WhatsApp |

## Lo que ya está hecho (registro, diciembre 2026)
Todo está en producción en `agentes.jefeshub.com` y aplica a todos los hubs; cada hub lee solo sus propios datos.
- **Historial de chat a 16 mensajes** en Jefe 366, Temporada, Resultados, Finanzas, Diseño, Anuncios (chat) y Contenido (pregunta). Antes se reenviaban 40 en cada turno (PR #1102 y el siguiente).
- **Diseño con IA:** habla en español sencillo y corto (`prompts/system-prompt-jefe-diseno.md`); botón «Guardar en mi Drive» con nombres `Cc_…` (PR #1106); recibe la ficha del producto o campaña elegidos (PR #1109).
- **Ficha como base de todo:** Diseño, Finanzas y Optimización reciben la ficha del 366 (producto, comunicación, perfil de cliente) o de Temporada del producto elegido en la pastilla o con @ (`contextoEnfoque` en `api/consultor-financiero.js`; PR #1109, #1112, #1113). Sin ficha, siguen con el ADN.
- **@ para llamar Jefes, productos y campañas** en Diseño (#1111), Finanzas (#1112), Temporada y Optimización (#1113), con el módulo compartido `js/arroba-jefes.js`. Contenido, Anuncios, Resultados y WhatsApp ya lo tenían. Faro, Agenda y Prospección no tienen chat libre, por eso no llevan @.
- **Mapa real de conexiones** y corrección del inventario (PR #1104, #1105, #1108).
- **Probado en vivo** con el hub de Jany: el menú @ sale en Finanzas y Diseño, y Diseño respondió con la ficha de Hubcito. De 13 productos, 6 tienen ficha del 366; el perfil de cliente 366 está vacío.

## Mejoras propuestas (por impacto)
1. ~~**Historial de chats.**~~ Hecho: todos los chats de texto usan 16 mensajes.
2. **Modelo por tarea.** Todo usa Sonnet 4.6. Tareas simples (clasificar leads, resumir) podrían usar un modelo más barato, tras probar calidad.
3. **Carruseles.** Ya existen en Diseño con IA (formato Carrusel con receta: gancho → valor variado → cierre con una llamada a la acción). La mejora es afinar esa receta con el skill de carruseles de Jany.
4. **Video: Gemini (Veo) y Higgsfield.** El código de Gemini ya está en `consultor-financiero.js` (agente `diseno-video`) pero apagado: falta `GEMINI_API_KEY` y confirmar el modelo vigente. Higgsfield no está programado. Ambos son de pago: bolsa de medios separada del tope de texto, con aprobación de Jany.
5. **Nombres.** "Diseño con IA" y "Productor IA" son el mismo Jefe. "Resultados" y "Optimización" se traslapan.
6. **Sin IA, con recomendaciones por reglas.** ADN, Agenda y Herramientas pueden mostrar recomendaciones sin gasto de tokens.
7. **Archivos grandes.** `consultor-366.html` supera las 4,800 líneas y `consultor-radar-mercado.html` las 2,400. Separar widgets en componentes.
8. **Una sola base de contexto.** Unir `campana-temporada`, `enfoque` y `memoria-366` en el cerebro de cada hub (por hub, aislado).

## Siguientes pendientes (uno por uno)
1. Cerebro central por hub: un resumen de solo lectura de todo lo guardado, sin gasto de tokens.
2. Bolsa de medios aparte para imágenes y video (Gemini/Higgsfield): requiere aprobación y tope de gasto.
3. Modelo más barato para tareas simples, tras probar calidad.
4. ~~Nombres duplicados.~~ Hecho: la tarjeta del tablero decía «Jefe Productor IA»; ahora dice «Jefe de Diseño con IA», como la barra y la página. «Optimización» es un módulo interno dentro del Jefe de Resultados (ya se muestra como «Resultados en Campañas»), no un Jefe aparte.

## Pendiente de confirmar
- Detalle de cada widget y cómo se comporta al abrirlo.
- Lista exacta de llaves de storage por Jefe (el detector automático salió incompleto).
- Cuáles de las 28 instrucciones están activas en producción.

## Carpetas de Drive («Mis archivos» y «Links de trabajo»)
- La barra lateral tiene dos íconos de carpeta: **Mis archivos** (`/archivos`) y **Carpeta Hub de Jefes** (Drive del cliente). El tercer círculo (∞) es el Business Manager.
- Código: `js/nube-drive.js` (`JHNube`). La conexión es directa del navegador a Google con permiso `drive.file`: la app **solo ve los archivos que ella misma sube**. Lo que se deje a mano en Drive no aparece en la plataforma.
- Seis carpetas dentro de «Hub de Jefes»: Material crudo, Anuncios (Campañas), Contenido, Creaciones IA sin usar, Mis referencias, Referencias de estilo.
- Nombres de archivo (`js/nombres-drive.js`): anuncios `Ca_<campaña>_<CÓDIGO>_<01>`; contenido `Cc_<CÓDIGO>_<h|p>_<01>`.
- Hoy Diseño con IA solo lee «Referencias de estilo» y «Mis referencias» (imágenes) para crear imágenes y carruseles.

## Mapa real de conexiones (revisado por código, 2026-12-10)
Cuenta qué datos compartidos lee cada Jefe en su API. Corrige la tabla de arriba: `consultor-financiero.js` aloja varios Jefes (Finanzas, Diseño, Meta Ads), así que una llamada a ese archivo no significa conexión con Finanzas.

**Base (la leen casi todos):** ADN, Jefe 366 y campaña de Temporada.
- **ADN:** lo leen 366, Ideas 366, Anuncios, Contenido, WhatsApp, Faro, Finanzas, Diseño y Resultados.
- **Jefe 366:** lo leen Ideas 366, Anuncios, Contenido, WhatsApp y Resultados. **No lo leen Finanzas ni Faro.**
- **Temporada:** la leen 366 (modo temporada), Anuncios, Contenido, WhatsApp, Resultados, Faro (poco) y Agenda.

**Capa 2 (aportan y leen):** Faro (estilo y tendencias hacia Contenido y Anuncios), Contenido y Anuncios (sus piezas llegan a Agenda).

**Hoy no alimentan a nadie:** Finanzas (sus calculadoras quedan dentro de su página), Prospección, Herramientas y Optimización (Meta Ads). Agenda lee de varios pero no alimenta a otros.

**Meta del cerebro central:** que todos los Jefes escriban lo que aprenden en el cerebro de su hub. Falta, por ejemplo: números de Finanzas (margen, CPA, ticket) hacia Anuncios y Temporada; tasas de cierre de Resultados hacia Contenido y Anuncios; segmentos de Prospección hacia WhatsApp.

Nota: es un conteo de referencias en el código. Los nombres de llaves de Finanzas se confirmaron a mano; el resto puede tener excepciones.
