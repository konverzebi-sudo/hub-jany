// Endpoint server-side para el Jefe Contenido -- genera las 5 tablas de Ideas de Contenido
// Evergreen (Viral / Educativo / Venta / Entretenimiento / Testimonio) a partir del mismo
// CONTEXTO DEL NEGOCIO que usa Jefe 366 + lo ya guardado en sus Notas de Comunicación
// Evergreen (angulos, frases maestras, tono). Multi-tenant, sin datos hardcoded de ninguna marca.

const fs = require('fs');
const path = require('path');
const { sql } = require('@vercel/postgres');
const { sumarAlMes } = require('./_lib/uso-mensual');
const { revisar: revisarSaldo, cobrar: cobrarSaldo } = require('./_lib/saldo');
const { systemConCache, camposUso } = require('./_lib/cache-claude');
const { resumenComunicaciones366, conLector: lectorMemoria366 } = require('./_lib/memoria-366');

const DEFAULT_CLIENTE = 'jefeshub';
const PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-ideas-contenido-366.md');
const CONTEXT_CHAR_LIMIT = 22000; // red de seguridad: cada sección ya trae su propio tope
const HISTORIAL_IDEAS_MAX = 60; // títulos de ideas ya generadas que se recuerdan por cliente
const IDEAS_PREVIAS_EN_PROMPT = 30; // cuántos se le muestran al modelo para que no los repita

let fixedPromptCache = null;
function cargarPromptFijo() {
  if (fixedPromptCache) return fixedPromptCache;
  fixedPromptCache = fs.readFileSync(PROMPT_PATH, 'utf-8');
  return fixedPromptCache;
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 15;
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

const memoria366 = lectorMemoria366(leerJSON);

function truncar(str, limite) {
  if (!str) return str;
  return str.length > limite ? str.slice(0, limite) + '\n[...recortado...]' : str;
}

// ---------- formateo del CONTEXTO DEL NEGOCIO (mismo patron que api/consultor-366.js) ----------

function formatearIdentidad(d) {
  if (!d) return null;
  const lineas = [];
  if (d.nombre) lineas.push(`Nombre: ${d.nombre}`);
  if (d.giro_categoria || d.giro_texto) lineas.push(`Giro: ${d.giro_texto || d.giro_categoria}`);
  if (d.producto_estrella) lineas.push(`Producto estrella: ${d.producto_estrella}`);
  if (lineas.length === 0) return null;
  return 'IDENTIDAD DEL NEGOCIO:\n' + lineas.join('\n');
}

function formatearTono(d) {
  if (!d) return null;
  const lineas = [];
  if (Array.isArray(d.tonos) && d.tonos.length) lineas.push(`Tonos: ${d.tonos.join(', ')}`);
  if (Array.isArray(d.palabras_si) && d.palabras_si.length) lineas.push(`Palabras que sí usa: ${d.palabras_si.join(', ')}`);
  if (Array.isArray(d.palabras_no) && d.palabras_no.length) lineas.push(`Palabras que NO usa: ${d.palabras_no.join(', ')}`);
  if (lineas.length === 0) return null;
  return 'TONO DE MARCA:\n' + lineas.join('\n');
}

// Perfiles de cliente: misma llave que usa Jefe 366 para su "Perfil de Cliente" en pestañas
// (brand-book.audiencias, {lista:[...]}) -- una sola fuente de verdad, se edita solo en Jefe 366,
// el ADN la muestra de solo lectura. El orden de la lista es la prioridad de compra.
async function leerAudiencias(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.audiencias`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  const viejo = await leerJSON(`${clienteId}:brand-book.audiencia`).catch(() => null);
  if (Array.isArray(viejo) && viejo.length) return viejo;
  if (viejo && viejo.descripcion_clientes) return [{ nombre: 'Perfil Principal', quien_compra: viejo.descripcion_clientes }];
  const perfil366 = (await leerJSON(`${clienteId}:brand-book.366-perfil-cliente`).catch(() => null))
    || (await leerJSON(`${clienteId}:brand-book.evergreen-perfil-cliente`).catch(() => null));
  if (perfil366 && Object.keys(perfil366).length) return [Object.assign({ nombre: 'Perfil Principal' }, perfil366)];
  return [];
}

// Columnas EXACTAS (deben calzar con CAMPO_LOOKUP de consultor-366.html) para las tablas de
// Perfil de Cliente 366 -- sin esto se mostrarían las claves internas del objeto en vez de los
// nombres de columna reales.
const TABLAS_AUDIENCIAS_366 = [
  { campo: 'dolores', titulo: 'Dolores (visibles y ocultos)', columnas: [{ key: 'visible', label: 'Visible' }, { key: 'oculto', label: 'Oculto' }] },
  { campo: 'miedos', titulo: 'Miedos', columnas: [{ key: 'miedo', label: 'Miedo' }, { key: 'frena', label: 'Cómo puede frenar la compra' }] },
  { campo: 'deseos', titulo: 'Deseos (visibles y secretos)', columnas: [{ key: 'visible', label: 'Visible' }, { key: 'secreto', label: 'Secreto' }] },
  { campo: 'objeciones', titulo: 'Objeciones', columnas: [{ key: 'tipo', label: 'Tipo' }, { key: 'objecion', label: 'Objeción' }, { key: 'porque', label: 'Por qué la tiene' }, { key: 'resuelve', label: 'Cómo podemos resolverla' }] },
  { campo: 'frases_reales', titulo: 'Frases reales del cliente', columnas: [{ key: 'frase', label: 'Frase real' }, { key: 'revela', label: 'Qué revela' }, { key: 'respuesta', label: 'Respuesta estratégica' }, { key: 'tono', label: 'Tono recomendado' }] },
];

function formatearAudiencias(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((a) => a && (a.nombre || a.ocupacion || a.descripcion_breve))
    .map((a, i) => {
      const l = [`Perfil ${i + 1}${a.nombre ? ': ' + a.nombre : ''} (prioridad de compra ${i + 1} de ${items.length})`];
      if (a.producto_relacionado) l.push(`  Producto/oferta que más probablemente compra: ${a.producto_relacionado}`);
      if (a.miedo_deseo) l.push(`  Miedo/deseo: ${a.miedo_deseo}`);
      if (a.que_busca) l.push(`  Qué busca: ${a.que_busca}`);
      if (a.frases) l.push(`  Frases reales de clientes: ${a.frases}`);
      if (a.que_convenceria) l.push(`  Qué lo convencería: ${a.que_convenceria}`);
      if (a.insight_estrategico) l.push(`  Insight estratégico: ${a.insight_estrategico}`);
      TABLAS_AUDIENCIAS_366.forEach(({ campo, titulo, columnas }) => {
        const f = formatearTabla(a[campo], columnas, `  ${titulo}`);
        if (f) l.push(f);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'PERFILES DE CLIENTE (de Jefe 366, ordenados de mayor a menor probabilidad de compra -- si el producto que se está trabajando coincide con el "producto relacionado" de un perfil, prioriza ese perfil; si no, usa el primero de la lista):\n' + bloques.join('\n\n');
}

function formatearCatalogo(items, grupos, grupoId) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const nombrePorGrupo = {};
  (grupos || []).forEach((g) => { nombrePorGrupo[g.id] = g.nombre; });
  let filtrados = items.filter((p) => p && p.nombre);
  if (grupoId) filtrados = filtrados.filter((p) => p.grupo_id === grupoId);
  if (filtrados.length === 0) return null;
  const lineas = filtrados.map((p) => {
    const partes = [p.nombre];
    if (p.tipo) partes.push(p.tipo);
    if (p.grupo_id && nombrePorGrupo[p.grupo_id]) partes.push(`grupo: ${nombrePorGrupo[p.grupo_id]}`);
    if (p.notas) partes.push(`notas: ${p.notas}`);
    return '- ' + partes.join(' · ');
  });
  return 'CATÁLOGO DE PRODUCTOS' + (grupoId && nombrePorGrupo[grupoId] ? ` (grupo: ${nombrePorGrupo[grupoId]})` : '') + ':\n' + lineas.join('\n');
}

function formatearTabla(filas, columnas, titulo) {
  if (!Array.isArray(filas) || filas.length === 0) return null;
  const utiles = filas.filter((f) => f && Object.values(f).some((v) => (v || '').toString().trim()));
  if (utiles.length === 0) return null;
  const lineas = utiles.map((f) => columnas.map((c) => f[c.key] ? `${c.label}: ${f[c.key]}` : null).filter(Boolean).join(' | '));
  return titulo + ':\n' + lineas.map((l) => '- ' + l).join('\n');
}

function formatearComunicacion366(d) {
  if (!d) return null;
  const bloques = [];
  const textoLineas = [];
  if (d.posicionamiento) textoLineas.push(`Posicionamiento: ${d.posicionamiento}`);
  if (d.diferenciador) textoLineas.push(`Diferenciador: ${d.diferenciador}`);
  if (textoLineas.length) bloques.push('ESTRATEGIA DE COMUNICACIÓN 366:\n' + textoLineas.join('\n'));

  bloques.push(formatearTabla(
    d.angulos_evergreen,
    [{ key: 'angulo', label: 'Ángulo' }, { key: 'accion', label: 'Acción' }, { key: 'emocion', label: 'Emoción' }, { key: 'ejemplo', label: 'Ejemplo de mensaje' }],
    'ÁNGULOS EVERGREEN YA DEFINIDOS'
  ));
  bloques.push(formatearTabla(
    d.frases_maestras,
    [{ key: 'frase', label: 'Frase' }, { key: 'activa', label: 'Qué activa' }, { key: 'donde', label: 'Dónde usarla' }],
    'FRASES MAESTRAS YA DEFINIDAS'
  ));

  const finales = bloques.filter(Boolean);
  if (finales.length === 0) return null;
  return finales.join('\n\n');
}

async function formatearConversacion366NoGuardada(clienteId) {
  const mensajes = (await leerJSON(`${clienteId}:366-builder-conversacion`).catch(() => null)) || (await leerJSON(`${clienteId}:evergreen-builder-conversacion`).catch(() => null));
  if (!Array.isArray(mensajes) || mensajes.length === 0) return null;
  const texto = mensajes
    .filter((m) => m && m.role === 'assistant' && typeof m.content === 'string' && m.content.trim())
    .map((m) => m.content.trim())
    .join('\n\n');
  if (!texto) return null;
  const limite = 4000;
  const recortado = texto.length > limite ? '[...conversación anterior omitida...]\n' + texto.slice(-limite) : texto;
  return 'CONVERSACIÓN RECIENTE CON JEFE 366 (puede no estar copiada aún a Notas, pero es información real y reciente del negocio -- tómala en cuenta si aplica):\n\n' + recortado;
}

// Banco de Conversaciones reales de WhatsApp -- se guarda desde Jefe WhatsApp y Ventas
// ({cliente}:whatsapp-convos) y se lee aquí como contexto extra, misma memoria compartida.
async function formatearBancoConversacionesWhatsApp(clienteId) {
  const items = await leerJSON(`${clienteId}:whatsapp-convos`).catch(() => null);
  if (!Array.isArray(items) || items.length === 0) return null;
  const texto = items
    .slice(-10)
    .map((c) => (c && c.text ? c.text.toString().trim() : ''))
    .filter(Boolean)
    .join('\n\n---\n\n');
  if (!texto) return null;
  const limite = 4000;
  const recortado = texto.length > limite ? '[...conversaciones más antiguas omitidas...]\n' + texto.slice(-limite) : texto;
  return 'BANCO DE CONVERSACIONES REALES DE WHATSAPP (guardadas por el usuario en Jefe WhatsApp y Ventas -- son transcripciones reales de clientes, úsalas para frases reales, objeciones y tono; no las inventes ni las repitas tal cual):\n\n' + recortado;
}

// Migración de storage: esta llave vivía bajo el nombre "evergreen-comunicacion" -- si la nueva
// viene vacía, se cae a la vieja (solo lectura, el cliente es quien migra escribiendo hacia adelante).
async function leerComunicacion366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-comunicacion`).catch(() => null);
  if (nuevo) return nuevo;
  return await leerJSON(`${clienteId}:brand-book.evergreen-comunicacion`).catch(() => null);
}

// Cada sección tiene su propio tope: así el 366 y la conversación nunca se quedan fuera por culpa de un ADN largo
// (antes un solo recorte al final del texto cortaba justo lo que más importa). Con un producto elegido se manda
// su Producto 366 y su Comunicación 366 completos; sin producto, un resumen de la comunicación de cada uno.
async function construirContexto(clienteId, grupoId, producto) {
  const [identidad, tono, audiencia, catalogo, grupos, comunicacion, conversacionReciente, bancoConversaciones, detalle366, mapaCampana] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    leerAudiencias(clienteId).catch(() => []),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
    leerComunicacion366(clienteId),
    formatearConversacion366NoGuardada(clienteId).catch(() => null),
    formatearBancoConversacionesWhatsApp(clienteId).catch(() => null),
    producto ? memoria366.construirDetalle366(clienteId, producto.nombre, producto.uid, { producto: 2000, comunicacion: 4500, sistema: 0 }).catch(() => null) : null,
    memoria366.construirMapa(clienteId, producto ? (producto.ficha && producto.ficha.id) || '' : '', 2500).catch(() => null),
  ]);

  const tope = (txt, n) => (txt ? truncar(txt, n) : null);
  const bloquesNegocio = [
    tope(formatearIdentidad(identidad), 1500),
    tope(formatearTono(tono), 1500),
    tope(formatearAudiencias(audiencia), 3500),
    tope(formatearCatalogo(catalogo, grupos, grupoId), producto ? 1500 : 3000),
  ].filter(Boolean);

  const bloque366 = detalle366
    || tope((comunicacion && Array.isArray(comunicacion.lista))
      ? resumenComunicaciones366(comunicacion.lista, grupoId)
      : formatearComunicacion366(comunicacion), 3500);

  const partes = [];
  partes.push(bloquesNegocio.length
    ? 'CONTEXTO DEL NEGOCIO:\n\n' + bloquesNegocio.join('\n\n')
    : 'CONTEXTO DEL NEGOCIO: todavía no hay datos guardados en el ADN de esta marca.');
  partes.push(bloque366
    ? 'CONTEXTO 366 (lo que ya se definió en el Jefe 366):\n\n' + bloque366
    : 'CONTEXTO 366: todavía no hay ángulos ni frases maestras guardadas en el Jefe 366 -- genera con lo que sí haya del ADN.');
  if (mapaCampana) partes.push(mapaCampana);
  if (conversacionReciente) partes.push(truncar(conversacionReciente, 2500));
  if (bancoConversaciones) partes.push(truncar(bancoConversaciones, 1500));

  return truncar(partes.join('\n\n---\n\n'), CONTEXT_CHAR_LIMIT);
}

// ---------- memoria de ideas: lo ya generado no se vuelve a proponer ----------

function tituloIdea(txt) {
  const t = (txt || '').toString().replace(/\s+/g, ' ').trim();
  return t.length > 110 ? t.slice(0, 110) + '…' : t;
}

// Junta los títulos de: el registro que guarda este endpoint (sobrevive a regenerar), las ideas que hoy se ven
// en el Jefe de Contenido y lo que ya está en su calendario. Las más recientes primero, sin repetir.
async function leerIdeasPrevias(clienteId) {
  const [historial, ideasVigentes, calendario] = await Promise.all([
    leerJSON(`${clienteId}:contenido-ideas-366-historial`).catch(() => null),
    leerJSON(`${clienteId}:contenido-ideas-366`).catch(() => null),
    leerJSON(`${clienteId}:agente-contenido`).catch(() => null),
  ]);
  const titulos = [];
  if (Array.isArray(historial)) historial.forEach((h) => titulos.push(tituloIdea(h && h.idea)));
  if (ideasVigentes && typeof ideasVigentes === 'object') {
    Object.values(ideasVigentes).forEach((porCat) => {
      if (!porCat || typeof porCat !== 'object') return;
      Object.values(porCat).forEach((filas) => (Array.isArray(filas) ? filas : []).forEach((fila) => titulos.push(tituloIdea(fila && fila.idea))));
    });
  }
  if (calendario && typeof calendario === 'object') {
    ['contenido', 'historias'].forEach((tab) => (Array.isArray(calendario[tab]) ? calendario[tab] : []).forEach((r) => titulos.push(tituloIdea(r && r.gancho))));
  }
  const vistos = new Set();
  const unicos = [];
  for (let i = titulos.length - 1; i >= 0; i--) {
    const t = titulos[i];
    const clave = t.toLowerCase();
    if (t && !vistos.has(clave)) { vistos.add(clave); unicos.push(t); }
  }
  return unicos.slice(0, IDEAS_PREVIAS_EN_PROMPT);
}

function formatearIdeasPrevias(titulos) {
  if (!titulos.length) return null;
  return 'IDEAS QUE YA SE GENERARON O YA ESTÁN EN EL CALENDARIO (NO las repitas ni las parafrasees: cada idea nueva debe tener otro ángulo, otro gancho y otro formato que estas):\n' +
    titulos.map((t) => '- ' + t).join('\n');
}

async function guardarHistorialIdeas(clienteId, ideasPorCategoria) {
  try {
    const key = `${clienteId}:contenido-ideas-366-historial`;
    const actual = await leerJSON(key).catch(() => null);
    const lista = Array.isArray(actual) ? actual : [];
    const fecha = new Date().toISOString().slice(0, 10);
    Object.keys(ideasPorCategoria).forEach((cat) => {
      (ideasPorCategoria[cat] || []).forEach((fila) => {
        if (fila && fila.idea) lista.push({ idea: tituloIdea(fila.idea), cat, fecha });
      });
    });
    await escribirJSON(key, lista.slice(-HISTORIAL_IDEAS_MAX));
  } catch (err) {
    // La memoria de ideas es un extra: si falla, las ideas igual se entregan.
  }
}

function extractJson(text) {
  if (!text) return null;
  // Quita bloques de código markdown si el modelo los agrego pese a la instruccion.
  const limpio = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    return JSON.parse(limpio);
  } catch (err) {
    // Fallback: busca el primer '{' al primer '}' que cierre balanceado.
  }
  const match = limpio.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch (err) {
    return null;
  }
}

const CATEGORIAS_INFO = {
  viral: 'Contenido Viral',
  educativo: 'Contenido Educativo',
  venta: 'Contenido De Venta',
  entretenimiento: 'Contenido De Entretenimiento',
  testimonio: 'Contenido De Testimonio',
};
const CATEGORIAS = Object.keys(CATEGORIAS_INFO);
const ITEMS_POR_CATEGORIA = 3;

function formatearProducto(items, productoId) {
  if (!productoId || !Array.isArray(items)) return null;
  const p = items.find((it) => it && it.id === productoId);
  if (!p) return null;
  const partes = [p.nombre];
  if (p.tipo) partes.push(p.tipo);
  if (p.notas) partes.push(`notas: ${p.notas}`);
  return 'PRODUCTO ESPECÍFICO A ENFOCAR (todas las ideas deben girar en torno a este producto puntual, no al grupo completo):\n- ' + partes.join(' · ');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Tope de uso de IA del hub (api/_lib/saldo.js): al llegar al tope los Jefes no usan la IA hasta
  // que se renueva el ciclo o se compra un paquete. La interfaz sigue funcionando.
  const bloqueoSaldo = await revisarSaldo((((req.body || {}).cliente) || DEFAULT_CLIENTE).toString(), leerJSON);
  if (bloqueoSaldo) return res.status(bloqueoSaldo.status).json(bloqueoSaldo.cuerpo);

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
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const tipo = CATEGORIAS.includes(body.tipo) ? body.tipo : 'todos';
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const categoriasPedidas = tipo === 'todos' ? CATEGORIAS : [tipo];
  // Modo guiado (llegan desde Jefe 366): pueden pedir 1 idea por categoría, bien detallada, y mandar
  // los datos del producto que se está trabajando aunque no esté en el catálogo del ADN.
  const itemsPorCategoria = Math.min(3, Math.max(1, parseInt(body.items_por_categoria, 10) || ITEMS_POR_CATEGORIA));
  const detallado = body.detallado === true;
  const productoTexto = (body.producto_texto || '').toString().trim().slice(0, 1800);

  try {
    const promptFijo = cargarPromptFijo();
    const catalogo = await leerJSON(`${clienteId}:catalogo-productos`).catch(() => null);
    const productoResuelto = await memoria366.resolverProducto(clienteId, catalogo, productoId).catch(() => null);
    const [contexto, ideasPrevias] = await Promise.all([
      construirContexto(clienteId, grupoId, productoResuelto),
      leerIdeasPrevias(clienteId).catch(() => []),
    ]);
    const bloqueProducto = formatearProducto(catalogo, productoId);
    const bloqueProductoTexto = productoTexto
      ? 'PRODUCTO QUE SE ESTÁ TRABAJANDO EN JEFE 366 (todas las ideas deben girar en torno a este producto; usa estos datos tal cual, no inventes otros):\n' + productoTexto
      : null;

    const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN:\n' +
      `Genera SOLO estas categorías, ${itemsPorCategoria} ${itemsPorCategoria === 1 ? 'idea' : 'ideas'} cada una: ` +
      categoriasPedidas.map((c) => `"${c}" (${CATEGORIAS_INFO[c]})`).join(', ') + '.' +
      (bloqueProducto ? '\n\n' + bloqueProducto : '') +
      (bloqueProductoTexto ? '\n\n' + bloqueProductoTexto : '') +
      (detallado ? '\n\nNIVEL DE DETALLE (esta instrucción reemplaza lo de "sé breve" del prompt): desarrolla cada idea completa y lista para producir. ' +
        'En "idea": el ángulo, a qué cliente le habla y por qué funciona (3-4 líneas). ' +
        'En "video": gancho de los primeros 2 segundos + escenas en orden (qué se ve y qué se dice) + cierre con llamada a la acción (5-8 líneas). ' +
        'En "stories": secuencia de 3 a 5 historias, indicando en cuál va la encuesta, pregunta o sticker y cuál es el cierre (4-6 líneas). ' +
        'Mantén la voz 1 a 1 y el tono de marca.' : '');

    // Las ideas previas cambian en cada pedido: van con la instrucción (sin caché) para no romper el caché del contexto.
    const system = systemConCache(promptFijo, contexto, formatearIdeasPrevias(ideasPrevias), instruccion);

    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: tipo === 'todos' ? (detallado ? 7000 : 8000) : 2500,
        system,
        messages: [{ role: 'user', content: detallado
          ? 'Genera las ideas de contenido 366 pedidas, en el formato JSON indicado, con el nivel de detalle de la instrucción.'
          : 'Genera las ideas de contenido 366 pedidas, en el formato JSON indicado. Sé breve por campo -- son ideas de referencia, no el guion final.' }],
      }),
    });

    const data = await anthropicRes.json();
    if (!anthropicRes.ok) {
      return res.status(anthropicRes.status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
    }

    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    const parsed = extractJson(text);
    if (!parsed) {
      return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'La respuesta quedó incompleta (muy larga). Intenta de nuevo o genera una sola categoría a la vez.' : 'No se pudo interpretar la respuesta del modelo.' });
    }

    const resultado = {};
    categoriasPedidas.forEach((cat) => {
      resultado[cat] = Array.isArray(parsed[cat]) ? parsed[cat] : [];
    });

    await guardarHistorialIdeas(clienteId, resultado);
    await registrarUsoTokens(clienteId, 'generar-ideas-366', data.usage);
    return res.status(200).json({ ideas: resultado, usage: camposUso(data.usage) });
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
};

