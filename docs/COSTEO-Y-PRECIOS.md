# Costeo, precios y automatización del Hub de Jefes

Análisis del 17 dic 2026. Los precios de terceros salen de búsquedas en internet y **hay que confirmarlos en la página oficial antes de fijar precios**. Tipo de cambio usado: **US$1 = $18 MXN** (supuesto; ajustar).
Los costos de IA reales por hub **todavía no se pueden medir completos** (ver sección 1). Las cifras de imagen y video son estimadas.

## 1. Qué mide hoy la plataforma (y qué no)

| Cosa | ¿Se mide? | Dónde |
|---|---|---|
| Texto de Claude (entrada, salida, caché) en dólares | **Sí, exacto**, por llamada y por mes | `api/_lib/saldo.js`, `uso-tokens-mensual`, `uso-tokens-log` |
| Tope por hub: US$15 cada 30 días; paquete extra $750 MXN (45 días) | Sí, pero **solo cuenta texto de Claude** | `api/_lib/saldo.js` |
| Imágenes (OpenAI) | **Solo se cuenta "1 imagen"**, no los dólares | `registrarUsoMedio` → `uso-medios-mensual` |
| Video (Gemini/Higgsfield) | Solo segundos, no dólares | igual |
| Voz (ElevenLabs) | Solo caracteres | igual |

**Hueco principal:** una imagen o un video **no gastan el tope** del hub. Hoy el único freno de imágenes es `IMGGEN_DAILY_CAP = 15` por marca por día. Por eso no sabemos cuánto cuesta cada Jefe en imagen.

**Arreglo propuesto (chico):** guardar en cada imagen/video el costo real en dólares (OpenAI devuelve los tokens usados; Veo y Higgsfield cobran por segundo) y llevar **dos bolsas**: texto y medios.

## 2. Costo de la IA

### Texto (Claude Sonnet 4.6: US$3 entrada / US$15 salida por millón; caché lectura US$0.30)
- Promedio real medido (oct 2026): ~300 mil tokens por US$1.
- Un tope de US$15 = ~4.5 millones de tokens. Costo máximo por hub: **US$15 ≈ $270 MXN al mes**. Es el peor caso; un cliente normal gasta menos.
- Esto es lo que se queda como **gratis/siempre disponible** en el plan base: el texto y los prompts. Cuidar que el tope de texto siga existiendo para que un solo cliente no cueste de más.

### Imágenes (OpenAI `gpt-image-2`, medida vertical tipo 1024x1536, por imagen)
| Calidad | Costo aprox. | Nota |
|---|---|---|
| Baja | **US$0.005** (~$0.09 MXN) | La más barata. Sirve para borradores. |
| Media (la que usa hoy el código) | **US$0.04** (~$0.74 MXN) | Más lo que cueste la llamada a Claude y las fotos de referencia: **real ≈ US$0.05–0.08**. |
| Alta | **US$0.165** (~$3 MXN) | La más cara. Solo si el cliente la pide. |

- Un carrusel de 6 láminas en media: ~US$0.30–0.50 (≈ $5–9 MXN).
- Aviso: el código usa `gpt-image-2.6-sunburst`; una fuente dice que en los modelos nuevos las calidades se renombraron y "alta" sale mucho más barata. **Revisar la lista oficial de OpenAI.**

### Video (según `docs/PRODUCTOR-VIDEO-Y-TOKENS.md`, sin confirmar)
| Opción | Por segundo | Video de 8 s |
|---|---|---|
| Veo 3.1 Lite (más barato) | US$0.05 | US$0.40 (~$7 MXN) |
| Veo 3.1 Fast | US$0.10 | US$0.80 (~$14 MXN) |
| Kling vía Higgsfield | US$0.09–0.14 | US$0.72–1.12 |
| Veo Standard (más caro) | US$0.40 | US$3.20 (~$58 MXN) |

El video **sigue apagado** (falta la clave de Gemini y confirmar el modelo vigente).

## 3. Costo fijo de la plataforma (todo el hospedaje)

| Servicio | Hoy | Para vender de verdad | Fuente |
|---|---|---|---|
| **Vercel** | Hobby (gratis) | **Pro: US$20 al mes** (1 persona incluida, trae US$20 de uso). **Hobby prohíbe uso comercial**: al cobrar a clientes hay que pasar a Pro. Además se quita el límite de 12 funciones. | docs de Vercel |
| **Base de datos** (Postgres vía Vercel/Neon) | Poco | Almacenaje ~US$0.35 por GB al mes + cómputo US$0.106 por hora. Textos y JSON pesan casi nada; **las imágenes guardadas en base64 sí pesan**. Con 50 clientes: probablemente **US$5–20 al mes**. Ideal: mover imágenes a un almacén de archivos aparte (Vercel Blob/R2). | Neon |
| **GitHub** | Gratis | Repositorio privado gratis. US$0 | — |
| **Dominio** (jefeshub.com) y correo | ~US$15 al año | igual | — |
| **Stripe México** | — | **3.6% + $3 MXN** por cobro con tarjeta nacional (+IVA). +0.5% tarjeta internacional. | Stripe |
| **Facturación (SAT)** | — | Un sistema de facturas si el cliente pide factura | — |
| GoHighLevel (ya lo usan) | existente | ya pagado | — |

**Costo fijo mensual estimado:** ~US$30–60 (**$540–1,080 MXN**) sin contar IA. No cambia mucho con 5 o con 50 clientes.

**Costo por cliente (hub en blanco):** casi cero por la plantilla: son archivos estáticos y un registro por cliente. El gasto real por cliente es **solo la IA que use** y el cobro de Stripe.

## 4. Cuánto cuesta un cliente por mes (ejemplos)

Supuestos: cliente con Jefes activos que genera cada mes 60 textos largos, 40 imágenes y 4 videos de 8 s.
- Texto: ~US$4–8
- 40 imágenes (media): ~US$2–3
- 4 videos Veo Fast: ~US$3.20
- Almacenaje y hosting prorrateado: ~US$0.50
- **Total: ~US$10–15 (~$180–270 MXN).**
- Un cliente muy chico (solo texto): ~US$2–4 (~$36–72 MXN).

## 5. Precios sugeridos

Idea tuya: plan base mensual sencillo, texto siempre incluido; imágenes y video con **tokens** que se compran aparte. Propuesta:

### Plan base (mensual)
| Plan | Precio | Incluye |
|---|---|---|
| **Libre** | $0 | Los Jefes con texto y prompts (con tope de uso razonable). Sin imágenes ni video: te dan el prompt y lo hacen en otra herramienta. Sirve de gancho. |
| **Hub** | **$699–899 MXN al mes** | Todos los Jefes, ADN, almacenaje, texto con el tope actual y una bolsa pequeña de tokens de medios (ej. 100 tokens: ~15–20 imágenes). |
| **Agencia** (varios hubs) | $2,500–3,500 | Varios hubs, más tokens, soporte. |

Henry cobra $799 al mes y su idea de créditos por persona; el precio de $699–899 queda parecido y se puede justificar porque aquí hay más Jefes.
Margen del plan Hub: cobra $799, Stripe se lleva ~$36 con IVA, IA típica ~$100–250, hosting ~$30 → **ganancia ~$480–630 por cliente** (60–75%).

### Tokens (nombre que quieres usar en vez de "créditos")
Un token = una unidad de medios con un costo conocido. Tabla de equivalencia propuesta (costo nuestro × ~3 para cubrir Stripe, riesgo y ganancia):

| Qué se hace | Costo nuestro | Tokens | Precio al cliente (a ~$0.60 el token) |
|---|---|---|---|
| Imagen baja (borrador) | ~$0.09–0.30 | 1 | ~$0.60 |
| Imagen media | ~$1–1.5 | 3 | ~$1.80 |
| Imagen alta | ~$3–4 | 8 | ~$4.80 |
| Carrusel de 6 láminas (media) | ~$6–9 | 15 | ~$9 |
| Video 8 s (Veo Fast) | ~$14 | 30 | ~$18 |
| Video 8 s (calidad alta) | ~$58 | 110 | ~$66 |

Paquetes sugeridos: **100 tokens $60 · 500 tokens $270 · 1,500 tokens $750**, con vigencia 45–60 días como el paquete actual.
Regla: **el cliente nunca paga menos del doble del costo real**; así un error de estimación no se come la ganancia.

## 6. "Bóveda de tokens": ¿una sola compra y repartir?

Tu idea (comprar saldo en Higgsfield, Gemini y OpenAI, y que los clientes consuman de ahí) es correcta y es lo que ya hace la plataforma con US$ por hub. Recomendación:
1. **Una bolsa en dólares por proveedor, con tus claves.** Es lo más simple: ya usas `OPENAI_API_KEY`, `GEMINI_API_KEY`, `HIGGSFIELD_API_KEY`. Cada proveedor cobra con el saldo que tú cargas.
2. **Un saldo interno en tokens por hub** (el "monedero"). El cliente compra tokens con Stripe; cada imagen o video descuenta tokens, y tú rellenas los proveedores cuando baje el saldo.
3. **Alerta de saldo bajo** en cada proveedor para que nunca se corte a media entrega.
4. **No revender suscripciones** (Higgsfield mensual, ChatGPT): sus términos suelen prohibir compartir cuentas. Usar siempre la **API de pago por uso**.
5. Sin la contabilidad por dólar (sección 1) esto no se puede hacer. **Es el primer paso técnico.**

## 7. Publicar directo a redes (fase 2)

Henry publica directo en Facebook e Instagram porque tiene una app oficial de Meta. Para hacerlo aquí:
- Crear una **app de Meta** y pasar su **revisión de permisos** (publicar, leer comentarios, leer anuncios). Puede tardar semanas; piden verificación del negocio, política de privacidad y video de demostración.
- Cada cliente conecta su página con un botón "Conectar con Facebook" (inicio de sesión de Meta).
- Guardar el permiso (token) de cada cliente de forma segura y renovarlo.
- Después: botón "Publicar ahora / Programar" en Jefe de Contenido y datos de lectura (alcance, anuncios) para los Jefes.
- Costo: la API de Meta es gratis. Costo real = tiempo de desarrollo y mantenimiento.
Ya tenías esto anotado como pendiente (`project_publicar_directo_redes_pendiente`). Mi sugerencia: **solicitar la revisión de Meta cuanto antes**, porque la espera es el cuello de botella, aunque el botón se programe después.

## 8. Automatización: en qué punto estamos

**Hoy todo es manual.** No hay ninguna tarea programada (`vercel.json` no tiene `crons`). Cada Jefe responde solo cuando la persona abre la página y pide algo.

### Lo que hace falta para automatizar (en orden)
1. **Contabilidad en dólares de imágenes/video** (sección 1). Sin eso un proceso automático puede gastar sin freno. **Prerrequisito.**
2. **Un "motor de tareas" diario:** una tarea programada de Vercel (cron) que cada día revisa qué hubs tienen tareas encendidas y las corre. Va dentro de un archivo de `api/` existente (límite de 12 funciones, o se elimina pasando a Pro).
3. **Resultados guardados en una bandeja** ("Tu Jefe te dejó esto hoy") en el hub, con aviso por correo o WhatsApp. Todo queda **como borrador para aprobar**, nada se publica solo.
4. **Cada tarea con su tope diario en tokens** y un interruptor para el cliente.

### Qué se puede automatizar y cuánto cuesta
| Tarea diaria/semanal | Dificultad | Costo por corrida (aprox.) | Comentario |
|---|---|---|---|
| **Jefe del Faro:** resumen de mercado y competencia | Media | US$0.10–0.40 | Ya genera texto con búsqueda; hay que correrlo solo y guardarlo. |
| **Jefe de Anuncios:** "qué hacer hoy" con recomendación | Alta | US$0.05–0.20 | Necesita leer datos reales de Meta Ads; sin la app de Meta (fase 2), solo con lo que el cliente pegue. |
| **Jefe de Contenido:** ideas del día (solo texto) | **Fácil** | US$0.05–0.15 | La mejor para empezar. |
| Ideas con imagen (3 al día) | Media | US$0.20–0.40 | Gasta tokens de medios: pedir permiso al cliente. |
| Ideas con video | Media-alta | US$1–3 | Solo semanal y opcional. |
| **Jefe 366:** plan del mes y recordatorios | Fácil | US$0.05–0.20 | Ya tiene la memoria del cliente. |
| **Jefe de Resultados/Finanzas:** reporte semanal | Media | US$0.10–0.30 | Con datos que el cliente ya capturó. |
| **Jefe de Agenda:** recordatorios | Fácil | US$0.02 | |

Costo de dejar activos 3–4 procesos de texto diarios por cliente: **~US$5–12 al mes por hub** (≈$90–216 MXN). Hay que sumarlo a los números del plan base.

### Orden recomendado
- **Fase A (1–2 semanas):** contabilidad en dólares de medios + tokens por hub + panel de gasto por Jefe en `/hubs` (así completas el "cuánto cuesta cada Jefe" desde Rancho Seco Deportivo).
- **Fase B:** motor diario con 2 tareas de texto: Ideas del día (Contenido) y Resumen del Faro. Todo en bandeja, como borrador.
- **Fase C:** Stripe de tokens y plan mensual, y pasar a Vercel Pro.
- **Fase D:** app de Meta (publicar, leer anuncios) y entonces el Jefe de Anuncios "qué hacer hoy" con datos reales.
- **Fase E:** imágenes y video automáticos con aprobación previa.

## 9. Decisiones que necesito de Jany
1. ¿El hub de pruebas es **Rancho Seco Deportivo** (el de las capturas)? Ahí se medirá el gasto real.
2. ¿Rango de precio del plan Hub: $699, $799 o $899?
3. ¿El plan **Libre** gratis entra o se prefiere prueba de 7–14 días?
4. ¿Pasamos a Vercel Pro ahora? Es requisito para cobrar sin problemas.
5. ¿Empiezo por la Fase A (medir en dólares imágenes y videos)?
