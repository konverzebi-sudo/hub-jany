// Endpoint server-side que agrupa DOS funciones sin relación (por el límite de 12 Serverless
// Functions del plan Hobby de Vercel -- mismo motivo por el que api/generar-anuncios.js ya
// consolida 5 modos en un solo archivo). Se distinguen por body.modo:
//
// body.modo ausente     -> (original) sugiere gancho + caption al desarrollar una idea del
//                          Jefe de Historias y Contenido.
// body.modo === 'prospeccion' -> (Jefe de Prospección) genera mensajes de primer contacto de
//                          WhatsApp para un lote de leads. Standalone, NO multi-tenant: no lee
//                          ADN de ningún cliente, la oferta/tono los manda el propio front-end.
// body.modo === 'copy'  -> (Jefe de Contenido, editor del post) arma el copy para redes o para
//                          WhatsApp a partir de la idea/borrador que la persona escribió. La marca
//                          (identidad, tono, redes) la manda el front-end leída en vivo del ADN.

const fs = require('fs');
const path = require('path');

const SYSTEM_CONTEXT = `Eres el asistente de contenido de JefesHub, una plataforma de generación de contenido con IA para emprendedores. Tono: mexicano-casual, directo, cercano, con personalidad — nunca corporativo ni acartonado, nunca burlón hacia el cliente.

Vas a recibir una idea cruda para una historia o publicación de redes sociales. Tu trabajo es proponer:
1. Un GANCHO (hook) corto y llamativo para arrancar el video o la historia — máximo 12 palabras, debe generar curiosidad o identificación inmediata.
2. Un CAPTION breve para acompañar la publicación — 1 a 3 líneas, tono cercano, con 2 o 3 emojis estratégicos (solo para dar una pausa visual, nunca uno por línea), un CTA suave si aplica naturalmente y al final 3 hashtags relevantes (sin relleno tipo #viral). Si la idea es de venta o anuncio, el CTA es directo.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto adicional antes ni después, con este formato exacto:
{"gancho": "...", "caption": "..."}`;

const PROMPT_PATH_PROSPECCION = path.join(__dirname, '..', 'prompts', 'system-prompt-jefe-prospeccion.md');
// Tareas simples y cortas (gancho + caption, primer mensaje a un lead): se pueden pasar a un modelo más barato con la variable
// MODELO_SIMPLE en Vercel, tras probar la calidad. Sin la variable sigue igual que siempre (Sonnet 4.6).
const MODELO_SIMPLE = process.env.MODELO_SIMPLE || 'claude-sonnet-4-6';
const MAX_LEADS_POR_LOTE = 15;
const MAX_TEXTO_LARGO = 4000;

let promptProspeccionCache = null;
function cargarPromptProspeccion() {
  if (promptProspeccionCache) return promptProspeccionCache;
  promptProspeccionCache = fs.readFileSync(PROMPT_PATH_PROSPECCION, 'utf-8');
  return promptProspeccionCache;
}

const WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS = 20;
const hits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_REQUESTS;
}

function extractJson(text) {
  if (!text) return null;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch (err) {
    return null;
  }
}

function extractJsonArray(text) {
  if (!text) return null;
  const limpio = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    const parsed = JSON.parse(limpio);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    // sigue al fallback
  }
  const match = limpio.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    return null;
  }
}

function truncar(str, limite) {
  if (!str) return '';
  const texto = str.toString();
  return texto.length > limite ? texto.slice(0, limite) + '\n[...recortado...]' : texto;
}

async function llamarClaude(system, userMessage, maxTokens) {
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODELO_SIMPLE,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });
  const data = await anthropicRes.json();
  return { ok: anthropicRes.ok, status: anthropicRes.status, data };
}

// ---------- modo ausente: sugerir gancho + caption (Jefe de Historias y Contenido) ----------

async function manejarModoSugerirContenido(body, res) {
  const { idea } = body || {};
  if (!idea || !idea.trim()) {
    return res.status(400).json({ error: 'Falta la idea.' });
  }

  const { ok, status, data } = await llamarClaude(SYSTEM_CONTEXT, 'Idea: ' + idea, 300);
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJson(text);
  if (!parsed || !parsed.gancho) {
    return res.status(502).json({ error: 'No se pudo interpretar la sugerencia del modelo.' });
  }

  return res.status(200).json({ gancho: parsed.gancho, caption: parsed.caption || '' });
}

// ---------- modo 'copy': copy para redes o WhatsApp desde la idea del post ----------

const COPY_SISTEMA = `Escribes los posts de una marca como si los escribiera la persona dueña, de su puño y letra, para su gente.
Voz natural y real: frases cortas, como se habla, con la personalidad y el tono que te pasen de la marca.
Prohibido sonar a robot o a IA: nada de "descubre", "sumérgete", "en el mundo de", "no es solo X, es Y", "¿Sabías que…?" de arranque,
listas perfectas de beneficios, signos de admiración en cada frase ni palabras rimbombantes. Nada de comillas ni explicaciones.
Usa SOLO los datos que te den (no inventes precios, fechas, promociones ni direcciones).
Entrega únicamente el texto final, listo para pegar.`;

function armarPeticionCopy(body) {
  const canal = body.canal === 'whatsapp' ? 'whatsapp' : 'redes';
  const base = truncar((body.base || '').trim(), MAX_TEXTO_LARGO);
  const titulo = truncar((body.titulo || '').trim(), 300);
  const marca = truncar((body.marca || '').trim(), MAX_TEXTO_LARGO);
  if (!base && !titulo) return { error: 'Escribe primero la idea del post.' };
  const reglas = canal === 'whatsapp'
    ? `Es para WhatsApp (estado o lista de difusión): como un mensaje a una sola persona. De 2 a 5 líneas cortas, máximo 2 emojis,
SIN hashtags, y cierra con una sola invitación sencilla a responder o escribir.`
    : `Es para redes (Instagram, Facebook, TikTok): un arranque que enganche en la primera línea, 2 a 5 líneas cortas con espacio entre
ideas, máximo 3 emojis si van naturales, y un cierre con una invitación sencilla. Al final, en su propia línea, de 5 a 8 hashtags que
propongas tú: mezcla los de la marca (si te los dan), los del tema y alguno local o de búsqueda si aplica. Sin hashtags dentro del texto.`;
  const usuario = [
    marca ? 'DATOS DE LA MARCA (del ADN):\n' + marca : '',
    titulo ? 'TÍTULO DEL POST: ' + titulo : '',
    'IDEA O BORRADOR (úsalo como base; si ya está escrito, mejóralo sin perder lo que quiso decir):\n' + (base || titulo),
    'REGLAS DEL CANAL:\n' + reglas,
  ].filter(Boolean).join('\n\n');
  return { canal, sistema: COPY_SISTEMA, usuario };
}

async function manejarModoCopy(body, res) {
  const pet = armarPeticionCopy(body);
  if (pet.error) return res.status(400).json({ error: pet.error });
  const { ok, status, data } = await llamarClaude(pet.sistema, pet.usuario, 700);
  if (!ok) return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  const texto = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
    .replace(/^["“”]+|["“”]+$/g, '');
  if (!texto) return res.status(502).json({ error: 'No salió el copy. Intenta de nuevo.' });
  return res.status(200).json({ texto });
}

// ---------- modo 'prospeccion': mensajes de primer contacto de WhatsApp (Jefe de Prospección) ----------

async function manejarModoProspeccion(body, res) {
  const leadsEntrada = Array.isArray(body.leads) ? body.leads : [];
  const oferta = truncar(body.oferta, MAX_TEXTO_LARGO);
  const tono = truncar(body.tono, MAX_TEXTO_LARGO);

  if (leadsEntrada.length === 0) {
    return res.status(400).json({ error: 'Falta el lote de negocios a generar.' });
  }
  if (leadsEntrada.length > MAX_LEADS_POR_LOTE) {
    return res.status(400).json({ error: `Máximo ${MAX_LEADS_POR_LOTE} negocios por lote.` });
  }

  const lote = leadsEntrada.map((l, i) => ({
    id: (l && l.id) ? l.id.toString() : `lead${i + 1}`,
    nombre: (l && l.nombre) ? l.nombre.toString().trim() : 'Negocio sin nombre',
    giro: (l && l.giro) ? l.giro.toString().trim() : '',
    motivo: (l && l.motivo) ? l.motivo.toString().trim() : '',
    potencial: (l && l.potencial) ? l.potencial.toString().trim() : '',
  }));

  const bloqueOferta = 'OFERTA/PAQUETE:\n' + (oferta || '(no se especificó -- usa un beneficio genérico creíble sin inventar detalles de precio ni producto)');
  const bloqueTono = 'TONO Y EJEMPLOS:\n' + (tono || '(no se especificó -- usa un tono casual, cercano, mexicano, de tú)');
  const bloqueLote = 'LOTE DE NEGOCIOS (' + lote.length + '):\n' + lote.map((l, i) =>
    `${i + 1}. id="${l.id}"\n   Nombre: ${l.nombre}\n   Giro: ${l.giro || 'sin especificar'}\n   Motivo: ${l.motivo || 'sin especificar'}\n   Potencial: ${l.potencial || 'sin especificar'}`
  ).join('\n');

  const system = [cargarPromptProspeccion(), bloqueOferta, bloqueTono].join('\n\n');
  const userMessage = bloqueLote + '\n\nGenera el mensaje de primer contacto de WhatsApp para cada uno, en el formato JSON (array) indicado, mismo orden y mismo "id".';

  const { ok, status, data } = await llamarClaude(system, userMessage, Math.min(4000, 300 + lote.length * 220));
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJsonArray(text);
  if (!parsed || parsed.length === 0) {
    return res.status(502).json({
      error: data.stop_reason === 'max_tokens'
        ? 'La respuesta quedó incompleta. Intenta con menos negocios por lote.'
        : 'No se pudo interpretar la respuesta del modelo.',
    });
  }

  const mensajes = parsed.map((d, i) => ({
    id: (d && d.id) ? d.id.toString() : (lote[i] ? lote[i].id : `lead${i + 1}`),
    mensaje: (d && d.mensaje) ? d.mensaje.toString().trim() : '',
  }));

  return res.status(200).json({
    mensajes,
    usage: { inputTokens: data.usage?.input_tokens || 0, outputTokens: data.usage?.output_tokens || 0 },
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .toString()
    .split(',')[0]
    .trim();
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Demasiadas solicitudes, espera unos minutos.' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
  }

  const body = req.body || {};

  try {
    if (body.modo === 'prospeccion') return await manejarModoProspeccion(body, res);
    if (body.modo === 'copy') return await manejarModoCopy(body, res);
    return await manejarModoSugerirContenido(body, res);
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
};
module.exports.armarPeticionCopy = armarPeticionCopy;
