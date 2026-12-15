# Jefe de Diseño con IA: videos y ahorro de tokens

Investigación del 1 dic 2026. Los precios salen de búsquedas en internet (fuentes de terceros que **no se contradicen del todo**).
Antes de comprar o presupuestar, confirmar en la página oficial. No se usó ninguna cifra sin fuente.

## 1. Videos: orden recomendado

1. **Gemini (Veo) primero.** Es de Google, tiene API de pago por uso y el costo por segundo de video es el más bajo y claro.
2. **Higgsfield después.** Junta varios modelos de video (Sora, Veo, Kling, Hailuo y otros) con una sola cuenta.

### Paso a paso: conectar Gemini (Veo)

1. Entrar a Google AI Studio (`aistudio.google.com`) con la cuenta de Google de la marca.
2. Activar facturación (pago por uso). Sin facturación, Veo no genera.
3. Crear una clave de API (botón "Get API key"). **No pegarla en el código ni en el chat.**
4. En Vercel: Settings → Environment Variables → agregar `GEMINI_API_KEY` con la clave (solo en Production).
5. Revisar en `ai.google.dev` qué modelo de video está activo. Una fuente dice que los modelos Veo 3.1 de vista previa se retiraban el 22 oct 2026 y que los reemplaza un modelo nuevo; **verificar esto antes de programar**.
6. Programar: una función nueva para video **dentro de un archivo que ya existe en `api/`** (el límite de Vercel Hobby es 12 funciones). Flujo: enviar la petición, recibir un identificador de operación, consultarla cada pocos segundos hasta que termine y devolver el enlace del video.
7. Probar primero con 720p y clip corto (5 s), que es lo más barato.

### Paso a paso: conectar Higgsfield (después de Gemini)

1. Crear la cuenta en `higgsfield.ai`. **La API es una cuenta aparte**, con saldo en dólares de pago por uso (no es lo mismo que la suscripción de créditos).
2. Cargar saldo en la consola de la API y crear una clave.
3. En Vercel agregar `HIGGSFIELD_API_KEY` (solo Production). Nunca en el código.
4. Documentación oficial: `docs.higgsfield.ai`. Confirmar la dirección base del servidor (hay fuentes que dan dos distintas: `api.higgsfield.ai` y `platform.higgsfield.ai`).
5. Flujo asíncrono: se manda el trabajo, se recibe un identificador y se consulta su estado hasta que quede listo. Igual que Gemini, va dentro de un archivo de `api/` existente.

### Precios (aproximados, verificar en la página oficial)

| Opción | Lo que dicen las fuentes | Nota |
|---|---|---|
| Gemini · Veo 3.1 Lite | ~$0.05/s (720p), ~$0.08/s (1080p) | Lo más barato de Google. Una fuente lo lista más bajo ($0.03/s en 720p, sin audio). |
| Gemini · Veo 3.1 Fast | ~$0.10/s (720p), ~$0.12/s (1080p) | Equilibrio precio/calidad. |
| Gemini · Veo 3.1 Standard | ~$0.40/s (720p–1080p), con audio | Máxima calidad de Veo. |
| Higgsfield | Suscripción desde ~$15–19/mes con créditos; API de pago por uso por segundo. **Cifras en conflicto entre fuentes.** | Ver `higgsfield.ai/pricing` y `docs.higgsfield.ai`. |
| Kling 3.0 (vía Higgsfield u otro) | ~$0.09–0.14/s | Buena calidad para anuncios cortos. |
| Hailuo (MiniMax) | ~$0.04/s (768p), ~$0.08/s (1080p) | Muy barato; calidad variable. |
| Runway gen4_turbo | ~$0.05/s | Documentado por Runway; API con créditos de $0.01. |
| Luma Ray2 | ~$0.75/s (540p) en Bedrock | Caro para lo que cuesta. Evitar para este Jefe. |

Costos aproximados de un video de 8 s: Veo Lite ≈ $0.40 · Veo Fast ≈ $0.80 · Kling ≈ $0.72–1.12 · Veo Standard ≈ $3.20 (720p en Veo; Kling sin resolución confirmada). Son cálculos con las cifras de arriba, no precios confirmados.

### Estado del código (1 dic 2026)

- Ya está listo en `api/consultor-financiero.js` (agente `diseno-video`): dos pasos, iniciar y consultar. Devuelve el video en base64 si pesa menos de 4 MB.
- **Desactivado**: sin `GEMINI_API_KEY` responde 503. El botón Video del panel sigue deshabilitado hasta encenderlo.
- Modelo: variable `GEMINI_VIDEO_MODEL` (por defecto `veo-3.1-generate-preview`, que la documentación dice que se apagó el 22 oct 2026). **Antes de encender, poner el modelo activo** (por ejemplo `gemini-omni-1.1-flash`, según la documentación).
- Sin probar contra la API real: falta la clave y el modelo confirmado.

## 2. Propuesta de ahorro de tokens (sin bajar calidad)

El chat del Productor **ya usa caché de prompts** de Anthropic (`api/_lib/cache-claude.js`) y ya recorta el historial (`MAX_MESSAGES`). Lo que sigue es lo que más pesa en este Jefe: **las imágenes**, que cuestan más que el texto.

1. **Banco de referencias a 768 px** (no 1024). Menos imagen por llamada, misma guía de estilo. *(Cambio pequeño; pendiente de probar.)*
2. **Muestra de letras cacheada por hub.** Hoy se vuelve a dibujar en cada imagen. Guardarla una vez en storage (`<hub>:productor-letras`) y reutilizarla.
3. **No regenerar lo ya aprobado.** Si ya hay una imagen guardada en el post, mostrarla y regenerar solo si la persona lo pide.
4. **Carrusel:** las láminas 2 en adelante ya usan la portada como guía; no mandarla completa otra vez, solo lo necesario.
5. **Tope y saldo ya existen** (`IMGGEN_DAILY_CAP` y tope de tokens por hub). Ajustar el límite diario por hub si hace falta, no por imagen.
6. **Medir antes de cambiar:** registrar cuántos tokens de entrada y de imagen usa cada llamada (la respuesta de OpenAI y de Claude ya los trae) y revisar por hub cada semana.

Lo que **no** conviene: quitar la foto de referencia o bajar calidad del modo "Dejar mi foto tal cual". Ahí está el valor del Jefe.

## 3. Pendientes

- Verificar precios en las páginas oficiales de Google y Higgsfield.
- Confirmar qué modelo Veo sigue activo (ver paso 5 de Gemini).
- Decidir si el video entra en el Jefe antes de la imagen de extra (hoy el material extra acepta solo imagen).
