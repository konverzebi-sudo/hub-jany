// Endpoint server-side para el "agente vivo" del Jefe Finanzas — chat CON memoria (recibe el
// historial completo en `messages`, mismo patron que api/consultor-366.js, porque
// la Messages API no guarda estado en servidor). Ademas del ADN, cada llamada manda un bloque de
// contexto extra: los datos que el usuario ya tiene llenados en las 5 calculadoras de
// consultor-financiero.html (`datosCalculadora`), recalculado en vivo en cada turno.
//
// Prompt fijo, generico, compartido por todas las marcas -- mismo patron que
// api/jefe-conversion.js y api/consultor-radar.js. El prompt original ya no tenia
// ningun dato de negocio de JefesHub hardcodeado (solo formulas y tono), asi que se
// reuso tal cual como plantilla generica. Lo unico que cambia por cliente es el
// CONTEXTO DEL NEGOCIO (construirContextoNegocio, mas abajo), cargado en tiempo real
// desde el ADN de cada marca -- no hace falta un archivo .md por marca.
//
// FUSION con el Jefe de Producción de Video (por el límite de 12 Serverless Functions del
// plan Hobby de Vercel, ya estábamos en 12/12 -- ver commit "Consolida endpoints..."). A
// diferencia de la fusión de api/consultor-366.js (que se distingue por la FORMA del
// body), aquí ambos agentes reciben `messages`, así que se distinguen por un campo explícito
// `agente` en el body: ausente o 'financiero' => Jefe Finanzas (rama original, sin tocar);
// 'diseno' => Jefe de Producción de Video (rama nueva, prompt y contexto propios, ver
// PROMPT_PATH_DISENO / construirContextoDiseno más abajo). Cada rama es independiente.
//
// Segunda fusión: 'metaads' => Agente Analista de Meta Ads (módulo "Resultados en Campañas" del Jefe de Resultados (antes Jefe de Mejora Constante)).
// Mismo patron de discriminador. A diferencia de financiero/diseno, este agente no vive de
// datos del ADN sino del reporte CSV que el usuario sube/pega en la página -- se manda fresco
// en cada llamada como `reporteCsv` (mismo patron que `datosCalculadora` de Jefe Finanzas, NO
// se acumula en `messages` para no inflar el historial). Necesita maxTokens mucho mas alto
// porque el entregable por defecto (Modo 1) es un dashboard HTML completo -- ver maxDuration:60
// agregado a esta funcion en vercel.json.
//
// Tercera fusión: 'diseno-imagen' => Generador de Imágenes del Jefe de Producción de Video.
// No es chat (no manda `messages`, manda `prompt` suelto) y no usa Anthropic sino la API de
// imágenes de OpenAI (OPENAI_API_KEY, variable de entorno propia -- ver .env.example). Por eso
// se despacha ANTES de los checks de ANTHROPIC_API_KEY/`messages` en el handler, que solo
// aplican a las 3 ramas de chat. Tope duro diario por marca (IMGGEN_DAILY_CAP) para controlar
// costo -- se cuenta en kv_store con una key fechada, mismo patron de storage que el resto del
// archivo, sin tabla nueva.

const fs = require('fs');
const path = require('path');
const { sql } = require('@vercel/postgres');
const { sumarAlMes, sumarMedio, usdImagen, usdVideoSegundo } = require('./_lib/uso-mensual');
const { COMBOS, descripcionLetras, reglasEstilo } = require('./_lib/marca-estilo');
const { revisar: revisarSaldo, cobrar: cobrarSaldo } = require('./_lib/saldo');
const { systemConCache, historialConCache, camposUso } = require('./_lib/cache-claude');
const { conLector: lectorMemoria366, formatearFicha366 } = require('./_lib/memoria-366');
const { formatearCampanaSeleccionada } = require('./_lib/campana-temporada');
const { JEFES_CONECTABLES, formatearJefe, leerEnfoque, resolverSeleccion } = require('./_lib/enfoque');
// Catálogo de estilos de imagen (27, tal cual; js/estilos-imagen.js).
const ESTILOS_IMAGEN = require('../js/estilos-imagen.js');
// Los marcadores del catálogo los completa el servidor: colores y letra vienen del ADN de la marca; la frase, de la descripción.
function completarMarcadores(texto, frase) {
  return texto
    .replace(/\[COLORES DE MI MARCA\]/g, 'los colores principales de la marca (los del ADN)')
    .replace(/\[LETRA DE MI MARCA\]/g, 'la tipografía de la marca (la del ADN)')
    .replace(/\[ESCRIBE AQUÍ TU FRASE\]/g, frase ? `«${frase.slice(0, 200)}»` : 'la frase que indique la persona');
}

const PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-consultor-financiero.md');
const DEFAULT_CLIENTE = 'jefeshub';

const PROMPT_PATH_DISENO = path.join(__dirname, '..', 'prompts', 'system-prompt-jefe-diseno.md');
const DEFAULT_CLIENTE_DISENO = 'rancho-seco'; // unica marca donde se activa por ahora
const MAX_MESSAGES_DISENO = 16;

const PROMPT_PATH_METAADS = path.join(__dirname, '..', 'prompts', 'system-prompt-analista-metaads.md');
const DEFAULT_CLIENTE_METAADS = 'rancho-seco'; // unica marca donde se activa por ahora
const MAX_MESSAGES_METAADS = 12; // conversacion corta -- el reporte va aparte en reporteCsv, no aqui
const REPORT_CHAR_LIMIT = 140000; // reportes CSV reales caben comodos; solo protege contra abuso

const DEFAULT_CLIENTE_IMGGEN = 'rancho-seco'; // unica marca donde se activa por ahora
const IMGGEN_DAILY_CAP = 15; // tope duro por marca por dia -- ajustable segun costo real observado
// Mismo modelo que usa ChatGPT para crear imágenes (alias de OpenAI) y calidad alta. Se puede cambiar sin tocar código
// con las variables IMGGEN_MODEL / IMGGEN_QUALITY (low | medium | high). Si la cuenta aún no tiene acceso al modelo, se usa el de respaldo.
// Nombres vigentes según la documentación de OpenAI (1 dic 2026). gpt-image-1 ya se apagó: la API responde "does not exist".
const IMGGEN_MODEL = process.env.IMGGEN_MODEL || 'gpt-image-2.6-sunburst';
const IMGGEN_MODEL_RESPALDO = 'gpt-image-2';
// Para las medidas exactas (4:5 y 9:16) hace falta un modelo que acepte medidas libres; se cambia con IMGGEN_MODEL_MEDIDA.
const IMGGEN_MODEL_MEDIDA = process.env.IMGGEN_MODEL_MEDIDA || 'gpt-image-2';
const IMGGEN_SIZE = '1024x1024';
const IMGGEN_SIZE_VERTICAL = '1024x1536'; // lo más cercano a un reel (9:16) que da gpt-image-1
// Medida a la medida (múltiplos de 16, como piden los modelos nuevos de OpenAI) con la proporción exacta de cada red:
// así casi no se recorta y el texto no se pierde. Si el modelo no las acepta, se usa la medida fija de arriba.
// Zona segura oficial de Meta para 9:16 (Reels e Historias de Instagram y Facebook): 14% arriba, 35% abajo y 6% a cada lado.
// La imagen se hace a tamaño de Reel (1080×1920): lo de arriba y lo de abajo es solo relleno; la información va en el centro.
const ZONA_REEL = 'ZONA SEGURA DE REEL (medidas oficiales de Meta para 9:16 en Instagram y Facebook, y además el recorte a 4:5 del feed de Facebook, a 4:5 del mosaico y a 3:4 de la cuadrícula del perfil, que se comen ≈15% arriba y ≈15% abajo): deja libres el 18% superior (≈346 px), el 35% inferior (≈672 px) y el 8% de cada lado (≈86 px). TODO lo importante (titular, texto, rostro, producto, logotipo) va dentro del área central de ≈907×902 px (de 346 a 1248 px de alto), y el titular empieza por debajo del 20% de la altura. Arriba y abajo solo continúa el fondo o la escena como relleno, sin texto, logotipo, rostros ni objetos clave, para que al publicarlo como Reel, Historia o post no se corte nada.';
const ZONA_CUADRADO = 'ZONA SEGURA 1:1 (1080×1080): deja libre el 10% de cada lado (≈108 px) y el 8% arriba y abajo (≈86 px), porque el perfil de Instagram recorta los lados a 3:4. Titular, texto, logotipo, rostros y producto van COMPLETOS dentro del área central de ≈864×908 px; nunca un texto pegado ni cortado en una orilla.';
const ZONA_VERTICAL45 = 'ZONA SEGURA 4:5 (1080×1350): deja libre el 8% de cada lado (≈86 px), el 12% arriba y el 12% abajo (≈162 px); el perfil lo recorta a 3:4 y Facebook, al juntar varias fotos en un mosaico, las recorta a cuadrado quitando el 10% de arriba y de abajo. Titular, texto, logotipo, rostros y producto van COMPLETOS dentro del área central de ≈908×1026 px; nunca un texto pegado ni cortado en una orilla, y el titular nunca en la franja superior.';
const IMGGEN_SIZE_EXACTA = { carrusel: '1088x1360', post: '1088x1360', historia: '1088x1920', portada: '1088x1920', reel: '1088x1920' };
const IMGGEN_FORMATOS_CUADRADOS = ['carrusel', 'imagen']; // el resto (reel, video, historia, campaña) sale vertical
// Debe reflejar los mismos ids/fuentes que FONT_COMBOS en ADN.html (paso "Logo y Colores").
// Combinación de letras del ADN (paso Logo y Colores): [títulos, texto].
const IMGGEN_QUALITY = ['low', 'medium', 'high'].includes(process.env.IMGGEN_QUALITY) ? process.env.IMGGEN_QUALITY : 'medium'; // calidad media por defecto (decisión de Jany); IMGGEN_QUALITY en Vercel la sobrescribe
// Imagen de referencia opcional (como subir una foto en ChatGPT): el front la reduce a ~1024px antes de
// mandarla en base64; este tope protege el limite de 4.5 MB del cuerpo de una funcion en Vercel.
const IMGGEN_REF_TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const IMGGEN_REF_MAX_B64 = 3500000;
const IMGGEN_LOGO_MAX_B64 = 700000; // el logo del ADN se guarda a ~400px; si pesa más, no se manda

const CONTEXT_CHAR_LIMIT = 6000;
const CALC_CHAR_LIMIT = 14000; // foco + negocio + todos los productos + detalle del foco
const MAX_MESSAGES = 16; // antes 40: cada turno reenviaba todo el historial; 16 conserva el hilo y abarata

let fixedPromptCache = null;
function cargarPromptFijo() {
  if (fixedPromptCache) return fixedPromptCache;
  fixedPromptCache = fs.readFileSync(PROMPT_PATH, 'utf-8');
  return fixedPromptCache;
}

let fixedPromptDisenoCache = null;
function cargarPromptDiseno() {
  if (fixedPromptDisenoCache) return fixedPromptDisenoCache;
  fixedPromptDisenoCache = fs.readFileSync(PROMPT_PATH_DISENO, 'utf-8');
  return fixedPromptDisenoCache;
}

let fixedPromptMetaAdsCache = null;
function cargarPromptMetaAds() {
  if (fixedPromptMetaAdsCache) return fixedPromptMetaAdsCache;
  fixedPromptMetaAdsCache = fs.readFileSync(PROMPT_PATH_METAADS, 'utf-8');
  return fixedPromptMetaAdsCache;
}

// Rate limit en memoria (por IP). Mas permisivo que una pregunta suelta porque un diagnostico
// guiado completo (Situacion Actual -> Simulador) toma varios turnos de conversacion.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40;
const hits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_REQUESTS;
}

// ---------- lectura de storage (mismo shape que api/storage/[key].js / window.storage) ----------

let tableEnsured = false;
async function ensureTable() {
  if (tableEnsured) return;
  await sql`CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  tableEnsured = true;
}

async function leerJSON(key) {
  await ensureTable();
  const { rows } = await sql`SELECT value FROM kv_store WHERE key = ${key}`;
  if (!rows[0] || rows[0].value == null) return null;
  try {
    return JSON.parse(rows[0].value);
  } catch (err) {
    return null;
  }
}

async function escribirJSON(key, valor) {
  await ensureTable();
  const value = JSON.stringify(valor);
  const json = JSON.stringify(value);
  await sql`
    INSERT INTO kv_store (key, value, updated_at)
    VALUES (${key}, ${json}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = ${json}::jsonb, updated_at = now()
  `;
}

// Créditos de imágenes / video / voz por herramienta (no bloquea la respuesta si falla).
async function registrarUsoMedio(clienteId, item) {
  try {
    const key = `${clienteId}:uso-medios-mensual`;
    await escribirJSON(key, sumarMedio(await leerJSON(key).catch(() => null), { date: new Date().toISOString(), ...item }));
  } catch (err) { /* nada */ }
}

async function registrarUsoTokens(clienteId, endpoint, usage) {
  try {
    const key = `${clienteId}:uso-tokens-log`;
    const items = (await leerJSON(key)) || [];
    items.push({ date: new Date().toISOString(), endpoint, ...camposUso(usage) });
    await escribirJSON(key, items.slice(-500));
    // Resumen mensual permanente (el registro de arriba solo guarda los últimos 500 usos).
    const keyMes = `${clienteId}:uso-tokens-mensual`;
    await escribirJSON(keyMes, sumarAlMes(await leerJSON(keyMes).catch(() => null), items[items.length - 1]));
    // Descuenta el costo real de esta llamada del tope del hub (api/_lib/saldo.js).
    await cobrarSaldo(clienteId, items[items.length - 1], leerJSON, escribirJSON);
  } catch (err) {
    // No bloquear la respuesta al usuario si falla el registro de uso.
  }
}

function truncar(str, limite) {
  if (!str) return str;
  return str.length > limite ? str.slice(0, limite) + '\n[...recortado...]' : str;
}

// ---------- formateo del CONTEXTO DEL NEGOCIO a partir del ADN ----------

function formatearIdentidad(d) {
  if (!d) return null;
  const lineas = [];
  if (d.nombre) lineas.push(`Nombre: ${d.nombre}`);
  if (d.giro_categoria || d.giro_texto) lineas.push(`Giro: ${d.giro_texto || d.giro_categoria}`);
  if (d.producto_estrella) lineas.push(`Producto estrella: ${d.producto_estrella}`);
  if (lineas.length === 0) return null;
  return 'IDENTIDAD DEL NEGOCIO:\n' + lineas.join('\n');
}

function formatearGrupos(grupos) {
  if (!Array.isArray(grupos) || grupos.length === 0) return null;
  return 'GRUPOS DE NEGOCIO YA DEFINIDOS:\n' + grupos.map((g) => `- ${g.nombre}`).join('\n');
}

function formatearCatalogo(items, grupos) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const nombrePorGrupo = {};
  (grupos || []).forEach((g) => { nombrePorGrupo[g.id] = g.nombre; });
  const lineas = items
    .filter((p) => p && p.nombre)
    .map((p) => {
      const partes = [p.nombre];
      if (p.tipo) partes.push(p.tipo);
      if (p.grupo_id && nombrePorGrupo[p.grupo_id]) partes.push(`grupo: ${nombrePorGrupo[p.grupo_id]}`);
      if (p.precio != null && p.precio !== '') partes.push(`precio $${p.precio}`);
      if (p.costo != null && p.costo !== '') partes.push(`costo $${p.costo}`);
      return '- ' + partes.join(' · ');
    });
  if (lineas.length === 0) return null;
  return 'CATÁLOGO DE PRODUCTOS:\n' + lineas.join('\n');
}

function formatearMetricasFinancieros(m, f) {
  const lineas = [];
  if (m) {
    if (m.ticket_promedio) lineas.push(`Ticket promedio: $${m.ticket_promedio}`);
    if (m.num_ventas_mes) lineas.push(`Ventas al mes: ${m.num_ventas_mes}`);
    if (m.tasa_conversion_pct) lineas.push(`Tasa de conversión: ${m.tasa_conversion_pct}%`);
  }
  if (f) {
    if (f.margen_bruto_pct) lineas.push(`Margen bruto: ${f.margen_bruto_pct}%`);
    if (f.costo_variable_pct) lineas.push(`Costo variable: ${f.costo_variable_pct}%`);
  }
  if (lineas.length === 0) return null;
  return 'MÉTRICAS Y FINANCIEROS YA CARGADOS:\n' + lineas.join('\n');
}

async function construirContextoNegocio(clienteId) {
  const [identidad, catalogo, grupos, metricas, financieros] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.metricas`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.financieros`).catch(() => null),
  ]);

  const bloques = [
    formatearIdentidad(identidad),
    formatearGrupos(grupos),
    formatearCatalogo(catalogo, grupos),
    formatearMetricasFinancieros(metricas, financieros),
  ].filter(Boolean);

  if (bloques.length === 0) {
    return 'CONTEXTO DEL NEGOCIO: el ADN de esta marca todavía no tiene datos financieros guardados.';
  }
  return 'CONTEXTO DEL NEGOCIO (ya cargado del ADN):\n\n' + truncar(bloques.join('\n\n'), CONTEXT_CHAR_LIMIT);
}

// ---------- formateo del CONTEXTO DE LA CALCULADORA (lo que manda el frontend) ----------

function formatearDatosCalculadora(datos) {
  if (!datos || typeof datos !== 'object') {
    return 'CONTEXTO DE LA CALCULADORA: el usuario todavía no ha llenado ninguna de las 5 calculadoras de esta página.';
  }
  let json;
  try {
    json = JSON.stringify(datos, null, 0);
  } catch (err) {
    return 'CONTEXTO DE LA CALCULADORA: no se pudo leer el estado actual.';
  }
  return 'CONTEXTO DE LA CALCULADORA (datos y resultados que el usuario ya tiene llenados ahora mismo en las 5 calculadoras -- úsalos, no los vuelvas a preguntar):\n\n' + truncar(json, CALC_CHAR_LIMIT);
}

// ---------- formateo del CONTEXTO DEL NEGOCIO para el Jefe de Producción de Video ----------
// Campos propios (no reutiliza los formatters de arriba, que están atados a la forma de
// datos financieros) -- mismo patron de lectura del ADN que api/jefe-conversion.js.

function formatearTonoDiseno(d) {
  if (!d) return null;
  const lineas = [];
  if (Array.isArray(d.tonos) && d.tonos.length) lineas.push(`Tonos: ${d.tonos.join(', ')}`);
  if (Array.isArray(d.palabras_si) && d.palabras_si.length) lineas.push(`Palabras que sí usa: ${d.palabras_si.join(', ')}`);
  if (Array.isArray(d.palabras_no) && d.palabras_no.length) lineas.push(`Palabras que NO usa: ${d.palabras_no.join(', ')}`);
  if (lineas.length === 0) return null;
  return 'TONO DE MARCA:\n' + lineas.join('\n');
}

function formatearAudienciasDiseno(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((a) => a && (a.nombre || a.ocupacion))
    .map((a, i) => {
      const l = [`Audiencia ${i + 1}: ${a.nombre || '(sin nombre)'}`];
      if (a.miedo_deseo) l.push(`  Miedo/deseo: ${a.miedo_deseo}`);
      if (a.objecion_comun) l.push(`  Objeción más común: ${a.objecion_comun}`);
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'CLIENTE IDEAL (audiencias del ADN):\n' + bloques.join('\n\n');
}

function formatearCatalogoDiseno(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const lineas = items
    .filter((p) => p && p.nombre)
    .map((p) => {
      const partes = [p.nombre];
      if (p.tipo) partes.push(p.tipo);
      if (p.notas) partes.push(`notas: ${p.notas}`);
      return '- ' + partes.join(' · ');
    });
  if (lineas.length === 0) return null;
  return 'CATÁLOGO DE PRODUCTOS:\n' + lineas.join('\n');
}

// Ficha del producto o campaña que la persona eligió arriba (pastilla de foco o @): lo que el Jefe 366 y el Jefe de
// Temporada tienen guardado de ese producto (qué vendemos, comunicación, perfil del cliente) o de esa campaña. Es la
// base para diseñar: a quién le hablamos, sus miedos y deseos, las frases maestras. Nunca rompe el chat: si algo
// falla o no hay ficha, regresa null y el Jefe sigue solo con el ADN.
async function construirFichaProductoDiseno(clienteId, sel, lim) {
  const L = Object.assign({ producto: 2500, comunicacion: 3500, perfil: 2500, campana: 5000 }, lim || {});
  const { productoId, campanaId } = sel || {};
  if (!productoId && !campanaId) return null;
  const bloques = [];
  try {
    const memoria366 = lectorMemoria366(leerJSON);
    if (productoId) {
      const catalogo = await leerJSON(`${clienteId}:catalogo-productos`).catch(() => null);
      const producto = await memoria366.resolverProducto(clienteId, catalogo, productoId).catch(() => null);
      if (producto) {
        const detalle = await memoria366.construirDetalle366(clienteId, producto.nombre, producto.uid, { producto: L.producto, comunicacion: L.comunicacion, sistema: 0 }).catch(() => null);
        const perfiles = await memoria366.leerLista366(clienteId, 'brand-book.366-perfil-cliente', 'brand-book.evergreen-perfil-cliente').catch(() => []);
        const nombreMin = String(producto.nombre || '').toLowerCase();
        const miPerfil = perfiles.find((p) => p && ((producto.uid && p.producto_uid === producto.uid)
          || (p.producto_relacionado && String(p.producto_relacionado).toLowerCase().includes(nombreMin))));
        bloques.push(`PRODUCTO O SERVICIO ELEGIDO: ${producto.nombre}`);
        if (detalle) bloques.push(detalle);
        if (miPerfil) bloques.push('PERFIL DE CLIENTE DE ESTE PRODUCTO (quién compra, miedos, deseos, dolores, objeciones y cómo hablarle):\n' + formatearFicha366(miPerfil, L.perfil));
      }
    }
    if (campanaId) {
      const campanas = await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null);
      const camp = Array.isArray(campanas) ? campanas.find((c) => c && c.id === campanaId) : null;
      const texto = formatearCampanaSeleccionada(camp);
      if (texto) bloques.push('CAMPAÑA DE TEMPORADA ELEGIDA (úsala como base: urgencia real, mensaje elegido, frases y objeciones de esta campaña):\n' + truncar(texto, L.campana));
    }
  } catch (e) {
    return null;
  }
  return bloques.length ? 'FICHA DEL PRODUCTO O CAMPAÑA ELEGIDOS (del Jefe 366 y el Jefe de Temporada; es la base de todo lo que diseñes):\n\n' + bloques.join('\n\n') : null;
}

async function construirContextoDiseno(clienteId, sel) {
  const [identidad, tono, audiencia, catalogo, ficha] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.audiencia`).catch(() => null),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    construirFichaProductoDiseno(clienteId, sel),
  ]);

  const bloques = [
    formatearIdentidad(identidad),
    formatearTonoDiseno(tono),
    formatearAudienciasDiseno(audiencia),
    formatearCatalogoDiseno(catalogo),
  ].filter(Boolean);

  if (bloques.length === 0 && !ficha) {
    return 'CONTEXTO DEL NEGOCIO: el ADN de esta marca todavía no tiene datos guardados.';
  }
  const adn = bloques.length ? 'CONTEXTO DEL NEGOCIO (ya cargado del ADN):\n\n' + truncar(bloques.join('\n\n'), CONTEXT_CHAR_LIMIT) : '';
  return [adn, ficha].filter(Boolean).join('\n\n');
}

// ---------- formateo del CONTEXTO DEL NEGOCIO para el Agente Analista de Meta Ads ----------
// Solo lo minimo que pide el Documento Maestro (seccion 2): cliente ideal, oferta, ticket,
// objetivo -- para que el agente no lo vuelva a preguntar si ya esta en el ADN. A diferencia
// de financiero/diseno, este agente vive del CSV, no del ADN, asi que este bloque es opcional.

function formatearNegocioMetaAds(identidad, metricas) {
  const lineas = [];
  if (identidad?.nombre) lineas.push(`Nombre: ${identidad.nombre}`);
  if (identidad?.giro_texto || identidad?.giro_categoria) lineas.push(`Giro: ${identidad.giro_texto || identidad.giro_categoria}`);
  if (identidad?.producto_estrella) lineas.push(`Producto estrella: ${identidad.producto_estrella}`);
  if (metricas?.ticket_promedio) lineas.push(`Ticket promedio: $${metricas.ticket_promedio}`);
  if (lineas.length === 0) {
    return 'CONTEXTO DEL NEGOCIO: el ADN de esta marca todavía no tiene datos guardados. Analiza el reporte sin asumir nada del negocio que no esté en el CSV.';
  }
  return 'CONTEXTO DEL NEGOCIO (ya cargado del ADN -- no lo vuelvas a preguntar):\n\n' + lineas.join('\n');
}

async function construirContextoMetaAds(clienteId) {
  const [identidad, metricas] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.metricas`).catch(() => null),
  ]);
  return formatearNegocioMetaAds(identidad, metricas);
}

function formatearReporteCsv(reporteCsv) {
  if (!reporteCsv || typeof reporteCsv !== 'string' || !reporteCsv.trim()) {
    return 'REPORTE DE META ADS: el usuario todavía no ha subido ningún CSV. Pídeselo antes de analizar nada.';
  }
  return 'REPORTE DE META ADS (CSV exportado de Meta Ads Manager, tal cual lo subió el usuario):\n\n' + truncar(reporteCsv, REPORT_CHAR_LIMIT);
}

async function llamarClaudeChat({ system, messages, maxTokens, cacheHistorial }) {
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      system,
      messages: historialConCache(messages, cacheHistorial),
    }),
  });

  const data = await anthropicRes.json();
  if (!anthropicRes.ok) {
    return { ok: false, status: anthropicRes.status, error: data?.error?.message || 'Error al llamar a la API.' };
  }
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  if (!text) return { ok: false, status: 502, error: 'Respuesta vacía del modelo.' };
  return { ok: true, text, usage: data.usage, stop: data.stop_reason };
}

// total = mensajes válidos antes del recorte (para decidir si el historial se puede cachear).
function limpiarMessages(messages, max) {
  const validos = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim());
  const limpio = validos
    .slice(-max)
    .map((m) => ({ role: m.role, content: m.content }));
  return { limpio, total: validos.length };
}

// ---------- rama Jefe Finanzas (comportamiento original, sin cambios) ----------

// Lo que la persona eligió (pastilla de foco o @): ficha del producto/campaña (Jefe 366 y Temporada) y lo guardado de los Jefes
// etiquetados. Lo etiquetado con @ manda sobre la pastilla. Se usa en Diseño y en Finanzas.
async function contextoEnfoque(clienteId, body, opciones) {
  const o = opciones || {};
  const idCorto = (v) => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
  const { menciones } = leerEnfoque(body);
  const selMencion = resolverSeleccion({ menciones });
  const sel = selMencion.origen === 'mencion'
    ? { productoId: selMencion.productoId, campanaId: selMencion.campanaId }
    : { productoId: idCorto(o.productoId != null ? o.productoId : body.producto_id), campanaId: idCorto(o.campanaId != null ? o.campanaId : body.campana_id) };
  const idsJefes = [...new Set(menciones.filter((m) => m.tipo === 'jefe' && m.id !== o.excluirJefe).map((m) => m.id))];
  const [ficha, ...bloquesJefes] = await Promise.all([
    construirFichaProductoDiseno(clienteId, sel, o.limites),
    ...idsJefes.map(async (id) => {
      const datos = {};
      await Promise.all(JEFES_CONECTABLES[id].llaves.map(async (k) => { datos[k] = await leerJSON(`${clienteId}:${k}`).catch(() => null); }));
      return formatearJefe(id, datos);
    }),
  ]);
  return [ficha, ...bloquesJefes].filter(Boolean).join('\n\n');
}

async function handleFinanciero(req, res, body) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();

  const { limpio, total } = limpiarMessages(body.messages, MAX_MESSAGES);
  if (limpio.length === 0 || limpio[limpio.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'El último mensaje debe ser del usuario.' });
  }

  const systemPrompt = cargarPromptFijo();
  const adn = await construirContextoNegocio(clienteId);
  // Producto elegido arriba (el foco que manda la calculadora) o @: su ficha del 366/Temporada, resumida porque aquí pesan los números.
  const focoCalc = body.datosCalculadora && body.datosCalculadora.foco;
  const idFoco = focoCalc && typeof focoCalc.id === 'string' && focoCalc.id !== 'all' ? focoCalc.id : '';
  const enfoque = await contextoEnfoque(clienteId, body, { productoId: idFoco, campanaId: '', excluirJefe: 'jefe-financiero', limites: { producto: 1200, comunicacion: 1500, perfil: 1200, campana: 2500 } });
  const contexto = [adn, enfoque].filter(Boolean).join('\n\n');
  const contextoCalculadora = formatearDatosCalculadora(body.datosCalculadora);
  const system = systemConCache(systemPrompt, contexto, contextoCalculadora);

  const r = await llamarClaudeChat({ system, messages: limpio, maxTokens: 1300, cacheHistorial: { total, max: MAX_MESSAGES } });
  if (!r.ok) return res.status(r.status || 500).json({ error: r.error });
  await registrarUsoTokens(clienteId, 'consultor-financiero', r.usage);
  return res.status(200).json({ text: r.text });
}

// ---------- rama Jefe de Producción de Video ----------

async function handleDiseno(req, res, body) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE_DISENO).toString();

  const { limpio, total } = limpiarMessages(body.messages, MAX_MESSAGES_DISENO);
  if (limpio.length === 0 || limpio[limpio.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'El último mensaje debe ser del usuario.' });
  }

  const systemPrompt = cargarPromptDiseno();
  const [adn, enfoque] = await Promise.all([construirContextoDiseno(clienteId), contextoEnfoque(clienteId, body, { excluirJefe: 'jefe-diseno' })]);
  const contexto = [adn, enfoque].filter(Boolean).join('\n\n');
  const system = systemConCache(systemPrompt, contexto);

  const r = await llamarClaudeChat({ system, messages: limpio, maxTokens: 900, cacheHistorial: { total, max: MAX_MESSAGES_DISENO } });
  if (!r.ok) return res.status(r.status || 500).json({ error: r.error });
  await registrarUsoTokens(clienteId, 'consultor-produccion-video', r.usage);
  return res.status(200).json({ text: r.text });
}

// ---------- rama Director de carrusel: planea el contenido de cada lámina antes de diseñarla ----------
// Un paso de texto (barato) que decide estructura, gancho y qué dice cada lámina, con la ficha del producto y las reglas
// de calidad. La persona lo revisa y lo edita; las láminas se diseñan después con ese texto exacto (agente 'diseno-imagen').

const PROMPT_PATH_DIRECTOR = path.join(__dirname, '..', 'prompts', 'system-prompt-director-carrusel.md');
const PROMPT_PATH_REGLAS_CALIDAD = path.join(__dirname, '..', 'prompts', 'reglas-calidad-contenido.md');
const TIPOS_LAMINA_PLAN = ['portada', 'texto', 'dato', 'persona', 'objeto', 'cta'];
let promptDirectorCache = null;
function cargarPromptDirector() {
  if (promptDirectorCache) return promptDirectorCache;
  let reglas = '';
  try { reglas = fs.readFileSync(PROMPT_PATH_REGLAS_CALIDAD, 'utf-8'); } catch (e) { reglas = ''; }
  promptDirectorCache = fs.readFileSync(PROMPT_PATH_DIRECTOR, 'utf-8') + (reglas ? '\n\n' + reglas : '');
  return promptDirectorCache;
}

function txtPlan(v, max) { return (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max); }

// Saca el JSON del texto del modelo y lo deja en la forma que usa la pantalla; null si no sirve.
function normalizarPlan(texto, total) {
  let t = String(texto || '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let d;
  try { d = JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  const laminas = (Array.isArray(d.laminas) ? d.laminas : []).slice(0, total).map((l, i) => ({
    n: i + 1,
    tipo: TIPOS_LAMINA_PLAN.includes(l && l.tipo) ? l.tipo : (i === 0 ? 'portada' : i === total - 1 ? 'cta' : 'texto'),
    titular: txtPlan(l && l.titular, 60),
    apoyo: txtPlan(l && l.apoyo, 80),
    visual: txtPlan(l && l.visual, 280),
    idea: txtPlan(l && l.idea, 90),
  }));
  if (laminas.length !== total || laminas.some((l) => !l.titular)) return null;
  const ganchos = (Array.isArray(d.ganchos) ? d.ganchos : []).slice(0, 4).map((g) => ({ texto: txtPlan(g && g.texto, 120), formula: txtPlan(g && g.formula, 30), elegido: !!(g && g.elegido) })).filter((g) => g.texto);
  const cambios = (Array.isArray(d.cambios) ? d.cambios : []).map((n) => parseInt(n, 10)).filter((n) => n >= 1 && n <= total);
  return { estructura: txtPlan(d.estructura, 40), por_que: txtPlan(d.por_que, 220), ganchos, laminas, caption: txtPlan(d.caption, 400), cambios };
}

async function handlePlanCarrusel(req, res, body) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE_DISENO).toString();
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
  const total = Math.min(20, Math.max(2, parseInt(body.laminas, 10) || 5));
  const post = body.post && typeof body.post === 'object' ? body.post : {};
  const titulo = txtPlan(post.titulo, 120);
  const contextoPost = (typeof post.contexto === 'string' ? post.contexto : '').trim().slice(0, 2500);
  const ajuste = txtPlan(body.ajuste, 600);
  const retro = txtPlan(body.retro, 1200);
  if (!titulo && !contextoPost && !ajuste) return res.status(400).json({ error: 'Falta la idea o el copy del post.' });

  const [adn, enfoque] = await Promise.all([
    construirContextoDiseno(clienteId),
    contextoEnfoque(clienteId, body, { excluirJefe: 'jefe-diseno', limites: { producto: 2500, comunicacion: 3500, perfil: 3000, campana: 5000 } }),
  ]);
  const system = systemConCache(cargarPromptDirector(), [adn, enfoque].filter(Boolean).join('\n\n'));

  const partes = [`Número EXACTO de láminas: ${total}.`, `Título del post: ${titulo || '(sin título)'}`];
  if (contextoPost) partes.push(`Copy, idea o guion del post:\n${contextoPost}`);
  if (ajuste) partes.push(`La persona pidió tomar en cuenta: ${ajuste}`);
  const anterior = body.planAnterior && typeof body.planAnterior === 'object' ? body.planAnterior : null;
  if (retro && anterior) {
    partes.push(`RETRO sobre el plan anterior: ${retro}\nPlan anterior (JSON):\n${JSON.stringify(anterior).slice(0, 6000)}`);
  }
  const content = [];
  (Array.isArray(body.imagenes) ? body.imagenes : []).slice(0, 3).forEach((im) => {
    const t = ((im && im.mediaType) || '').toString(), d = ((im && im.data) || '').toString();
    if (/^image\/(png|jpeg|webp)$/.test(t) && d && d.length <= 2500000) content.push({ type: 'image', source: { type: 'base64', media_type: t, data: d } });
  });
  content.push({ type: 'text', text: partes.join('\n\n') });

  const r = await llamarClaudeChat({ system, messages: [{ role: 'user', content }], maxTokens: 5000, cacheHistorial: { total: 1, max: 16 } });
  if (!r.ok) return res.status(r.status || 500).json({ error: r.error });
  await registrarUsoTokens(clienteId, 'consultor-produccion-video', r.usage);
  const plan = normalizarPlan(r.text, total);
  if (!plan) return res.status(502).json({ error: 'No pude armar el plan del carrusel. Intenta de nuevo.' });
  return res.status(200).json({ plan });
}

// ---------- rama Director de video con imágenes: arma el prompt final y dice qué imágenes usar y cuáles faltan ----------
// Solo texto (barato): no genera video ni imágenes, y no usa Higgsfield. Las imágenes que falten se crean después
// con el agente 'diseno-imagen' (mismo tope diario). Modelo del plan del carrusel: contexto del negocio + imágenes + JSON.

const PROMPT_PATH_VIDEO = path.join(__dirname, '..', 'prompts', 'system-prompt-prompt-video.md');
const PROMPT_VIDEO_MAX_IMAGENES = 6;
const PROMPT_VIDEO_MAX_FALTANTES = 3;
const PROMPT_VIDEO_MAX_VIDEOS = 3;
const PROMPT_VIDEO_MAX_IDEAS = 4;
const PROMPT_VIDEO_MAX_FOTOGRAMAS = 5;
let promptVideoCache = null;
function cargarPromptVideo() {
  if (promptVideoCache) return promptVideoCache;
  promptVideoCache = fs.readFileSync(PROMPT_PATH_VIDEO, 'utf-8');
  return promptVideoCache;
}

// Saca el JSON del texto del modelo y lo deja en la forma que usa la pantalla; null si no sirve.
function normalizarPromptVideo(texto, totalImagenes) {
  const t = String(texto || '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  let d;
  try { d = JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  const prompt = txtPlan(d.prompt, 2500);
  if (!prompt) return null;
  const esN = (n) => Number.isInteger(n) && n >= 1 && n <= totalImagenes;
  const usar = (Array.isArray(d.imagenes_usar) ? d.imagenes_usar : [])
    .map((x) => ({ n: parseInt(x && x.n, 10), para: txtPlan(x && x.para, 160) })).filter((x) => esN(x.n));
  const descartadas = (Array.isArray(d.imagenes_descartadas) ? d.imagenes_descartadas : [])
    .map((x) => ({ n: parseInt(x && x.n, 10), por_que: txtPlan(x && x.por_que, 160) }))
    .filter((x) => esN(x.n) && !usar.some((u) => u.n === x.n));
  const faltantes = (Array.isArray(d.imagenes_faltantes) ? d.imagenes_faltantes : []).slice(0, PROMPT_VIDEO_MAX_FALTANTES)
    .map((x) => ({ titulo: txtPlan(x && x.titulo, 60), por_que: txtPlan(x && x.por_que, 160), prompt_imagen: txtPlan(x && x.prompt_imagen, 900) }))
    .filter((x) => x.titulo && x.prompt_imagen);
  return { concepto: txtPlan(d.concepto, 200), prompt, imagenes_usar: usar, imagenes_descartadas: descartadas, imagenes_faltantes: faltantes, nota: txtPlan(d.nota, 300) };
}

async function handlePromptVideo(req, res, body) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE_DISENO).toString();
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
  const contextoPersona = txtPlan(body.contexto, 2500);
  if (!contextoPersona) return res.status(400).json({ error: 'Cuéntame qué quieres lograr con el video.' });

  const [adn, enfoque] = await Promise.all([
    construirContextoDiseno(clienteId),
    contextoEnfoque(clienteId, body, { excluirJefe: 'jefe-diseno', limites: { producto: 2500, comunicacion: 3500, perfil: 3000, campana: 5000 } }),
  ]);
  // Tipografía real de la marca (ADN): el texto que salga en el video usa estas letras, no otras.
  const visualVideo = await leerJSON(`${clienteId}:brand-book.visual`).catch(() => null);
  const letrasTxt = [descripcionLetras(visualVideo), reglasEstilo(visualVideo)].filter(Boolean).join('\n');
  const system = systemConCache(cargarPromptVideo(), [adn, enfoque, letrasTxt].filter(Boolean).join('\n\n'));

  const content = [];
  let total = 0;
  (Array.isArray(body.imagenes) ? body.imagenes : []).slice(0, PROMPT_VIDEO_MAX_IMAGENES).forEach((im) => {
    const t = ((im && im.mediaType) || '').toString(), dato = ((im && im.data) || '').toString();
    if (/^image\/(png|jpeg|webp)$/.test(t) && dato && dato.length <= 2500000) {
      total += 1;
      content.push({ type: 'text', text: `Imagen ${total}:` });
      content.push({ type: 'image', source: { type: 'base64', media_type: t, data: dato } });
    }
  });
  // Imágenes de IDEA: solo inspiración (estilo, color, fondo, toma, dinamismo). No salen en el video.
  let totalIdeas = 0;
  (Array.isArray(body.ideas) ? body.ideas : []).slice(0, PROMPT_VIDEO_MAX_IDEAS).forEach((im) => {
    const t = ((im && im.mediaType) || '').toString(), dato = ((im && im.data) || '').toString();
    if (/^image\/(png|jpeg|webp)$/.test(t) && dato && dato.length <= 2500000) {
      totalIdeas += 1;
      content.push({ type: 'text', text: `Imagen de IDEA ${totalIdeas} (solo inspiración: no sale en el video):` });
      content.push({ type: 'image', source: { type: 'base64', media_type: t, data: dato } });
    }
  });
  // Videos: el chat no ve video, así que recibe unos fotogramas en orden (los saca el navegador).
  // «de idea» = referencia de estilo; «que deben salir» = aparecen en el video, adaptados.
  function bloqueVideos(lista, etiqueta) {
    let n = 0;
    (Array.isArray(lista) ? lista : []).slice(0, PROMPT_VIDEO_MAX_VIDEOS).forEach((v) => {
      const cuadros = (Array.isArray(v && v.fotogramas) ? v.fotogramas : []).slice(0, PROMPT_VIDEO_MAX_FOTOGRAMAS).filter((im) => {
        const t = ((im && im.mediaType) || '').toString(), dato = ((im && im.data) || '').toString();
        return /^image\/(png|jpeg|webp)$/.test(t) && dato && dato.length <= 900000;
      });
      n += 1;
      const seg = Math.round(Number(v && v.segundos) || 0);
      content.push({ type: 'text', text: `Video ${etiqueta} ${n}${seg ? ' (dura ' + seg + ' s)' : ''}: ${cuadros.length ? 'estos son sus fotogramas en orden.' : 'no se pudieron sacar fotogramas; el video se manda tal cual al generador.'}` });
      cuadros.forEach((im) => content.push({ type: 'image', source: { type: 'base64', media_type: im.mediaType, data: im.data } }));
    });
    return n;
  }
  const totalVideos = bloqueVideos(body.videos, 'de referencia de IDEA');
  const totalSalen = bloqueVideos(body.videos_salen, 'que DEBE SALIR en el video (adaptado: animación, mockup u otro formato)');
  const partes = [total ? `Recibes ${total} imagen(es), numeradas del 1 al ${total}; estas sí pueden salir en el video.` : 'La persona no subió imágenes que deban salir.'];
  if (totalIdeas) partes.push(`Además subió ${totalIdeas} imagen(es) de IDEA: solo inspiración de estilo, color, fondo, toma y dinamismo. No las pongas en imagenes_usar.`);
  if (totalVideos) partes.push(`Subió ${totalVideos} video(s) de referencia de IDEA (fotogramas arriba): tómalos como guía de estilo, ritmo y movimiento de cámara. No salen en el video.`);
  if (totalSalen) partes.push(`Subió ${totalSalen} video(s) que DEBEN SALIR en el video (fotogramas arriba): descríbelos en el prompt como elementos que aparecen, adaptados a la escena.`);
  partes.push(`Lo que quiere lograr:
${contextoPersona}`);
  const retro = txtPlan(body.retro, 1200);
  const promptAnterior = txtPlan(body.prompt_anterior, 6000);
  if (retro) partes.push(`AJUSTE OBLIGATORIO que pidió sobre el prompt anterior (aplícalo tal cual; conserva lo demás): ${retro}` + (promptAnterior ? `\n\nPROMPT ANTERIOR (puede traer cambios que la persona escribió a mano; respétalos):\n${promptAnterior}` : ''));
  content.push({ type: 'text', text: partes.join('\n\n') });

  const r = await llamarClaudeChat({ system, messages: [{ role: 'user', content }], maxTokens: 4000, cacheHistorial: { total: 1, max: 16 } });
  if (!r.ok) return res.status(r.status || 500).json({ error: r.error });
  await registrarUsoTokens(clienteId, 'consultor-produccion-video', r.usage);
  const resultado = normalizarPromptVideo(r.text, total);
  if (!resultado) return res.status(502).json({ error: 'No pude armar el prompt del video. Intenta de nuevo.' });
  return res.status(200).json({ resultado, imagenesRecibidas: total });
}

// ---------- rama Agente Analista de Meta Ads ----------

// El prompt le pide a Claude que en Modo 1 su respuesta completa sea solo el HTML,
// pero por si acaso se le cuela pre-analisis o cercas de codigo (```html) antes/despues
// del documento, lo recortamos aqui -- es un no-op si la respuesta ya viene limpia o si
// no es un dashboard HTML (ej. respuestas de chat de seguimiento en otros modos).
function extraerHtmlDashboard(texto) {
  if (!texto) return texto;
  let limpio = texto;
  const fence = limpio.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fence && /<!DOCTYPE|<html[\s>]/i.test(fence[1])) {
    limpio = fence[1];
  }
  const inicio = limpio.search(/<!DOCTYPE html|<html[\s>]/i);
  if (inicio > 0) limpio = limpio.slice(inicio);
  const cierre = limpio.search(/<\/html\s*>/i);
  if (cierre > -1) limpio = limpio.slice(0, cierre + '</html>'.length);
  return limpio.trim();
}

async function handleMetaAds(req, res, body) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE_METAADS).toString();

  const { limpio, total } = limpiarMessages(body.messages, MAX_MESSAGES_METAADS);
  if (limpio.length === 0 || limpio[limpio.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'El último mensaje debe ser del usuario.' });
  }

  const systemPrompt = cargarPromptMetaAds();
  const contextoNegocio = await construirContextoMetaAds(clienteId);
  const contextoReporte = formatearReporteCsv(body.reporteCsv);
  const enfoque = await contextoEnfoque(clienteId, body, { limites: { producto: 1200, comunicacion: 1500, perfil: 1200, campana: 2500 } });
  const system = systemConCache(systemPrompt, [contextoNegocio, contextoReporte, enfoque].filter(Boolean).join('\n\n'));

  const r = await llamarClaudeChat({ system, messages: limpio, maxTokens: 12000, cacheHistorial: { total, max: MAX_MESSAGES_METAADS } });
  if (!r.ok) return res.status(r.status || 500).json({ error: r.error });
  await registrarUsoTokens(clienteId, 'consultor-optimizacion', r.usage);
  // truncado = el modelo se quedó sin espacio: la página le pide que continúe y junta las partes
  return res.status(200).json({ text: extraerHtmlDashboard(r.text), truncado: r.stop === 'max_tokens' });
}

// ---------- rama Generador de Imágenes (Jefe de Producción de Video) ----------

function fechaKeyHoyUtc() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC) -- suficiente para un tope diario aproximado
}

// Indicaciones de formato, tipografía y colores del ADN (brand-book.visual) para la imagen; con un post elegido
// también lo que dice el post. Nada de marca va escrito aquí: todo se lee del ADN de la marca.
function logoDesdeDataUrl(d) {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec((d || '').toString());
  if (!m || m[2].length > IMGGEN_LOGO_MAX_B64) return null;
  return { tipo: m[1], ext: IMGGEN_REF_TIPOS[m[1]], buffer: Buffer.from(m[2], 'base64') };
}

// Receta del carrusel: cada lámina es de un tipo distinto para que no se vean todas iguales (estructura que mejor
// funciona en carruseles: gancho → valor variado, una idea por lámina → cierre con UNA llamada a la acción).
const LAMINA_TIPOS = {
  portada: { id: 'portada', nombre: 'Portada', texto: 'Tipo PORTADA: escena con persona o producto protagonista y titular grande (sin llenar la lámina) de máximo 6 palabras que abra la curiosidad (que solo se resuelva deslizando). Estilo 3D de impacto: la persona o el producto en primer plano con luz cinematográfica y rim light, rodeado de 2 o 3 objetos 3D flotantes relacionados con el tema (íconos 3D glossy, pantallas o tarjetas de vidrio con interfaz, monedas o formas geométricas), y parte del titular detrás del sujeto para dar profundidad. Debe detener el scroll SOLA en el feed, como si fuera una publicación suelta: un solo protagonista, contraste fuerte y el titular legible aunque se vea en miniatura. Agrega una flecha o un «Desliza →» pequeño.' },
  texto: { id: 'texto', nombre: 'Solo texto', texto: 'Tipo SOLO TEXTO (diseño editorial, NO una plantilla plana): sin personas. El fondo NUNCA es un color liso: usa una escena o textura con profundidad relacionada con el tema (por ejemplo un escritorio, una pantalla o un objeto desenfocado, o un degradado oscuro con grano de película y un destello de luz en el color de acento), oscurecida para que el texto se lea perfecto. Una frase grande y contundente (máximo 14 palabras) alineada a la izquierda con mucho aire, con UNA palabra clave resaltada con un trazo de marcador o subrayado dibujado en el color de acento. Agrega UN elemento gráfico de apoyo que rompa la simetría (una flecha dibujada a mano, un recorte parcial de objeto o de pantalla de app saliendo por un borde, un sello o etiqueta) y sombras suaves para dar capas.' },
  dato: { id: 'dato', nombre: 'Dato o lista', texto: 'Tipo DATO O LISTA (diseño editorial): sin personas. Un número o dato gigante como protagonista, parcialmente tapado por un elemento de la escena o cortado por el borde, o una lista de máximo 3 puntos de 4 palabras cada uno en tarjetas flotantes con sombra, como interfaz de una app, con íconos con relieve y brillo (NUNCA íconos planos tipo clip-art ni emojis). Fondo con profundidad (degradado con grano, escena desenfocada o patrón sutil), no un color liso, y capas que se sobreponen. Un solo punto de énfasis en el color de acento.' },
  persona: { id: 'persona', nombre: 'Persona', texto: 'Tipo PERSONA (con elementos 3D): una persona en acción, natural y cercana (foto real, luz de estudio cinematográfica, no de stock), con una frase corta tipo cita o «mito vs. realidad». La persona puede superponerse parcialmente al texto (parte de las letras detrás de ella) para dar profundidad; nada de globos o barras de clip-art.' },
  objeto: { id: 'objeto', nombre: 'Producto recortado', texto: 'Tipo PRODUCTO RECORTADO: el producto o un objeto del tema recortado, grande, con luz y reflejos realistas y sombra proyectada, sobre un fondo con profundidad (degradado de la marca con grano, destello de luz o escena desenfocada), no un color plano, y una etiqueta breve con estilo de producto premium.' },
  cta: { id: 'cta', nombre: 'Cierre', texto: 'Tipo CIERRE: composición con peso visual, no una tarjeta plana: la persona de la portada (la misma, mirando a cámara o señalando) o el producto grande sobre un fondo con degradado de la marca y destello de luz, con el logo y UNA sola llamada a la acción breve (guárdalo, compártelo, coméntame o escríbeme) en forma de botón o pastilla con una flecha dibujada. Nada más de texto: una sola acción, no tres.' },
};
const LAMINA_RECETA = {
  2: ['portada', 'cta'],
  3: ['portada', 'texto', 'cta'],
  4: ['portada', 'texto', 'persona', 'cta'],
  5: ['portada', 'texto', 'dato', 'persona', 'cta'],
  6: ['portada', 'texto', 'dato', 'persona', 'objeto', 'cta'],
};
function tipoDeLamina(n, total) {
  const receta = LAMINA_RECETA[total] || ['portada'].concat(Array.from({ length: Math.max(0, total - 2) }, (_, i) => ['texto', 'dato', 'persona', 'objeto'][i % 4]), ['cta']);
  const tipo = LAMINA_TIPOS[receta[n - 1]] || LAMINA_TIPOS.texto;
  // Las láminas del medio desarrollan los puntos del contenido en orden.
  if (tipo.id === 'portada' || tipo.id === 'cta') return tipo;
  return { ...tipo, texto: `${tipo.texto} Desarrolla el punto ${n - 1} del contenido de la publicación.` };
}

// Tamaños que se pueden pedir (los mismos de js/formatos-imagen.js; 'reel' y 'post' quedan por compatibilidad).
const IMGGEN_TAMANOS = ['cuadrado', 'post', 'reel', 'historia', 'portada', 'carrusel'];

// Quita el código interno del inicio de un título (VIS3_002_ A_ , CA_01_ , etc.) para que no salga en la imagen.
function quitarCodigoPieza(t) {
  let x = (t == null ? '' : String(t)).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) {
    const y = x.replace(/^[A-Za-z]{1,6}\d{0,3}_\d{1,4}_?\s*/, '').replace(/^[A-Za-z]{1,2}_\s+/, '').replace(/^[A-Za-z]{1,2}_(?=[A-ZÁÉÍÓÚÑ¿¡])/, '').trim();
    if (y === x) break;
    x = y;
  }
  return x;
}
async function indicacionesImagen(clienteId, post, usarEstilo, tamano, lamina, forma, marca) {
  // Un carrusel puede ser cuadrado (1:1), el oficial del feed (4:5, por defecto) o de historias (9:16).
  const formaC = tamano === 'carrusel' ? (['cuadrado', 'historia'].includes(forma) ? forma : 'carrusel') : '';
  const [visual, identidad, tono, catalogo, estilo] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.visual`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    usarEstilo === false ? null : leerJSON(`${clienteId}:anuncios-estilo`).catch(() => null),
  ]);
  const formato = ((post && post.formato) || '').toString().toLowerCase();
  // El tamaño que la persona elige manda (todos salen verticales menos el cuadrado; el front recorta al tamaño exacto);
  // sin él, se decide por el formato de la publicación.
  const vertical = (tamano === 'cuadrado' || formaC === 'cuadrado') ? false : tamano ? true : !IMGGEN_FORMATOS_CUADRADOS.includes(formato);
  const lineas = [];
  // Identidad de la marca (todo sale del ADN de este cliente): que no sea una imagen genérica.
  if (identidad && identidad.nombre) {
    const giro = identidad.giro_texto || identidad.giro_categoria;
    lineas.push(`Es para la marca «${identidad.nombre}»${giro ? ` (${giro})` : ''}: la imagen debe verse y sentirse de esta marca y de su negocio, no como una imagen de stock genérica.`);
  }
  const prod = post && post.productoId && Array.isArray(catalogo) && catalogo.find((p) => p && p.id === post.productoId);
  if (prod && prod.nombre) lineas.push(`Producto de la publicación: ${prod.nombre}${prod.tipo ? ` (${prod.tipo})` : ''}${prod.notas ? ` — ${prod.notas.toString().slice(0, 200)}` : ''}. Muéstralo o haz que sea el protagonista.`);
  if (tono && Array.isArray(tono.tonos) && tono.tonos.length) lineas.push(`El estilo y la personalidad visual van con el tono de la marca: ${tono.tonos.slice(0, 5).join(', ')}.`);
  lineas.push('Dirección de arte: moderna y actual, composición editorial limpia con mucho espacio negativo, luz natural suave, colores bien contrastados y aspecto auténtico de contenido real de redes sociales (no foto de stock, ni ilustración genérica, ni 3D plástico). Si hay texto, grande, legible y con buen contraste.');
  lineas.push('Texto dentro de la imagen: MÍNIMO (titular de 6 palabras o menos y un solo bloque de apoyo de 10 palabras o menos; si la lámina no lo pide, nada más), en letras grandes que se lean en el celular a tamaño miniatura, con alto contraste y escrito exactamente como se pide, sin letras inventadas ni texto de relleno ilegible. Un solo protagonista con jerarquía clara.');
  lineas.push('Evita lo que delata a la IA: degradados morados genéricos, orbes brillantes, 3D plástico, piel de porcelana, manos o dedos deformes, marcas de agua y look de banco de imágenes.');
  const guiaEstilo = estilo && typeof estilo.guia === 'string' ? estilo.guia.trim().slice(0, 1500) : '';
  if (guiaEstilo) lineas.push(`Estilo de referencia de la marca (destilado de los diseños que a esta persona le gustan; síguelo):\n${guiaEstilo}`);
  lineas.push('No inventes precios ni promociones que no se pidieron. Los textos sí se escriben cuando la instrucción los pide.');
  lineas.push('Márgenes OBLIGATORIOS: el logo de la marca (la J), el texto y cualquier elemento importante quedan dentro de un área segura de al menos 10% desde cada orilla, completos y nunca cortados. El logo no va pegado a la orilla ni en la esquina extrema: colócalo con aire, visible (preferible abajo al centro o en una esquina con margen amplio).');
  if (tamano === 'cuadrado') lineas.push('Formato cuadrado (1:1) para el feed: composición centrada y equilibrada. ' + ZONA_CUADRADO);
  else if (tamano === 'post') lineas.push('Formato de post vertical para el feed (4:5): composición vertical. ' + ZONA_VERTICAL45);
  else if (tamano === 'carrusel') {
    if (formaC === 'cuadrado') lineas.push('Formato de carrusel cuadrado para el feed (1:1, 1080×1080): composición centrada y equilibrada. ' + ZONA_CUADRADO + ' Aplica a TODAS las láminas.');
    else if (formaC === 'historia') lineas.push('Formato de carrusel de historias (9:16, 1080×1920): composición vertical. ' + ZONA_REEL);
    else lineas.push('Formato de carrusel para el feed (4:5, 1080×1350): ' + ZONA_VERTICAL45 + ' Aplica a TODAS las láminas.');
    if (lamina) lineas.push(`Es la lámina ${lamina.n} de ${lamina.total} del carrusel. ${lamina.tipo.texto} Misma paleta y letras que las demás láminas (que se vea de la misma serie), pero con una composición DISTINTA: no repitas el acomodo de otra lámina. Dirección de arte: 3D moderno y premium, como una campaña de Apple, Spotify o Notion. Elementos 3D renderizados con acabado glossy/vidrio esmerilado (glassmorphism), materiales suaves tipo arcilla o plástico pulido, bordes redondeados, iluminación de estudio suave con luz de borde (rim light) en el color de acento, reflejos y sombras proyectadas realistas, profundidad de campo con elementos flotando en distintos planos (unos nítidos, otros desenfocados), partículas y destellos sutiles. Tipografía bold enorme, con jerarquía clara y una palabra en el color de acento con brillo. Composición con un punto focal claro y mucho aire. Nivel de diseño: agencia de publicidad, jerarquía clara, profundidad (capas, sombras, recortes que se superponen al texto), luz y contraste cuidados. Evita a toda costa el look de plantilla de Canva o de Paint: fondos de un solo color, clip-art, emojis como íconos, cajas con borde genérico y texto centrado sin intención.`);
  } else if (tamano === 'portada') lineas.push('Portada de Reel (9:16, 1080×1920): titular muy grande y legible. ' + ZONA_REEL + ' (Así también aguanta el recorte del perfil a 3:4 y del feed a 4:5.)');
  else if (tamano === 'historia') lineas.push('Formato de Historia (9:16, 1080×1920): composición vertical. ' + ZONA_REEL);
  else if (vertical) lineas.push('Formato vertical tipo Reel/Historia (9:16): composición vertical. ' + ZONA_REEL);
  const comboLetras = visual && COMBOS[visual.tipografia_combo], fuente = comboLetras ? [comboLetras.fuente, comboLetras.texto] : undefined; // nombres para la muestra de letras que va adjunta
  { const letras = descripcionLetras(visual), reglas = reglasEstilo(visual); if (letras) lineas.push(letras); if (reglas) lineas.push(reglas); }
  if (visual && Array.isArray(visual.paleta) && visual.paleta.length) lineas.push(`Usa exactamente los colores de la marca: ${visual.paleta.slice(0, 6).join(', ')}.`);
  // Logotipo o @ de la marca: siempre centrado (abajo por defecto, o arriba) y con margen para que no se corte al publicar.
  const mModo = marca && ['logo', 'arroba', 'ninguno'].includes(marca.modo) ? marca.modo : 'logo';
  const mArriba = marca && marca.posicion === 'arriba';
  const esHistoria = tamano === 'historia' || tamano === 'portada' || formaC === 'historia' || (vertical && !tamano);
  const mDonde = (mArriba ? 'ARRIBA AL CENTRO (centrado horizontalmente)' : 'ABAJO AL CENTRO (centrado horizontalmente)')
    + ', con al menos 8% de aire desde el borde' + (esHistoria ? (mArriba ? ' y por debajo del 14% superior que tapa la app' : ' y por encima del 35% inferior que tapa la app') : '') + ', completo y nunca cortado';
  let logo = null;
  if (mModo === 'arroba') {
    const t = ((marca && marca.texto) || '').toString().replace(/[^\p{L}\p{N}@._-]/gu, '').slice(0, 40);
    if (t.length > 1) lineas.push(`Firma de la marca: escribe EXACTAMENTE este texto, pequeño pero legible, en las letras de la marca, ${mDonde}: «${t.startsWith('@') ? t : '@' + t}». Va como TEXTO dentro de la imagen. NO dibujes ni inventes ningún logotipo.`);
  } else if (mModo === 'ninguno') {
    lineas.push('No pongas logotipo, firma ni marca de agua de la marca en la imagen.');
  } else {
    // Logo elegido por la persona (visual.logos[].id); si no eligió ninguno, el principal (visual.logo).
    const elegido = marca && marca.logoId && Array.isArray(visual && visual.logos)
      ? visual.logos.find((l) => l && l.id === marca.logoId) : null;
    const dataLogo = elegido ? elegido.dataUrl : (visual && visual.logo);
    logo = logoDesdeDataUrl(dataLogo);
    if (logo) lineas.push(`La última imagen adjunta es el logo REAL de la marca: colócalo pequeño y exactamente igual (sin redibujarlo ni cambiar sus colores) ${mDonde}. La escena es nueva: no copies la composición del logo.`);
    else if (dataLogo) lineas.push(`No dibujes ni inventes un logo: deja un espacio limpio ${mDonde} para pegar el logo real después.`);
  }
  // El título interno de la pieza suele llevar el código de la publicación (ej. «VIS3_002_ A_ Manejas tu óptica…»):
  // eso es de uso interno y nunca debe salir escrito en la imagen.
  const titulo = post && quitarCodigoPieza(post.titulo).slice(0, 90);
  const contexto = post && (post.contexto || '').toString().trim().slice(0, 2500);
  if (titulo) {
    lineas.push(`La imagen es para esta publicación y debe tener relación directa con su tema:\n${contexto || titulo}`);
    if (lamina && lamina.plan) {
      // Plan aprobado (agente 'diseno-plan'): el texto de la lámina ya está escrito; la IA de imágenes solo lo diseña.
      const p = lamina.plan;
      lineas.push(`TEXTO DE ESTA LÁMINA (escríbelo EXACTAMENTE igual, sin cambiar, quitar ni añadir palabras, en español y sin faltas): titular «${p.titular}»${p.apoyo ? `; línea de apoyo «${p.apoyo}»` : ''}. Ese es todo el texto de la lámina: no agregues otras frases, pies ni relleno.`);
      lineas.push('Jerarquía del texto: el titular grande y contundente pero sin llenar la lámina (que no ocupe más de un tercio del alto) y la línea de apoyo bastante más chica. Mucho aire alrededor; una sola idea por lámina.');
      if (p.visual) lineas.push(`Idea visual de esta lámina: ${p.visual}`);
      if (p.otras) lineas.push(`Las otras láminas del carrusel dicen: ${p.otras}. Esta no repite su idea ni su acomodo.`);
    } else if (!lamina || lamina.n === 1) lineas.push(`Incluye como titular, bien legible y sin errores de ortografía, exactamente este texto: «${titulo}». Nunca escribas en la imagen códigos, claves ni nombres internos de la publicación (por ejemplo algo como «VIS3_002», «A_», «Ca_»): solo texto que un cliente entienda.`);
    else lineas.push('Los textos van en español, bien legibles y sin errores de ortografía.');
    lineas.push('Ilustra la idea REAL del negocio, no la metáfora al pie de la letra: si el título o el copy usan una comparación o frase figurada (por ejemplo «manejas con los ojos cerrados»), NO dibujes el objeto de la comparación (espejos retrovisores, autos, carreteras, etc.). Muestra el producto o servicio de esta publicación en uso, el negocio y a la persona a quien le hablamos, con la emoción de la idea en su gesto. Todo lo que aparezca debe tener que ver con lo que vende la marca.');
  }
  const sizeFija = vertical ? IMGGEN_SIZE_VERTICAL : IMGGEN_SIZE;
  const sizeCarrusel = formaC === 'cuadrado' ? IMGGEN_SIZE : formaC === 'historia' ? IMGGEN_SIZE_EXACTA.historia : '';
  return { size: sizeCarrusel || IMGGEN_SIZE_EXACTA[tamano] || sizeFija, sizeFija, texto: lineas.join('\n'), conPost: !!titulo || !!lamina, logo, fuente };
}

// Memoria de la marca: lo que ha aprobado y lo que ha pedido cambiar en sus diseños (<hub>:productor-memoria, la llena el navegador).
// Solo texto corto, sin datos personales. Se convierte en una guía para que cada diseño se parezca más a lo que le gusta.
function textoMemoriaDiseno(mem) {
  if (!Array.isArray(mem) || !mem.length) return '';
  const limpio = (t, n) => String((t && t.toString()) || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const unicos = (arr) => [...new Set(arr.filter(Boolean))];
  const no = unicos(mem.filter((m) => m && m.t === 'no').map((m) => limpio(m.nota, 200))).slice(-8);
  const ok = unicos(mem.filter((m) => m && m.t === 'ok').map((m) => limpio(m.pedido, 140) + (m.estilo ? ` (estilo ${limpio(m.estilo, 40)})` : ''))).slice(-6);
  if (!no.length && !ok.length) return '';
  return '\n\nLO QUE ESTA MARCA YA DEJÓ CLARO EN DISEÑOS ANTERIORES (aprende de esto para que el diseño se parezca más a lo que le gusta; lo que pide la persona ahora manda sobre esto):'
    + (ok.length ? '\nLe gustaron diseños pedidos así:\n- ' + ok.join('\n- ') : '')
    + (no.length ? '\nPidió cambiar o rechazó (evita repetirlo):\n- ' + no.join('\n- ') : '');
}

async function handleDisenoImagen(req, res, body) {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar OPENAI_API_KEY en el servidor.' });
  }

  const clienteId = (body.cliente || DEFAULT_CLIENTE_IMGGEN).toString();
  const prompt = (body.prompt || '').toString().trim();

  let referencia = null;
  if (body.imagen) {
    const tipo = (body.imagen.mediaType || '').toString();
    const b64ref = (body.imagen.data || '').toString();
    if (!IMGGEN_REF_TIPOS[tipo] || !b64ref) {
      return res.status(400).json({ error: 'La imagen de referencia no es válida (usa JPG, PNG o WEBP).' });
    }
    if (b64ref.length > IMGGEN_REF_MAX_B64) {
      return res.status(413).json({ error: 'La imagen de referencia pesa demasiado. Prueba con una más pequeña.' });
    }
    referencia = { tipo, ext: IMGGEN_REF_TIPOS[tipo], buffer: Buffer.from(b64ref, 'base64') };
  }
  // Más referencias (hasta 2 más, en body.imagenes). Las que no sean válidas se ignoran.
  const referenciasExtra = [];
  if (referencia && Array.isArray(body.imagenes)) {
    for (const it of body.imagenes.slice(0, 2)) {
      const t = ((it && it.mediaType) || '').toString(), d = ((it && it.data) || '').toString();
      if (IMGGEN_REF_TIPOS[t] && d && d.length <= IMGGEN_REF_MAX_B64) referenciasExtra.push({ tipo: t, ext: IMGGEN_REF_TIPOS[t], buffer: Buffer.from(d, 'base64') });
    }
  }
  // Estilo creativo del catálogo, elegido por id.
  const estiloElegido = typeof body.estiloId === 'string' ? ESTILOS_IMAGEN.find((e) => e.id === body.estiloId) : null;
  if (!prompt && !referencia && !(Array.isArray(body.material) && body.material.length) && !(body.post && body.post.titulo)) return res.status(400).json({ error: 'Falta describir la imagen que quieres generar.' });

  const capKey = `${clienteId}:jefe-diseno-imagenes-${fechaKeyHoyUtc()}`;
  const usadasHoy = (await leerJSON(capKey).catch(() => null)) || 0;
  if (usadasHoy >= IMGGEN_DAILY_CAP) {
    return res.status(429).json({ error: `Ya se alcanzó el límite de ${IMGGEN_DAILY_CAP} imágenes de hoy para esta marca. Vuelve mañana.` });
  }

  const tamano = IMGGEN_TAMANOS.includes(body.tamano) ? body.tamano : '';
  const rescatar = (body.rescatar || '').toString().trim().slice(0, 600);
  // Carrusel: qué lámina es (1 = portada) y, desde la 2, la lámina 1 como guía de estilo para que todas combinen.
  const total = Math.min(20, Math.max(1, parseInt((body.lamina || {}).total, 10) || 0));
  const lamina = tamano === 'carrusel' && total > 1
    ? { n: Math.min(total, Math.max(1, parseInt(body.lamina.n, 10) || 1)), total } : null;
  if (lamina) lamina.tipo = tipoDeLamina(lamina.n, lamina.total);
  // Con un plan aprobado, el texto exacto y el tipo de cada lámina salen del plan (no de la receta fija).
  const planIn = body.plan && Array.isArray(body.plan.laminas) ? body.plan.laminas : null;
  if (lamina && planIn) {
    const mia = planIn.find((l) => l && parseInt(l.n, 10) === lamina.n);
    if (mia && txtPlan(mia.titular, 90)) {
      lamina.plan = {
        titular: txtPlan(mia.titular, 90), apoyo: txtPlan(mia.apoyo, 160), visual: txtPlan(mia.visual, 280),
        otras: planIn.filter((l) => l && parseInt(l.n, 10) !== lamina.n).slice(0, 9).map((l) => `${parseInt(l.n, 10)}: «${txtPlan(l.titular, 90)}»`).join(' | '),
      };
      if (LAMINA_TIPOS[mia.tipo]) lamina.tipo = LAMINA_TIPOS[mia.tipo];
    }
  }
  // En láminas sin foto (texto, dato, cierre) la foto de referencia no se manda: así no se cuela la misma escena.
  if (lamina && ['texto', 'dato', 'cta'].includes(lamina.tipo.id)) referencia = null;
  let guiaLamina = null;
  if (lamina && lamina.n > 1 && body.estilo) {
    const tipoE = (body.estilo.mediaType || '').toString(), b64e = (body.estilo.data || '').toString();
    if (IMGGEN_REF_TIPOS[tipoE] && b64e && b64e.length <= IMGGEN_REF_MAX_B64) guiaLamina = { tipo: tipoE, ext: IMGGEN_REF_TIPOS[tipoE], buffer: Buffer.from(b64e, 'base64') };
  }
  // Muestra de las letras reales de la marca (el navegador la dibuja con las fuentes del ADN): el modelo no puede
  // instalar una fuente, pero viéndola la imita mucho mejor que solo con el nombre.
  let muestraLetras = null;
  if (body.letras) {
    const tipoL = (body.letras.mediaType || '').toString(), b64l = (body.letras.data || '').toString();
    if (IMGGEN_REF_TIPOS[tipoL] && b64l && b64l.length <= IMGGEN_LOGO_MAX_B64) muestraLetras = { tipo: tipoL, ext: IMGGEN_REF_TIPOS[tipoL], buffer: Buffer.from(b64l, 'base64') };
  }
  const ind = await indicacionesImagen(clienteId, body.post, body.usar_estilo, tamano, lamina, (body.forma || '').toString(), body.marca);
  const base = 'Genera una imagen de alta calidad, lista para usar en redes sociales o anuncios.'
    + (ind.conPost ? '' : ' Sin texto en la imagen salvo que se pida explícitamente.')
    + (ind.texto ? `\n\n${ind.texto}` : '');
  // Imágenes que van adjuntas: la de referencia (si subiste una) y el logo real del ADN.
  const adjuntas = [];
  if (referencia) adjuntas.push({ ...referencia, nombre: 'referencia' });
  referenciasExtra.forEach((r, i) => adjuntas.push({ ...r, nombre: 'referencia-' + (i + 2) }));
  if (guiaLamina) adjuntas.push({ ...guiaLamina, nombre: 'lamina-1' });
  if (muestraLetras) adjuntas.push({ ...muestraLetras, nombre: 'letras' });
  const textoGuia = (guiaLamina ? `\n\nLa imagen adjunta «lamina-1» es la portada de este mismo carrusel: toma de ella SOLO la paleta, las letras y el estilo gráfico para que se vea de la misma serie. NO copies su composición, su escena ni su titular: esta lámina es de otro tipo.${lamina && ['texto', 'dato', 'objeto'].includes(lamina.tipo.id) ? ' En esta lámina no aparece ninguna persona.' : ' Si esta lámina lleva persona, es LA MISMA persona de la portada (mismo rostro, pelo y ropa) en otra pose.'}` : '')
    + (muestraLetras ? `\n\nLa imagen adjunta «letras» es la muestra de las letras REALES de la marca${ind.fuente ? ` (${ind.fuente[0]} para títulos y ${ind.fuente[1]} para texto)` : ''}: los textos de la imagen van con esas mismas formas de letra. No copies su contenido ni la pongas en la imagen.` : '');
  if (ind.logo) adjuntas.push({ ...ind.logo, nombre: 'logo' });
  // Banco de referencias del hub (tipos y estilos que la marca ya subió; hasta 3) y material extra de esta publicación (una imagen + instrucción).
  const bancoOk = [];
  (Array.isArray(body.banco) ? body.banco : []).slice(0, 3).forEach((b, i) => {
    const t = ((b && b.mediaType) || '').toString(), d = ((b && b.data) || '').toString();
    if (IMGGEN_REF_TIPOS[t] && d && d.length <= IMGGEN_REF_MAX_B64) { adjuntas.push({ tipo: t, ext: IMGGEN_REF_TIPOS[t], buffer: Buffer.from(d, 'base64'), nombre: 'banco-' + (i + 1) }); bancoOk.push('banco-' + (i + 1)); }
  });
  let extraTexto = '';
  // Material para la publicación (hasta 3): lo que SÍ debe salir en la imagen.
  const materialOk = [];
  (Array.isArray(body.material) ? body.material : []).slice(0, 3).forEach((b, i) => {
    const t = ((b && b.mediaType) || '').toString(), d = ((b && b.data) || '').toString();
    if (IMGGEN_REF_TIPOS[t] && d && d.length <= IMGGEN_REF_MAX_B64) { adjuntas.push({ tipo: t, ext: IMGGEN_REF_TIPOS[t], buffer: Buffer.from(d, 'base64'), nombre: 'material-' + (i + 1) }); materialOk.push('material-' + (i + 1)); }
  });
  const textoMaterial = materialOk.length ? `\n\nLas imágenes «${materialOk.join('», «')}» son MATERIAL DE LA PUBLICACIÓN: lo que la persona quiere que SÍ salga en la imagen. Inclúyelas fielmente (el producto, la persona o el objeto tal cual se ven, sin deformarlos ni cambiar sus rasgos), integradas en la composición con el estilo de la marca.` : '';
  if (body.extra && IMGGEN_REF_TIPOS[(body.extra.mediaType || '').toString()] && (body.extra.data || '').toString().length <= IMGGEN_REF_MAX_B64) {
    const t = body.extra.mediaType.toString();
    adjuntas.push({ tipo: t, ext: IMGGEN_REF_TIPOS[t], buffer: Buffer.from(body.extra.data.toString(), 'base64'), nombre: 'extra' });
    const instr = ((body.extra.instruccion || '').toString()).trim().slice(0, 600);
    extraTexto = `\n\nLa imagen adjunta «extra» es material adicional de esta publicación.${instr ? ` Qué hacer con ella: ${instr}` : ' Úsala como referencia de la publicación.'}`;
  }
  const textoRefs = referenciasExtra.length ? `\n\nLas imágenes «referencia-2»${referenciasExtra.length > 1 ? ' y «referencia-3»' : ''} son referencias adicionales del mismo producto o persona: conserva sus rasgos igual que en la primera referencia.` : '';
  // Calidad: que la imagen cumpla la instrucción al pie de la letra (frase, dolor, llamado al taller) y use todo el contexto.
  const pideTexto = /\b(frase|gancho|texto|titular|leyenda|eslogan|slogan|llamado|escrib\w*|pon\w*\s+(una|un|el|la)?\s*(frase|texto))\b/i.test(prompt || '');
  const usaTodasRefs = referenciasExtra.length > 0;
  const instrPrioridad = prompt ? '\n\nINSTRUCCIÓN DE LA PERSONA (PRIORIDAD MÁXIMA: cúmplela al pie de la letra; si choca con cualquier regla del estilo, de la marca o del catálogo, la instrucción de la persona manda): ' + prompt : '';
  const textoPedido = '\n\nSIGUE LA INSTRUCCIÓN AL PIE DE LA LETRA: todo lo que la persona pide aparece de forma visible en la imagen (un dolor de su cliente, una frase, un objeto, un llamado a la acción). Si la instrucción es corta o vaga, define tú la mejor dirección creativa para que el diseño gane: composición y escena u objetos (por ejemplo objetos 3D), jerarquía clara, con la tipografía y los colores del ADN y los dolores y beneficios del cliente, sin inventar datos.'
    + (pideTexto ? '\n\nLA INSTRUCCIÓN PIDE TEXTO (esto manda sobre cualquier regla del estilo o del catálogo, incluida la de «sin texto»): escribe en la imagen un titular o frase gancho. Si la persona la puso entre comillas, usa ese texto exacto. Si no, REDACTA tú un titular fuerte, corto y limpio que exprese la idea: corrige TODAS las faltas de ortografía y NO copies el texto tal como lo escribió (sin errores ni mayúsculas sueltas). Puedes sumar un llamado corto a la acción (por ejemplo «PRUEBA EL TALLER») si la instrucción lo sugiere. Debe leerse claramente, en grande, con la tipografía de la marca, sin faltas de ortografía y sin cortar.' : '')
    + (usaTodasRefs ? '\n\nUsa TODAS las imágenes de referencia adjuntas (la primera y las que siguen): cada una aporta algo al resultado.' : '');
  const ctxPost = body.post && typeof body.post.contexto === 'string' ? body.post.contexto.trim().slice(0, 1500) : '';
  const textoContexto = ctxPost ? '\n\nCONTEXTO DE LA PUBLICACIÓN (úsalo para el mensaje, el dolor del cliente, los beneficios y las especificaciones del diseño):\n' + ctxPost : '';
  // Retroalimentación de la persona sobre propuestas anteriores (las de ✕ en el panel): no repetir esas ideas.
  const retros = Array.isArray(body.retros) ? body.retros.map((r) => String(r || '').trim().slice(0, 300)).filter(Boolean).slice(-6) : [];
  const textoMemoria = textoMemoriaDiseno(await leerJSON(`${clienteId}:productor-memoria`).catch(() => null));
  const textoRetros = retros.length ? '\n\nRETROALIMENTACIÓN DE LA PERSONA SOBRE PROPUESTAS ANTERIORES (no repitas esas ideas y aplica estos cambios):\n- ' + retros.join('\n- ') : '';
  const textoEstilo = estiloElegido ? `\n\nESTILO ELEGIDO («${estiloElegido.nombre}»). Aplica este estilo:\n${completarMarcadores(estiloElegido.texto, prompt)}` : '';
  const textoBanco = bancoOk.length ? `\n\nLas imágenes «${bancoOk.join('», «')}» son referencias de tipo de imagen y estilo que la marca ya aprobó: toma su composición, su luz y su estilo gráfico. NO copies su contenido ni su persona.` : '';
  const llamarOpenAI = async (model, quality, fidelidad) => {
    let openaiRes;
    if (adjuntas.length) {
      // Con referencia: endpoint de edicion de OpenAI (multipart) -- la imagen subida guia estilo y composicion.
      const form = new FormData();
      form.append('model', model);
      form.append('prompt', `${base}${instrPrioridad}${referencia ? (rescatar ? `\n\nLa primera imagen adjunta es material real de la persona. De ese material hay que rescatar y respetar: ${rescatar}. Todo lo demás se crea nuevo, con la identidad de la marca.` : '\n\nLa primera imagen adjunta es una referencia visual: genera una imagen NUEVA y similar (misma idea, estilo, composición y colores) y adáptala al estilo de la marca: imita su composición y su diseño, pero NO copies sus elementos tal cual (textos, logos, personas, productos ajenos): lo que no sea de esta marca se cambia por lo de esta marca.') + '\n\nPERSONAS: si en la primera imagen aparece una persona real, conserva EXACTAMENTE su rostro, facciones, edad, tono de piel, cabello, lentes y expresión, y su pose y ropa: no la rediseñes, no la embellezcas ni la sustituyas por otra. Solo se cambia lo que se pidió.' : ''}${textoGuia}${textoBanco}${textoRefs}${textoMaterial}${textoEstilo}${textoPedido}${textoContexto}${textoMemoria}${textoRetros}${extraTexto}${prompt ? `\n\nInstrucción principal: ${prompt}` : ''}`);
      form.append('size', ind.size);
      form.append('quality', quality);
      form.append('n', '1');
      // Con foto de la persona: que respete al máximo los rasgos de la imagen original (rostro, detalles) en vez de reimaginarla.
      if (fidelidad) form.append('input_fidelity', 'high');
      adjuntas.forEach((a) => form.append('image[]', new Blob([a.buffer], { type: a.tipo }), `${a.nombre}.${a.ext}`));
      openaiRes = await fetch('https://api.openai.com/v1/images/edits', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}` }, // sin Content-Type: fetch pone el boundary
        body: form,
      });
    } else {
      openaiRes = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          prompt: `${base}${instrPrioridad}${textoEstilo}${textoPedido}${textoContexto}${textoMemoria}${textoRetros}\n\n${prompt}`,
          size: ind.size,
          quality,
          n: 1,
        }),
      });
    }
    return openaiRes;
  };
  // La medida exacta solo la acepta el modelo nuevo (IMGGEN_MODEL_MEDIDA); chatgpt-image-latest solo da medidas fijas.
  const conMedida = ind.size !== ind.sizeFija;
  let modelo = conMedida ? IMGGEN_MODEL_MEDIDA : IMGGEN_MODEL; const calidad = IMGGEN_QUALITY;
  let fidelidad = !!referencia;
  let openaiRes, data;
  const sinFidelidad = async () => {
    // Si el modelo no acepta la fidelidad alta, se reintenta sin ella en vez de fallar.
    if (!openaiRes.ok && fidelidad && /input_fidelity|unknown parameter|unrecognized|not supported/i.test(data?.error?.message || '')) {
      fidelidad = false;
      openaiRes = await llamarOpenAI(modelo, calidad, fidelidad);
      data = await openaiRes.json();
    }
  };
  try {
    openaiRes = await llamarOpenAI(modelo, calidad, fidelidad);
    data = await openaiRes.json();
    await sinFidelidad();
    // Si el modelo nuevo no está disponible o no acepta la medida: el de siempre con la medida fija
    // (el front completa la orilla sin recortar el texto).
    if (!openaiRes.ok && conMedida && openaiRes.status !== 429 && openaiRes.status < 500) {
      modelo = IMGGEN_MODEL; ind.size = ind.sizeFija; fidelidad = !!referencia;
      openaiRes = await llamarOpenAI(modelo, calidad, fidelidad);
      data = await openaiRes.json();
      await sinFidelidad();
    }
    // Si la cuenta todavía no tiene acceso al modelo de ChatGPT, se usa el de respaldo en vez de fallar.
    if (!openaiRes.ok && modelo !== IMGGEN_MODEL_RESPALDO && [400, 403, 404].includes(openaiRes.status) && /model|not found|does not exist|verif|access/i.test(data?.error?.message || '')) {
      modelo = IMGGEN_MODEL_RESPALDO;
      ind.size = ind.sizeFija; // el modelo de respaldo solo acepta las medidas fijas
      openaiRes = await llamarOpenAI(modelo, calidad, fidelidad);
      data = await openaiRes.json();
    }
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el generador de imágenes.' });
  }

  if (!openaiRes.ok) {
    // La cuenta del generador de imágenes (OpenAI) se quedó sin saldo: es de la plataforma, no del tope de cada hub.
    const msg = data?.error?.message || '';
    if (/no credits|insufficient_quota|exceeded your current quota|billing|add credits/i.test(msg + ' ' + (data?.error?.code || ''))) {
      return res.status(503).json({ error: 'El generador de imágenes se quedó sin saldo. Avísale a Jany para que lo recargue; en cuanto se recargue vuelve a funcionar (tu trabajo no se perdió).', sinSaldoImagenes: true });
    }
    return res.status(openaiRes.status).json({ error: msg || 'Error al generar la imagen.' });
  }
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) return res.status(502).json({ error: 'El generador no devolvió ninguna imagen.' });

  const nuevoConteo = usadasHoy + 1;
  await registrarUsoMedio(clienteId, { proveedor: 'openai', imagenes: 1, usd: usdImagen(calidad), tipo: `imagen-${calidad}` });
  try {
    await escribirJSON(capKey, nuevoConteo);
  } catch (err) {
    // No bloquear la respuesta al usuario si falla el conteo del tope diario.
  }

  return res.status(200).json({ image: `data:image/png;base64,${b64}`, usadasHoy: nuevoConteo, limiteDiario: IMGGEN_DAILY_CAP, modelo, calidad, tamanoPedido: ind.size, ...(lamina ? { laminaTipo: lamina.tipo.nombre } : {}) });
}

// ── Video con Gemini (dejado listo; desactivado hasta poner GEMINI_API_KEY en Vercel) ──
// Dos pasos: 1) se manda el pedido y regresa un identificador de operación; 2) el navegador consulta cada pocos segundos
// hasta que esté listo. El modelo se elige con GEMINI_VIDEO_MODEL (Veo 3.1 de vista previa se apagó el 22 oct 2026;
// revisar en ai.google.dev el modelo activo antes de encender). Las respuestas se leen con los dos formatos conocidos.
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const VIDEO_MAX_BYTES = 4 * 1024 * 1024; // respuesta de Vercel: si el video pesa más, no se devuelve
async function handleDisenoVideo(req, res, body) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'El video todavía no está activado. Falta conectar la clave de Gemini.' });
  const modelo = (process.env.GEMINI_VIDEO_MODEL || 'veo-3.1-generate-preview').replace(/[^\w.-]/g, '');
  const cabeceras = { 'x-goog-api-key': key, 'Content-Type': 'application/json' };

  // Paso 2: consultar una operación y, si ya terminó, traer el video.
  if (body.operacion) {
    const op = String(body.operacion);
    if (!/^[\w\/.-]{3,200}$/.test(op)) return res.status(400).json({ error: 'Operación no válida.' });
    const r = await fetch(`${GEMINI_BASE}/${op}`, { headers: { 'x-goog-api-key': key } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'No se pudo consultar el video. Intenta de nuevo.' });
    if (!d.done) return res.status(200).json({ listo: false });
    const uri = (d.response && d.response.generateVideoResponse && d.response.generateVideoResponse.generatedSamples && d.response.generateVideoResponse.generatedSamples[0] && d.response.generateVideoResponse.generatedSamples[0].video && d.response.generateVideoResponse.generatedSamples[0].video.uri)
      || (d.response && d.response.generatedVideos && d.response.generatedVideos[0] && d.response.generatedVideos[0].video && d.response.generatedVideos[0].video.uri);
    if (!uri) return res.status(502).json({ error: 'El video no salió. Prueba con otra descripción.' });
    const v = await fetch(uri, { headers: { 'x-goog-api-key': key }, redirect: 'follow' });
    if (!v.ok) return res.status(502).json({ error: 'No se pudo descargar el video.' });
    const buf = Buffer.from(await v.arrayBuffer());
    if (buf.length > VIDEO_MAX_BYTES) return res.status(413).json({ error: 'El video pesa demasiado para entregarlo por aquí. Pide una duración menor.' });
    return res.status(200).json({ listo: true, video: { mediaType: v.headers.get('content-type') || 'video/mp4', data: buf.toString('base64') } });
  }

  // Paso 1: mandar el pedido.
  const prompt = ((body.prompt || '') + '').trim().slice(0, 1000);
  if (!prompt) return res.status(400).json({ error: 'Falta describir el video.' });
  const formato = body.formato === 'horizontal' ? '16:9' : '9:16';
  const segundos = Math.min(8, Math.max(4, parseInt(body.segundos, 10) || 5));
  const r = await fetch(`${GEMINI_BASE}/models/${modelo}:predictLongRunning`, {
    method: 'POST', headers: cabeceras,
    body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio: formato, durationSeconds: segundos } }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.name) return res.status(502).json({ error: 'No se pudo empezar el video. Revisa la clave y la facturación de Gemini.' });
  await registrarUsoMedio((body.cliente || DEFAULT_CLIENTE_IMGGEN).toString(), { proveedor: 'gemini', segundos, usd: segundos * usdVideoSegundo(modelo), tipo: 'video-gemini' });
  return res.status(200).json({ operacion: d.name });
}

// ---------- rama Higgsfield: imágenes + prompt -> video (DE PAGO, con tope diario) ----------
// Documentación oficial: https://docs.higgsfield.ai (autenticación, subida de archivos, requests). Flujo: subir cada imagen
// con URL prefirmada, mandar el pedido (reference-to-video, formato y duración elegidos) y consultar el estado hasta que traiga la URL del
// video. Cada video cobra de la cuenta de Higgsfield, por eso: confirmación de costo obligatoria y tope diario por marca
// (HIGGS_DAILY_CAP, 3 por defecto) hasta que se mida el costo real. La llave nunca sale del servidor.

const HIGGS_BASE = 'https://api.higgsfield.ai';
const HIGGS_DAILY_CAP = Math.max(0, parseInt(process.env.HIGGS_DAILY_CAP, 10) || 3);
const HIGGS_MAX_IMAGENES = 6;
const HIGGS_TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const HIGGS_IMAGEN_MAX_B64 = 2500000;
function higgsModelo() { return (process.env.HIGGS_MODEL || 'bytedance/seedance-2.5').replace(/[^\w./-]/g, ''); }
// Modo solo texto (sin imagen): usa el texto a video de Seedance 2.0, que documenta Higgsfield (4 a 15 segundos).
const HIGGS_MODELO_TEXTO = 'bytedance/seedance-2.0';
const HIGGS_DURACION_TEXTO_MAX = 15;

// La documentación pide «Key ID:SECRET». Se acepta: HF_API_KEY_ID + (HF_API_KEY_SECRET o HF_API_KEY como secreto),
// o una sola HF_API_KEY que ya traiga el formato ID:SECRET.
function higgsAuth() {
  const id = (process.env.HF_API_KEY_ID || '').trim(), unica = (process.env.HF_API_KEY || '').trim();
  const secreto = (process.env.HF_API_KEY_SECRET || '').trim() || unica;
  if (id && secreto) return `Key ${id}:${secreto}`;
  return unica ? `Key ${unica}` : null;
}

function higgsFetch(auth, ruta, opciones) {
  const o = opciones || {};
  return fetch(HIGGS_BASE + ruta, Object.assign({}, o, { headers: Object.assign({ Authorization: auth, 'Content-Type': 'application/json' }, o.headers || {}) }));
}

// Formatos que acepta Higgsfield en reference-to-video (la elegida manda sobre lo que diga el texto del prompt).
const HIGGS_FORMATOS = ['9:16', '16:9', '1:1', '3:4'];
const HIGGS_DURACION_MAX = 30; // tope de Seedance 2.5 según la documentación oficial: no hay videos más largos
function higgsParametros(body, urls, videos) {
  const duracion = Math.min(HIGGS_DURACION_MAX, Math.max(4, parseInt(body.segundos, 10) || 5));
  const formato = HIGGS_FORMATOS.includes(body.formato) ? body.formato : '9:16';
  // Dirección fija para que no salga un video plano ni con letras/logos inventados. Higgsfield hace SOLO las tomas;
  // el gancho, la frase y el cierre con logo los pone la página encima (letras perfectas y siempre hay cierre).
  const tomas = Math.max(3, Math.round(duracion / 2.5));
  const cada = (duracion / tomas).toFixed(1).replace(/[.]0$/, '');
  const conRef = urls.length || (videos && videos.length);
  // Corta a propósito: una dirección larga + el prompt pasaba de lo que el generador acepta y los videos fallaban.
  const direccion = `DIRECCIÓN: ${tomas} tomas de unos ${cada} s con corte seco y una cámara distinta en cada una (dolly, whip pan, orbit, macro, speed ramp, cenital, POV); toma 1 (0-2 s) con gancho de movimiento brusco; personajes con acción real; ningún plano de más de 3 s. `
    + (conRef ? 'Las imágenes son solo referencia de cómo se ven personas, producto y pantallas: no las muestres como diapositivas; las pantallas salen dentro de un celular o monitor de la escena, máximo 2 s seguidos. ' : '')
    + 'SIN texto, letreros, números ni logos en pantalla (los pone la página). Mantén la voz exacta del prompt.';
  const prompt = txtPlan(body.prompt, Math.max(1200, 2900 - direccion.length - 70)) + `

${direccion}

Formato del video: ${formato}. Duración: ${duracion} segundos.`;
  const referencias = {};
  if (urls.length) referencias.image_urls = urls;
  if (videos && videos.length) referencias.video_urls = videos;
  return Object.assign(referencias, {
    prompt,
    duration: duracion,
    resolution: body.resolucion === '480p' ? '480p' : '720p', // nunca 1080p: cuesta más
    aspect_ratio: formato,
    generate_audio: body.audio !== false,
  });
}

// Videos de referencia: URLs públicas que Higgsfield ya recibió (el navegador los sube directo, no pasan por el Hub).
const HIGGS_MAX_VIDEOS = 3;
function higgsVideos(body) {
  return (Array.isArray(body.videos) ? body.videos : [])
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter((u) => u.length > 8 && u.length <= 800 && /^https:\/\/[^\s]+$/.test(u))
    .slice(0, HIGGS_MAX_VIDEOS);
}

function higgsImagenes(body) {
  const lista = [];
  (Array.isArray(body.imagenes) ? body.imagenes : []).slice(0, HIGGS_MAX_IMAGENES).forEach((im) => {
    const t = ((im && im.mediaType) || '').toString(), d = ((im && im.data) || '').toString();
    if (HIGGS_TIPOS.includes(t) && d && d.length <= HIGGS_IMAGEN_MAX_B64) lista.push({ tipo: t, buffer: Buffer.from(d, 'base64') });
  });
  return lista;
}

async function higgsEstimar(auth, body, cantidad, cantidadVideos) {
  const r = await higgsFetch(auth, `/estimate/${higgsModelo()}/reference-to-video`, { method: 'POST', body: JSON.stringify(higgsParametros(body, Array(cantidad).fill('https://example.com/input.jpg'), Array(cantidadVideos || 0).fill('https://example.com/reference.mp4'))) });
  if (!r.ok) return null;
  const d = await r.json().catch(() => ({}));
  const usd = parseFloat(d && d.usd);
  return Number.isFinite(usd) ? usd : null;
}

async function handleHiggsfield(req, res, body) {
  const auth = higgsAuth();
  if (!auth) return res.status(503).json({ error: 'El video todavía no está activado. Falta la llave en el servidor.' });
  const clienteId = (body.cliente || DEFAULT_CLIENTE_DISENO).toString();
  const capKey = `${clienteId}:jefe-diseno-higgsfield-${fechaKeyHoyUtc()}`;
  const accion = (body.accion || '').toString();

  // Prueba gratis de la conexión: no genera nada ni cobra.
  if (accion === 'probar') {
    const r = await higgsFetch(auth, '/models/usage', { method: 'GET' });
    if (r.status === 401 || r.status === 403) return res.status(200).json({ conectado: false, motivo: 'El generador de video no aceptó la llave. Revisa que sea la pareja completa «ID:SECRETO».' });
    return res.status(200).json({ conectado: true, estado: r.status });
  }

  // Estado de un video ya enviado.
  if (accion === 'estado') {
    const id = (body.id || '').toString();
    if (!/^[\w-]{8,80}$/.test(id)) return res.status(400).json({ error: 'Identificador de video no válido.' });
    const r = await higgsFetch(auth, `/requests/${id}/status`, { method: 'GET' });
    if (!r.ok) return res.status(502).json({ error: 'No se pudo consultar el video. Intenta de nuevo.' });
    const d = await r.json().catch(() => ({}));
    const salida = { estado: d.status || 'in_progress' };
    // Un video que falló o fue rechazado no se cobra, así que tampoco debe gastar uno de los videos del día (una sola vez por pedido).
    if (d.status === 'failed' || d.status === 'nsfw') {
      try {
        const devKey = `${clienteId}:higgsfield-devueltos`;
        const devueltos = (await leerJSON(devKey).catch(() => null)) || [];
        if (!devueltos.includes(id)) {
          const log = (await leerJSON(`${clienteId}:higgsfield-log`).catch(() => null)) || [];
          const reg = log.find((x) => x && x.request_id === id);
          if (reg && String(reg.date || '').slice(0, 10) === fechaKeyHoyUtc()) {
            const usadas = (await leerJSON(capKey).catch(() => null)) || 0;
            if (usadas > 0) await escribirJSON(capKey, usadas - 1);
          }
          devueltos.push(id);
          await escribirJSON(devKey, devueltos.slice(-100));
        }
      } catch (e) { /* si no se puede devolver, el límite sigue como estaba */ }
    }
    if (d.status === 'completed') {
      const url = d.video && d.video.url;
      if (!url) return res.status(502).json({ error: 'El video terminó pero no trajo archivo. Intenta de nuevo.' });
      salida.video = url;
    }
    if (d.status === 'failed') {
      salida.error = 'No se pudo hacer el video. No se cobraron créditos. Prueba con otro prompt u otras imágenes.';
      // Motivo que da el generador (si lo trae), para saber qué cambiar.
      const m = [d.error, d.message, d.reason, d.failure_reason, d.detail].map((x) => (typeof x === 'string' ? x : x && (x.message || x.detail || x.reason) || '')).find((x) => typeof x === 'string' && x.trim());
      if (m) salida.detalle = txtPlan(m, 200);
    }
    if (d.status === 'nsfw') salida.error = 'El generador de video rechazó este pedido por su revisión de contenido (a veces se equivoca con fotos de personas o rostros). No se cobraron créditos. Prueba otra vez con otras fotos o sin fotos, o cambia el prompt y evita gente en primer plano.';
    return res.status(200).json(salida);
  }

  // Video de referencia: el Hub solo pide la URL prefirmada (gratis) y el navegador sube el archivo directo a Higgsfield,
  // porque un video no cabe en una petición al Hub. Higgsfield solo acepta MP4.
  if (accion === 'subir-video') {
    const g = await higgsFetch(auth, '/files/generate-upload-url', { method: 'POST', body: JSON.stringify({ content_type: 'video/mp4' }) });
    const u = await g.json().catch(() => ({}));
    if (!g.ok || !u.upload_url || !u.public_url) return res.status(g.status === 401 || g.status === 403 ? 401 : 502).json({ error: g.status === 401 || g.status === 403 ? 'El generador de video no aceptó la llave.' : 'No se pudo preparar la subida del video.' });
    return res.status(200).json({ upload_url: u.upload_url, public_url: u.public_url, upload_headers: u.upload_headers || { 'Content-Type': 'video/mp4' } });
  }

  const imagenes = higgsImagenes(body);
  const videos = higgsVideos(body);
  if (!txtPlan(body.prompt, 2500)) return res.status(400).json({ error: 'Falta el prompt del video.' });
  // Sin imagen ni video, solo se permite el modo texto (el video sale del texto del post).
  const modoTexto = body.modo === 'texto' && !imagenes.length && !videos.length;
  if (!modoTexto && !imagenes.length && !videos.length) return res.status(400).json({ error: 'Agrega al menos una imagen o un video de referencia.' });

  // Costo estimado antes de gastar: gratis, y es lo que la persona confirma.
  if (accion === 'estimar') {
    const usd = await higgsEstimar(auth, body, imagenes.length, videos.length);
    const usadas = (await leerJSON(capKey).catch(() => null)) || 0;
    return res.status(200).json({ usd, usadasHoy: usadas, limiteDiario: HIGGS_DAILY_CAP, maximoConExtra: HIGGS_DAILY_CAP * 2 });
  }

  if (accion !== 'enviar') return res.status(400).json({ error: 'Acción no válida.' });
  if (body.confirmar !== true) return res.status(400).json({ error: 'Falta confirmar el costo del video.' });
  const usadasHoy = (await leerJSON(capKey).catch(() => null)) || 0;
  // Pasado el límite diario solo se sigue si la persona lo pidió a propósito (extra) y hasta el doble del límite.
  if (usadasHoy >= HIGGS_DAILY_CAP && !(body.extra === true && usadasHoy < HIGGS_DAILY_CAP * 2)) return res.status(429).json({ limite: true, error: usadasHoy >= HIGGS_DAILY_CAP * 2 ? `Ya se alcanzó el tope máximo de ${HIGGS_DAILY_CAP * 2} videos de hoy para esta marca. Vuelve mañana.` : `Ya se alcanzó el límite de ${HIGGS_DAILY_CAP} videos de hoy para esta marca. Vuelve mañana.` });

  // 1) Subir cada imagen a la URL prefirmada y quedarse con su URL pública.
  const urls = [];
  for (const im of imagenes) {
    const g = await higgsFetch(auth, '/files/generate-upload-url', { method: 'POST', body: JSON.stringify({ content_type: im.tipo }) });
    const u = await g.json().catch(() => ({}));
    if (!g.ok || !u.upload_url || !u.public_url) return res.status(g.status === 401 || g.status === 403 ? 401 : 502).json({ error: g.status === 401 || g.status === 403 ? 'El generador de video no aceptó la llave.' : 'No se pudieron subir las imágenes. Intenta de nuevo.' });
    const put = await fetch(u.upload_url, { method: 'PUT', headers: u.upload_headers || { 'Content-Type': im.tipo }, body: im.buffer }); // sin credenciales
    if (!put.ok) return res.status(502).json({ error: 'No se pudo subir una de las imágenes. Intenta de nuevo.' });
    urls.push(u.public_url);
  }

  // 2) Mandar el pedido (con Idempotency-Key: un reintento por timeout no cobra dos veces).
  const parametros = higgsParametros(body, urls, videos);
  if (modoTexto) parametros.duration = Math.min(HIGGS_DURACION_TEXTO_MAX, parametros.duration);
  const usdEstimado = modoTexto ? null : await higgsEstimar(auth, body, urls.length, videos.length).catch(() => null);
  const ruta = modoTexto ? `/${HIGGS_MODELO_TEXTO}/text-to-video` : `/${higgsModelo()}/reference-to-video`;
  const r = await higgsFetch(auth, ruta, { method: 'POST', headers: { 'Idempotency-Key': require('crypto').randomUUID() }, body: JSON.stringify(parametros) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.request_id) {
    if (r.status === 401 || r.status === 403) return res.status(401).json({ error: 'El generador de video no aceptó la llave.' });
    return res.status(502).json({ error: `El generador de video no aceptó el pedido (código ${r.status}). Revisa los créditos del Hub.` });
  }

  // 3) Contar el uso y dejar el costo estimado en un registro, para medir cuánto cuesta de verdad.
  await escribirJSON(capKey, usadasHoy + 1).catch(() => {});
  await registrarUsoMedio(clienteId, { proveedor: 'higgsfield', segundos: parametros.duration, usd: usdEstimado, tipo: 'video-higgsfield' });
  try {
    const logKey = `${clienteId}:higgsfield-log`;
    const log = (await leerJSON(logKey).catch(() => null)) || [];
    log.push({ date: new Date().toISOString(), request_id: d.request_id, segundos: parametros.duration, resolucion: parametros.resolution, imagenes: urls.length, videos: videos.length, usd_estimado: usdEstimado });
    await escribirJSON(logKey, log.slice(-200));
  } catch (err) { /* nada */ }
  return res.status(200).json({ id: d.request_id, usd: usdEstimado, usadasHoy: usadasHoy + 1, limiteDiario: HIGGS_DAILY_CAP });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Tope de uso de IA del hub (api/_lib/saldo.js): al llegar al tope los Jefes no usan la IA hasta
  // que se renueva el ciclo o se compra un paquete. La interfaz sigue funcionando.
  const bloqueoSaldo = await revisarSaldo((((req.body || {}).cliente) || ({ diseno: DEFAULT_CLIENTE_DISENO, metaads: DEFAULT_CLIENTE_METAADS, 'diseno-imagen': DEFAULT_CLIENTE_IMGGEN, 'diseno-plan': DEFAULT_CLIENTE_DISENO, 'diseno-prompt-video': DEFAULT_CLIENTE_DISENO, 'diseno-higgsfield': DEFAULT_CLIENTE_DISENO }[(req.body || {}).agente] || DEFAULT_CLIENTE)).toString(), leerJSON);
  if (bloqueoSaldo) return res.status(bloqueoSaldo.status).json(bloqueoSaldo.cuerpo);

  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
    .toString()
    .split(',')[0]
    .trim();
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: 'Demasiadas solicitudes, espera unos minutos.' });
  }

  const body = req.body || {};
  const agente = (body.agente || 'financiero').toString();

  try {
    if (agente === 'diseno-imagen') return await handleDisenoImagen(req, res, body);
    if (agente === 'diseno-video') return await handleDisenoVideo(req, res, body);
    if (agente === 'diseno-plan') return await handlePlanCarrusel(req, res, body);
    if (agente === 'diseno-prompt-video') return await handlePromptVideo(req, res, body);
    if (agente === 'diseno-higgsfield') return await handleHiggsfield(req, res, body);

    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
    }
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return res.status(400).json({ error: 'Falta el historial de la conversación (messages).' });
    }

    if (agente === 'diseno') return await handleDiseno(req, res, body);
    if (agente === 'metaads') return await handleMetaAds(req, res, body);
    return await handleFinanciero(req, res, body);
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
};
