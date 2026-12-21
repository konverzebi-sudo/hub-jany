// Endpoint server-side para el Jefe Contenido -- Guionista Organico. Dos modos:
// 'ideas' genera un banco de ideas con sus 7 angulos estrategicos; 'contenido' toma UNA idea ya
// elegida y genera caption + guion siguiendo la estructura del objetivo. Lee en vivo el mismo
// CONTEXTO DEL NEGOCIO que usa Jefe 366 + sus Notas de Comunicacion 366 + el Radar de
// Mercado mas reciente. Multi-tenant, sin datos hardcoded de ninguna marca.

const fs = require('fs');
const path = require('path');
const { sql } = require('@vercel/postgres');
const { descripcionLetras, reglasEstilo } = require('./_lib/marca-estilo');
const { sumarAlMes } = require('./_lib/uso-mensual');
const { revisar: revisarSaldo, cobrar: cobrarSaldo } = require('./_lib/saldo');
const { formatearCampanaSeleccionada, contextoCampanaModo } = require('./_lib/campana-temporada');
const { systemConCache, historialConCache, camposUso } = require('./_lib/cache-claude');

const DEFAULT_CLIENTE = 'jefeshub';
const PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-guion-organico.md');
const PREGUNTAS_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-post-ia-preguntas.md');
const ARRANQUE_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-post-ia-arranque.md');
const MEDIOS_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-prompt-medios.md');
// Tipografías de cada combo del ADN (mismas que usa el Jefe de Diseño en imágenes): títulos y texto chico.
const ARMAR_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-post-ia-armar.md');
const METODO_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-contenido-metodo.md');
// Reglas de calidad compartidas (texto que suena a persona, carruseles virales, imágenes de nivel).
const REGLAS_CALIDAD_PATH = path.join(__dirname, '..', 'prompts', 'reglas-calidad-contenido.md');
function conReglasCalidad(texto) {
  return `${texto}\n\n${fs.readFileSync(REGLAS_CALIDAD_PATH, 'utf-8')}`;
}
const CONTEXT_CHAR_LIMIT = 24000; // tope de seguridad: cada bloque ya trae el suyo

let fixedPromptCache = null;
function cargarPromptFijo() {
  if (fixedPromptCache) return fixedPromptCache;
  fixedPromptCache = conReglasCalidad(fs.readFileSync(PROMPT_PATH, 'utf-8'));
  return fixedPromptCache;
}

let preguntasPromptCache = null;
function cargarPromptPreguntas() {
  if (preguntasPromptCache) return preguntasPromptCache;
  preguntasPromptCache = conReglasCalidad(fs.readFileSync(PREGUNTAS_PROMPT_PATH, 'utf-8'));
  return preguntasPromptCache;
}

// Guía de la primera conversación (¿ya publicas?, capturas de su estilo, 5 ideas, primer post).
// Se agrega al prompt de preguntas solo cuando el cliente manda fase 'arranque'.
// Prompt para crear el prompt de imagen o de video de un post (modo 'prompt-medio').
// Guía para armar un post con preguntas en el chat (fase 'armar'): link o idea, objetivo y algo más.
// Método de contenido (etapas del cliente, máquina de ideas, auditoría, variaciones, calendario y rutina semanal).
let metodoPromptCache = null;
function cargarPromptMetodo() {
  if (metodoPromptCache) return metodoPromptCache;
  metodoPromptCache = fs.readFileSync(METODO_PROMPT_PATH, 'utf-8');
  return metodoPromptCache;
}

let armarPromptCache = null;
function cargarPromptArmar() {
  if (armarPromptCache) return armarPromptCache;
  armarPromptCache = fs.readFileSync(ARMAR_PROMPT_PATH, 'utf-8');
  return armarPromptCache;
}

let mediosPromptCache = null;
function cargarPromptMedios() {
  if (mediosPromptCache) return mediosPromptCache;
  mediosPromptCache = conReglasCalidad(fs.readFileSync(MEDIOS_PROMPT_PATH, 'utf-8'));
  return mediosPromptCache;
}

let arranquePromptCache = null;
function cargarPromptArranque() {
  if (arranquePromptCache) return arranquePromptCache;
  arranquePromptCache = fs.readFileSync(ARRANQUE_PROMPT_PATH, 'utf-8');
  return arranquePromptCache;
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

function truncar(str, limite) {
  if (!str) return str;
  return str.length > limite ? str.slice(0, limite) + '\n[...recortado...]' : str;
}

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

// Mismos datos que guarda ADN > Redes (brand-book.redes): uno o varios mensajes de WhatsApp ya
// armados con wa.me (o su link corto si el usuario lo pegó), handles de redes sociales ya
// convertidos a link, y dirección/link de Google Maps si el negocio tiene ubicación física. Si hay
// varios mensajes de WhatsApp, cada uno trae su etiqueta (ej. "Agendar cita") -- usa el que mejor
// encaje con el tema del contenido. Se usan tal cual en los CTA -- nunca se inventa un dato si esto
// viene vacío.
function formatearRedes(redes) {
  if (!redes || typeof redes !== 'object') return null;
  const lineas = [];
  const wa = redes.whatsapp;
  if (wa && wa.numero) {
    const num = wa.numero.toString().replace(/[^\d+]/g, '');
    if (Array.isArray(wa.ctas) && wa.ctas.length) {
      wa.ctas.forEach((cta) => {
        const link = cta.shortLink || cta.link || ('https://wa.me/' + num + (cta.mensaje ? '?text=' + encodeURIComponent(cta.mensaje) : ''));
        lineas.push(`WhatsApp${cta.label ? ` (${cta.label})` : ''}: ${link}`);
      });
    } else {
      lineas.push(`WhatsApp: ${wa.link || ('https://wa.me/' + num)}`);
    }
  }
  const CANALES = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn' };
  Object.entries(CANALES).forEach(([key, label]) => {
    const canal = redes[key];
    if (canal && canal.link) lineas.push(`${label}: ${canal.link}`);
  });
  const ubi = redes.ubicacion;
  if (ubi && ubi.direccion) {
    lineas.push(`Dirección: ${ubi.direccion}`);
    if (ubi.mapsLink) lineas.push(`Google Maps: ${ubi.mapsLink}`);
  }
  if (lineas.length === 0) return null;
  return 'CONTACTO Y REDES (datos reales -- úsalos tal cual en CTAs como "mándame mensaje" o "visítanos", nunca inventes un link, número o dirección si no aparece aquí):\n' + lineas.map((l) => '  ' + l).join('\n');
}

// Mismos datos que guarda ADN > Redes > "Contenido que convierte" (brand-book.redes, campos
// _ventas_reales/_mejor_N/_peor_N). No podemos "ver" el post detrás de un link, pero sí sirve
// como referencia real de qué formato/patrón ya funcionó o no, para inspirar ideas nuevas
// (no para copiar tal cual).
function formatearHistorialContenido(redes) {
  if (!redes || typeof redes !== 'object') return null;
  const lineas = [];
  if (redes._ventas_reales) lineas.push(`Qué le ha generado ventas reales: ${redes._ventas_reales}`);
  const mejores = [redes._mejor_1, redes._mejor_2, redes._mejor_3].filter(Boolean);
  if (mejores.length) lineas.push('Links a su mejor contenido (referencia de qué SÍ funcionó):\n' + mejores.map((l) => '    - ' + l).join('\n'));
  const peores = [redes._peor_1, redes._peor_2, redes._peor_3].filter(Boolean);
  if (peores.length) lineas.push('Links a su peor contenido (referencia de qué evitar):\n' + peores.map((l) => '    - ' + l).join('\n'));
  if (lineas.length === 0) return null;
  return 'HISTORIAL DE CONTENIDO QUE CONVIERTE (no puedes abrir estos links, úsalos solo como referencia de que existen -- nunca describas o inventes qué muestran):\n' + lineas.map((l) => '  ' + l).join('\n');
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
    'ÁNGULOS 366 YA DEFINIDOS'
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

// Estilo de referentes: brief que arma el Jefe del Faro (paso 6) en <hub>:radar-estilo. "para" = lo que
// le toca a este Jefe ('contenido' | 'anuncios'). Inspiración para adaptar, nunca para copiar.
function formatearEstiloReferentes(estilos, para) {
  const lista = Array.isArray(estilos) ? estilos.filter((e) => e && e.brief) : [];
  if (lista.length === 0) return null;
  const ultimo = lista[lista.length - 1];
  const b = ultimo.brief || {};
  const puntos = (titulo, arr) => {
    const a = (Array.isArray(arr) ? arr : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 5);
    return a.length ? `${titulo}\n${a.map((x) => `- ${x}`).join('\n')}` : null;
  };
  const partes = [
    b.resumen ? `Resumen: ${b.resumen}` : null,
    puntos('Voz y tono a tomar:', b.voz_y_tono_a_tomar),
    puntos('Hooks que funcionan:', b.hooks_que_funcionan),
    puntos('Qué NO copiar:', b.que_no_copiar),
    b.como_mezclarlo_con_la_marca ? `Cómo mezclarlo con la marca: ${b.como_mezclarlo_con_la_marca}` : null,
    puntos(para === 'anuncios' ? 'Para los anuncios:' : 'Para el contenido:', para === 'anuncios' ? b.para_anuncios : b.para_contenido),
  ].filter(Boolean);
  if (partes.length === 0) return null;
  const foco = ultimo.foco && ultimo.foco.nombre ? ` · enfocado en ${ultimo.foco.nombre}` : '';
  return `ESTILO DE REFERENTES (brief del Jefe del Faro${ultimo.date ? ', ' + ultimo.date : ''}${foco}) — úsalo como inspiración para darle estilo mezclado con la voz de la marca; nunca copies frases, guiones ni identidad visual de nadie:\n` + partes.join('\n');
}

function formatearRadar(historial, estilos, para) {
  const items = Array.isArray(historial) ? historial : [];
  // Última corrida CON insights: un diagnóstico más reciente (que no trae insights) no debe esconder el radar.
  let ultimo = null;
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i] && Array.isArray(items[i].insights) && items[i].insights.length > 0) { ultimo = items[i]; break; }
  }
  const bloques = [];
  if (ultimo) {
    const lineas = ultimo.insights.slice(0, 8).map((ins) => {
      const esObjeto = ins && typeof ins === 'object';
      const texto = esObjeto ? ins.insight : ins;
      if (!texto) return null;
      const partes = [texto];
      if (esObjeto && ins.uso) partes.push(`uso: ${ins.uso}`);
      if (esObjeto && ins.prioridad) partes.push(`prioridad: ${ins.prioridad}`);
      return '- ' + partes.join(' · ');
    }).filter(Boolean);
    if (lineas.length > 0) bloques.push(`RADAR DE MERCADO (corrida más reciente${ultimo.date ? ', ' + ultimo.date : ''}):\n` + lineas.join('\n'));
  }
  const estilo = formatearEstiloReferentes(estilos, para);
  if (estilo) bloques.push(estilo);
  return bloques.length > 0 ? bloques.join('\n\n') : null;
}

function formatearProducto(items, productoId) {
  if (!productoId || !Array.isArray(items)) return null;
  const p = items.find((it) => it && it.id === productoId);
  if (!p) return null;
  const partes = [p.nombre];
  if (p.tipo) partes.push(p.tipo);
  if (p.notas) partes.push(`notas: ${p.notas}`);
  return 'PRODUCTO ESPECÍFICO A ENFOCAR (el guion debe girar en torno a este producto puntual):\n- ' + partes.join(' · ');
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

// ─── ENFOQUE POR PRODUCTO ──────────────────────────────────────────────────────────────────
// Cuando la pastilla de arriba tiene un producto o servicio, el chat responde solo sobre él: su ficha del
// catálogo del ADN, su oferta de Producto 366 (si existe) y su campaña de temporada más reciente (si existe).
// Lectura y formato de las fichas del Jefe 366: viven en api/_lib/memoria-366.js (compartido con las ideas).
const { slugOferta, resumenComunicaciones366, conLector: lectorMemoria366 } = require('./_lib/memoria-366');
const { leerOfertas366, construirDetalle366 } = lectorMemoria366(leerJSON);

// Etiquetas @ del mensaje del chat: productos o campañas que la persona señala a propósito. Para ESE mensaje mandan sobre la
// pastilla de arriba, y el chat ya no le pregunta de cuál habla.
async function construirEnfoqueMenciones(clienteId, catalogo, menciones) {
  const partes = [];
  let campanaId = '';
  for (const m of (Array.isArray(menciones) ? menciones : []).slice(0, 3)) {
    if (!m || typeof m !== 'object') continue;
    const id = String(m.id || '').slice(0, 120);
    const nombre = String(m.nombre || '').trim().slice(0, 120);
    if (!id) continue;
    if (m.tipo === 'campana') { if (!campanaId) campanaId = id; continue; }
    if (m.tipo !== 'producto') continue;
    const ficha = (await construirEnfoqueProducto(clienteId, catalogo, id).catch(() => null)) || formatearProducto(catalogo, id);
    partes.push(ficha || ('PRODUCTO O SERVICIO ETIQUETADO: «' + nombre + '» (su ficha completa viene en el contexto del negocio y del 366).'));
  }
  if (!partes.length && !campanaId) return { texto: null, campanaId: '', soloCampana: false };
  const aviso = 'ETIQUETAS @ DE ESTE MENSAJE: la persona etiquetó con @ ' + (partes.length ? 'el producto o servicio de abajo' : 'una campaña de temporada') +
    '. En este mensaje habla de ESO (manda sobre el filtro de arriba) y NO le preguntes de qué producto, servicio o campaña habla: ya lo sabes. Usa su ficha y su 366 como base de lo que armen.';
  return { texto: partes.length ? aviso + '\n\n' + partes.join('\n\n') : null, campanaId, soloCampana: !partes.length };
}

async function construirEnfoqueProducto(clienteId, catalogo, productoId) {
  if (!productoId) return null;
  const ficha = Array.isArray(catalogo) ? catalogo.find((it) => it && it.id === productoId) : null;
  const ofertas = await leerOfertas366(clienteId).catch(() => []);
  let oferta = null;
  let nombre = ficha ? ficha.nombre : '';
  if (productoId.indexOf('366-') === 0) {
    oferta = ofertas.find((o) => o && '366-' + slugOferta(o.nombre) === productoId) || null;
    if (oferta) nombre = oferta.nombre;
  } else if (nombre) {
    oferta = ofertas.find((o) => o && slugOferta(o.nombre) === slugOferta(nombre)) || null;
  }
  if (!nombre) return null;

  const lineas = [`PRODUCTO ESPECÍFICO A ENFOCAR: ${nombre}`];
  if (ficha) {
    if (ficha.tipo) lineas.push(`Tipo: ${ficha.tipo}`);
    if (ficha.precio) lineas.push(`Precio: ${ficha.precio}`);
    if (ficha.notas) lineas.push(`Notas: ${truncar(ficha.notas, 700)}`);
  }
  if (oferta) {
    if (oferta.que_vendemos) lineas.push(`Qué vendemos: ${truncar(oferta.que_vendemos, 500)}`);
    if (oferta.por_que_potencial) lineas.push(`Por qué tiene potencial 366: ${truncar(oferta.por_que_potencial, 500)}`);
    if (oferta.oferta_irresistible) lineas.push(`Oferta irresistible 366: ${truncar(oferta.oferta_irresistible, 500)}`);
    if (oferta.insight_estrategico) lineas.push(`Insight estratégico: ${truncar(oferta.insight_estrategico, 500)}`);
  }
  lineas.push('Todo lo que respondas debe servir para este producto o servicio; no mezcles otros del catálogo ni inventes precios o promociones que no estén aquí o en el ADN.');
  const detalle366 = await construirDetalle366(clienteId, nombre, (ficha && ficha.uid) || (oferta && oferta.uid) || '').catch(() => null);
  if (detalle366) lineas.push('', detalle366);

  const campanas = await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null);
  const delProducto = (Array.isArray(campanas) ? campanas : []).filter((c) => c && c.producto_id === productoId);
  if (delProducto.length) {
    const clave = (c) => String(c.fecha_fin_activa || c.fecha_inicio_activa || '');
    const camp = delProducto.slice().sort((a, b) => clave(b).localeCompare(clave(a)))[0];
    const texto = formatearCampanaSeleccionada(camp);
    if (texto) lineas.push('', 'CAMPAÑA DE TEMPORADA DE ESTE PRODUCTO (úsala si la conversación es de esa temporada):', truncar(texto, 3500));
  }
  return lineas.join('\n');
}

// Ecosistema completo (o un grupo): la lista de productos y servicios 366 y la de productos y servicios de temporada.
// Sirve para que las ideas se repartan entre todo lo que se vende, sin quedarse en un solo producto.
async function construirEcosistema(clienteId, catalogo, grupoId, paraIdeas) {
  const prods = (Array.isArray(catalogo) ? catalogo : []).filter((p) => p && p.nombre && (!grupoId || p.grupo_id === grupoId));
  const ofertas = await leerOfertas366(clienteId).catch(() => []);
  const nombres366 = [];
  prods.forEach((p) => { if (!nombres366.includes(p.nombre)) nombres366.push(p.nombre); });
  ofertas.forEach((o) => { if (o && o.nombre && !grupoId && !nombres366.some((n) => slugOferta(n) === slugOferta(o.nombre))) nombres366.push(o.nombre); });

  const campanas = await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null);
  const hoy = new Date().toISOString().slice(0, 10);
  const vigentes = (Array.isArray(campanas) ? campanas : []).filter((c) => c && (!c.fecha_fin_activa || c.fecha_fin_activa >= hoy) && (!grupoId || !c.grupo_id || c.grupo_id === grupoId));
  const deTemporada = vigentes.map((c) => {
    const prod = c.producto_origen === 'nuevo' ? c.producto_nuevo : c.producto_nombre;
    const extra = [c.objetivo_principal ? 'objetivo: ' + truncar(String(c.objetivo_principal), 140) : '', c.incentivo ? 'incentivo: ' + truncar(String(c.incentivo), 140) : '', c.fecha_inicio_activa || c.fecha_fin_activa ? `vigencia: ${c.fecha_inicio_activa || '?'} a ${c.fecha_fin_activa || '?'}` : ''].filter(Boolean).join(' · ');
    return `- ${String(prod || '').split('\n')[0].trim() || '(producto de la campaña)'} — campaña "${c.nombre || 'sin nombre'}"${c.temporada ? ' (' + c.temporada + ')' : ''}${extra ? ': ' + extra : ''}`;
  });

  const partes = [paraIdeas === false ? 'ENFOQUE: ' + (grupoId ? 'GRUPO DE NEGOCIO COMPLETO' : 'ECOSISTEMA COMPLETO') + ' (no hay un producto elegido). Tienes la lista de todos los productos y servicios 366 y de temporada: si la persona nombra uno, responde sobre ese; si no, escoge el que mejor encaje y dilo.' : 'ENFOQUE: ' + (grupoId ? 'GRUPO DE NEGOCIO COMPLETO' : 'ECOSISTEMA COMPLETO') + ' (no hay un producto en particular). Reparte las ideas entre los productos y servicios de abajo, sin quedarte en uno solo, y en cada idea agrega el campo "producto" con el nombre EXACTO del producto o servicio de la lista al que pertenece (déjalo vacío si es de la marca en general).'];
  partes.push('Productos y servicios 366:\n' + (nombres366.length ? nombres366.map((n) => '- ' + n).join('\n') : '(todavía no hay en el ADN)'));
  partes.push('Productos y servicios de temporada:\n' + (deTemporada.length ? deTemporada.join('\n') : '(no hay campañas de temporada vigentes)'));
  return partes.join('\n\n');
}

// Sin la fecha de hoy el Jefe hablaba de campañas ya terminadas como si fueran futuras.
function textoFechaHoy() {
  const hoy = new Date().toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return 'FECHA DE HOY: ' + hoy + '. Úsala para saber si una campaña o fecha ya pasó, está vigente o viene: nunca presentes como futuro algo que ya pasó, ni hables de una temporada o promoción cuyas fechas ya terminaron.';
}

async function construirContexto(clienteId, grupoId) {
  const [identidad, tono, audiencia, catalogo, grupos, comunicacion, radarHistorial, radarEstilo, conversacionReciente, bancoConversaciones, redes] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    leerAudiencias(clienteId).catch(() => []),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
    leerComunicacion366(clienteId),
    leerJSON(`${clienteId}:radar-historial`).catch(() => null),
    leerJSON(`${clienteId}:radar-estilo`).catch(() => null),
    formatearConversacion366NoGuardada(clienteId).catch(() => null),
    formatearBancoConversacionesWhatsApp(clienteId).catch(() => null),
    leerJSON(`${clienteId}:brand-book.redes`).catch(() => null),
  ]);

  const tope = (txt, n) => (txt ? truncar(txt, n) : null);
  const bloquesNegocio = [
    tope(formatearIdentidad(identidad), 1500),
    tope(formatearTono(tono), 1500),
    tope(formatearAudiencias(audiencia), 3500),
    tope(formatearCatalogo(catalogo, grupos, grupoId), 3000),
    tope(formatearRedes(redes), 1500),
    tope(formatearHistorialContenido(redes), 800),
  ].filter(Boolean);

  // Formato nuevo: una comunicación 366 por producto ({lista}); formato viejo: una sola ficha.
  const bloque366 = tope((comunicacion && Array.isArray(comunicacion.lista))
    ? resumenComunicaciones366(comunicacion.lista, grupoId)
    : formatearComunicacion366(comunicacion), 3500);
  const bloqueRadar = tope(formatearRadar(radarHistorial, radarEstilo, 'contenido'), 2000);

  const partes = [];
  partes.push(bloquesNegocio.length
    ? 'CONTEXTO DEL NEGOCIO:\n\n' + bloquesNegocio.join('\n\n')
    : 'CONTEXTO DEL NEGOCIO: todavía no hay datos guardados en el ADN de esta marca.');
  partes.push(bloque366
    ? 'CONTEXTO 366 (Notas de Comunicación 366 ya guardadas):\n\n' + bloque366
    : 'CONTEXTO 366: todavía no hay ángulos ni frases maestras guardadas en el Jefe 366 -- usa lo que sí haya del ADN.');
  partes.push(bloqueRadar
    ? bloqueRadar
    : 'RADAR DE MERCADO: todavía no hay corridas guardadas -- ignora esta sección.');
  if (conversacionReciente) partes.push(truncar(conversacionReciente, 2500));
  if (bancoConversaciones) partes.push(truncar(bancoConversaciones, 1500));

  return { contexto: truncar(partes.join('\n\n---\n\n'), CONTEXT_CHAR_LIMIT), catalogo };
}

function extractJson(text) {
  if (!text) return null;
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

const OBJETIVOS_VALIDOS = ['alcance', 'educativo', 'confianza', 'historia', 'opinion', 'venta_sutil', 'venta_directa', 'tendencia'];

function formatearIdeaSeleccionada(idea) {
  if (!idea || typeof idea !== 'object') return '';
  const lineas = [`Idea: ${idea.idea || ''}`];
  ['problema', 'error', 'deseo', 'historia', 'descubrimiento', 'objecion', 'comparacion'].forEach((k) => {
    if (idea[k]) lineas.push(`${k.charAt(0).toUpperCase() + k.slice(1)}: ${idea[k]}`);
  });
  if (idea.uso_sugerido) lineas.push(`Uso sugerido: ${idea.uso_sugerido}`);
  return lineas.join('\n');
}

async function llamarClaude({ system, mensaje, maxTokens, conBusqueda }) {
  const requestBody = {
    model: 'claude-sonnet-4-6',
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: mensaje }],
  };
  if (conBusqueda) {
    requestBody.tools = [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }];
  }
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(requestBody),
  });
  const data = await anthropicRes.json();
  if (!anthropicRes.ok) {
    const err = new Error(data?.error?.message || 'Error al llamar a la API.');
    err.status = anthropicRes.status;
    throw err;
  }
  const texto = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJson(texto);
  if (!parsed) {
    const err = new Error(data.stop_reason === 'max_tokens' ? 'La respuesta quedó incompleta (muy larga). Intenta de nuevo.' : 'No se pudo interpretar la respuesta del modelo.');
    err.status = 502;
    throw err;
  }
  return { parsed, usage: data.usage };
}

const PREGUNTA_MAX_MESSAGES = 16;

async function llamarClaudeTexto({ system, mensaje, messages, maxTokens, conBusqueda }) {
  const msgs = Array.isArray(messages) && messages.length ? messages : [{ role: 'user', content: mensaje }];
  const requestBody = {
    model: 'claude-sonnet-4-6',
    max_tokens: maxTokens,
    system,
    messages: msgs,
  };
  if (conBusqueda) {
    requestBody.tools = [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }];
  }
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(requestBody),
  });
  const data = await anthropicRes.json();
  if (!anthropicRes.ok) {
    const err = new Error(data?.error?.message || 'Error al llamar a la API.');
    err.status = anthropicRes.status;
    throw err;
  }
  const texto = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  return { texto, usage: data.usage };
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
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const modo = body.modo === 'contenido' ? 'contenido' : body.modo === 'pregunta' ? 'pregunta' : body.modo === 'prompt-medio' ? 'prompt-medio' : body.modo === 'copy-laminas' ? 'copy-laminas' : 'ideas';
  const objetivo = OBJETIVOS_VALIDOS.includes(body.objetivo) ? body.objetivo : 'alcance';
  const esTendencia = objetivo === 'tendencia';

  try {
    if (modo === 'copy-laminas') {
      // Copy que acompaña a cada lámina de un carrusel (texto editable): todas se piensan juntas para que hilen entre sí.
      const post = body.post && typeof body.post === 'object' ? body.post : {};
      const campo = (v, n) => (v == null ? '' : String(v)).trim().slice(0, n);
      const lams = (Array.isArray(body.laminas) ? body.laminas : []).slice(0, 20).map((l, i) => ({
        n: parseInt(l && l.n, 10) || i + 1,
        titular: campo(l && l.titular, 200), apoyo: campo(l && l.apoyo, 300), mejora: campo(l && l.mejora, 400), chat: campo(l && l.chat, 700),
      }));
      if (!lams.length) return res.status(400).json({ error: 'Faltan las láminas.' });
      const solo = (Array.isArray(body.solo) ? body.solo : []).map((n) => parseInt(n, 10)).filter(Boolean);
      const escribir = solo.length ? lams.filter((l) => solo.includes(l.n)) : lams;
      const lineas = ['POST:'];
      if (campo(post.gancho, 300)) lineas.push('Título: ' + campo(post.gancho, 300));
      if (campo(post.caption, 2500)) lineas.push('Caption del post: ' + campo(post.caption, 2500));
      if (campo(post.notas, 1200)) lineas.push('Notas: ' + campo(post.notas, 1200));
      lineas.push('', 'CARRUSEL DE ' + lams.length + ' LÁMINAS (lo que dice cada una):');
      lams.forEach((l) => lineas.push('Lámina ' + l.n + ': ' + [l.titular && 'titular «' + l.titular + '»', l.apoyo && 'apoyo «' + l.apoyo + '»'].filter(Boolean).join(', ')));
      const ajuste = campo(body.texto, 800);
      if (ajuste) lineas.push('', 'LO QUE PIDE LA PERSONA: ' + ajuste);
      escribir.forEach((l) => { if (l.chat) lineas.push('Texto que ya se acordó en el chat para la lámina ' + l.n + ' (PARTE DE ÉL: conserva sus ideas y datos, solo púlelo): ' + l.chat); });
      escribir.forEach((l) => { if (l.mejora) lineas.push('Cambio pedido para la lámina ' + l.n + ': ' + l.mejora); });
      lineas.push('', 'Escribe el copy SOLO de las láminas: ' + escribir.map((l) => l.n).join(', ') + '. Un bloque por lámina que empiece EXACTAMENTE con «LÁMINA N:» (N = su número), sin nada antes ni después.');
      const sistema = [
        'Eres el Jefe de Contenido. Escribes el COPY (texto) que acompaña a cada lámina de un carrusel de redes sociales, no el prompt de la imagen.',
        'Reglas: español natural, en el tono de la marca (CONTEXTO DEL NEGOCIO). Cada copy: 1 a 3 líneas cortas que complementen lo que dice la lámina sin repetirla palabra por palabra; el carrusel debe leerse como una historia que va de una lámina a la siguiente (gancho → desarrollo → cierre).',
        'Emojis estratégicos y justos (1 a 2 por lámina, solo para dar pausa visual, nunca uno por línea). La última lámina cierra con un CTA claro y directo y termina con 3 a 5 hashtags relevantes; las demás no llevan hashtags.',
        'Nunca inventes datos, precios ni promesas que el contexto no traiga. No menciones Jefes ni plataformas internas.',
      ].join('\n');
      const { contexto } = await construirContexto(clienteId, grupoId);
      const system = systemConCache(sistema, contexto);
      const { texto, usage } = await llamarClaudeTexto({ system, messages: [{ role: 'user', content: [{ type: 'text', text: lineas.join('\n') }] }], maxTokens: Math.min(4000, 400 + escribir.length * 260), conBusqueda: false });
      if (!texto) return res.status(502).json({ error: 'No se pudo escribir el copy. Intenta de nuevo.' });
      await registrarUsoTokens(clienteId, 'generar-guion-organico-copy-laminas', usage);
      return res.status(200).json({ text: texto });
    }

    if (modo === 'prompt-medio') {
      const tipo = body.tipo === 'video' ? 'video' : 'imagen';
      const post = body.post && typeof body.post === 'object' ? body.post : {};
      const campo = (v, n) => (v == null ? '' : String(v)).trim().slice(0, n);
      const lineas = ['TIPO DE PROMPT: ' + tipo, '', 'POST:'];
      if (campo(post.gancho, 300)) lineas.push('Título: ' + campo(post.gancho, 300));
      if (campo(post.formato, 40)) lineas.push('Formato: ' + campo(post.formato, 40));
      if (campo(post.caption, 2500)) lineas.push('Caption: ' + campo(post.caption, 2500));
      if (campo(post.guion, 2500)) lineas.push('Guion: ' + campo(post.guion, 2500));
      if (campo(post.notas, 1200)) lineas.push('Notas: ' + campo(post.notas, 1200));
      const material = campo(body.texto, 1500);
      const promptActual = campo(body.prompt_actual, 3000);
      if (promptActual) {
        // Actualizar: partir del prompt que ya existe y aplicar solo los cambios pedidos.
        lineas.push('', 'PROMPT ACTUAL (la persona ya lo tiene; ACTUALÍZALO y devuélvelo completo, conservando todo lo que no pidió cambiar):', promptActual);
        lineas.push('', material ? 'CAMBIOS QUE PIDE LA PERSONA: ' + material : 'La persona no escribió cambios: mejora el prompt manteniendo su idea.');
      } else if (material) lineas.push('', 'MATERIAL REAL (lo que la persona cuenta que tiene o cómo lo imagina):', material);
      const imagenes = Array.isArray(body.imagenes)
        ? body.imagenes.filter((img) => img && img.mediaType && img.data).slice(0, 4)
        : [];
      if (imagenes.length && body.refGuardado) lineas.push('', 'Las imágenes adjuntas son el MATERIAL DE REFERENCIA guardado del post (si vienen de un video, son cuadros de ese video). Intégralo en el prompt donde mejor convenga.');
      else if (imagenes.length) lineas.push('', 'Las imágenes adjuntas son el MATERIAL REAL (si vienen de un video, son cuadros de ese video).');
      if (body.mejorar === true && tipo === 'video') {
        lineas.push('', 'DURACIÓN OBLIGATORIA: ' + (parseInt(body.segundos, 10) || 5) + ' segundos. Ignora cualquier límite de duración de tu guía (la guía habla de 10 s; aquí el video dura lo que se indica): las escenas suman exactamente esos segundos y el video cierra dentro de ese tiempo. En la lista de Evita no pongas límites de duración distintos.');
        lineas.push('', 'REGLAS DEL VIDEO (obligatorias):',
          '0) CONCEPTO CREATIVO (lo más importante): antes de escribir, define una idea que sorprenda. Un gancho visual en el primer segundo que detenga el scroll, un giro o sorpresa, un momento de humor con la situación real del negocio y de la persona. Usa la identidad, el tono, la audiencia y el producto de la marca para que el video sea de ESTA marca y no genérico. Prohibido: fondos de oficina genéricos, persona sonriendo a la cámara sin acción, escenas de stock. Si hay imágenes de referencia, úsalas como personajes, lugar o producto reales de la escena.',
          '1) VOZ EN OFF EN ESPAÑOL: el video tiene voz en off que habla todo el tiempo. Escribe el guion hablado exacto entre comillas, con quién habla (persona en cámara o voz de narrador) y el tono. Las frases deben ser de la idea que pidió la persona.',
          '2) GUION POR TOMAS CON TIEMPO: divide el video en tomas de 2 a 3 segundos, cada una con su marca de tiempo (ej. [0–2 s], [2–5 s]). Máximo 6 tomas en 15 segundos: más cortes salen borrosos. Cada toma dice el plano, un solo movimiento de cámara (dolly in, push in rápido, handheld follow, arc shot, crane up, whip pan, toma cenital) y qué pasa. El primer segundo es un gancho visual fuerte.',
          '3) NADA ESTÁTICO: dentro de cada toma la cámara o la persona se mueve desde el primer segundo (paneo, zoom, dolly, cámara en mano, persona que gesticula). Prohibido cualquier plano quieto o fijo.',
          '4) DINÁMICA Y HUMOR: al menos un gesto divertido o reacción de personaje, un cambio de ritmo y una transición con energía (corte rápido, match cut, zoom de impacto).',
          '5) TEXTO INTEGRADO (solo un titular corto): como máximo 2 frases de 2 a 5 palabras, en español, tomadas del gancho del post. Escribe cada frase entre comillas y di en qué toma aparece. El texto va integrado a la escena y no pegado encima: tipografía de la marca (ver LETRAS DE LA MARCA), tamaño grande, con sombra suave o contorno para que se lea sobre cualquier fondo. Anímalo con movimiento profesional (entra con un corte limpio, se revela palabra por palabra, o rebota y desliza con el ritmo de la voz o la música). Puede ir sobre un bloque o franja con el color de acento de la marca, siempre en movimiento. Prohibido el texto estático, centrado y fijo todo el video, y los globos o cuadros tipo chat de WhatsApp. Sin logotipo ni números.',
          '6) Conserva la composición que pidió la persona y cierra dentro de la duración indicada.',
          '7) NARRATIVA CON ARCO: gancho que sorprende (0 a 2 s) → problema o contraste → giro → resolución con el producto o servicio → cierre con la idea de la marca y el llamado a la acción. Cada toma empuja a la siguiente; nada de una lista de planos sueltos. Debe haber personajes con acción (por ejemplo, una persona caminando, entrando, usando el producto, reaccionando), no solo objetos moviéndose.',
          '8) MÚSICA Y SONIDO (manda sobre cualquier otra guía de música): música dinámica y moderna con género, tempo (110 a 128 BPM) y energía concretos; arranca con impacto en el primer segundo, con los cortes en el beat, un crescendo hacia el giro y un cierre limpio. Efectos de sonido en las transiciones (whoosh, pop, golpe seco). La voz en off va por encima y la música baja un poco cuando habla.',
          '9) PROMPT COMPLETO: entrégalo completo hasta la línea final de «Evita:». Nunca lo cortes a la mitad. Si necesitas ahorrar espacio, usa frases más cortas, pero conserva todas las tomas, la voz en off, el texto, la música y el cierre.',
          'ORDEN DEL PROMPT: las primeras 30 palabras son lo más importante: sujeto + acción + cámara. Después: entorno, estilo y restricciones.',
          'VOCABULARIO DE CÁMARA (Seedance lo lee directo): usa términos concretos con velocidad, trayectoria y punto final. Ejemplos: "dolly in lento hasta el primer plano del celular", "push in rápido", "handheld follow" (cámara en mano siguiendo a la persona), "crane up" (grúa hacia arriba), "arc shot" (la cámara gira alrededor del sujeto), "pull back wide" (se abre al plano general), "whip pan" (paneo rápido entre dos personajes). Prohibido usar solo palabras de ánimo como "dinámico" o "épico": la cámara necesita un movimiento concreto.',
          'UNA IDEA POR TOMA: cada toma tiene un solo sujeto, una acción y un movimiento de cámara. No metas dos movimientos a la vez.',
          'CON IMÁGENES DE REFERENCIA (aunque sean recortes sin fondo): las imágenes dicen CÓMO SE VEN la persona, el producto o el lugar; no son el video. Prohibido limitarte a mover la cámara sobre la foto o a animarla tal cual. Construye una escena completa alrededor: un lugar con fondo y profundidad (calle, tienda, oficina o estudio con los colores de la marca), acción real, personajes secundarios, objetos que se mueven y capas de primer plano y fondo. Los sujetos de la foto conservan su cara, ropa y forma exactas; todo lo demás lo creas tú. Si la foto es un recorte sin fondo, inventa su fondo y su entorno.',
          'Si el modelo tiene varias tomas en una sola escena, define el ángulo, el movimiento y el tiempo de cada una.');
      {
        const visual = await leerJSON(`${clienteId}:brand-book.visual`).catch(() => null);
        if (visual && Array.isArray(visual.paleta) && visual.paleta.length) lineas.push('', 'COLORES DE LA MARCA (usa EXACTAMENTE estos colores en la escena, no inventes otros): ' + visual.paleta.slice(0, 8).join(', ') + '.');
        const letras = descripcionLetras(visual), reglas = reglasEstilo(visual);
        if (letras) lineas.push('', letras);
        if (reglas) lineas.push('', reglas);
      }
      }
      lineas.push('', 'DISPOSITIVOS REALES (obligatorio): si salen celulares, computadoras, tabletas u otros aparatos, que sean reales y con su tamaño y forma correctos; las manos los agarran de forma natural, con los dedos bien puestos (cinco por mano, sin dedos de más ni fundidos con el aparato); la pantalla se mantiene firme y plana, sin deformarse al moverse; no inventes aparatos ni botones raros.');
      lineas.push('', 'Escribe ahora el prompt de ' + tipo + '.');
      const partes = imagenes.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } }));
      partes.push({ type: 'text', text: lineas.join('\n') });
      const { contexto } = await construirContexto(clienteId, grupoId);
      // Estilo de referencia del usuario (lo crea el Jefe de Anuncios con sus imágenes): base de la dirección de arte.
      const estilo = body.usar_estilo !== false ? await leerJSON(`${clienteId}:anuncios-estilo`).catch(() => null) : null;
      const guiaEstilo = estilo && typeof estilo.guia === 'string' ? estilo.guia.trim() : '';
      const system = systemConCache(cargarPromptMedios(), contexto, guiaEstilo ? 'ESTILO DE REFERENCIA DEL USUARIO (destilado de sus propios diseños favoritos; es la base de la dirección de arte, con un concepto NUEVO para esta pieza, sin copiar una imagen concreta):\n' + guiaEstilo.slice(0, 2500) : '');
      const { texto, usage } = await llamarClaudeTexto({ system, messages: [{ role: 'user', content: partes }], maxTokens: (tipo === 'video' && body.mejorar === true) ? 3200 : 1400, conBusqueda: false });
      if (!texto) {
        return res.status(502).json({ error: 'No se pudo crear el prompt. Intenta de nuevo.' });
      }
      await registrarUsoTokens(clienteId, 'generar-guion-organico-prompt-medio', usage);
      return res.status(200).json({ text: texto });
    }

    if (modo === 'pregunta') {
      const mensajeSuelto = (body.mensaje || '').toString().trim();
      const messagesRaw = Array.isArray(body.messages) ? body.messages : null;
      const validos = messagesRaw ? messagesRaw.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim()) : [];
      const historial = messagesRaw
        ? validos
            .slice(-PREGUNTA_MAX_MESSAGES)
            .map((m) => ({ role: m.role, content: m.content }))
        : mensajeSuelto
        ? [{ role: 'user', content: mensajeSuelto }]
        : [];
      if (!historial.length || historial[historial.length - 1].role !== 'user') {
        return res.status(400).json({ error: 'Falta la pregunta.' });
      }

      // Hasta 12: un video del chat llega como 4 fotos, así caben varias imágenes o videos en un mensaje.
      const imagenes = Array.isArray(body.imagenes)
        ? body.imagenes.filter((img) => img && img.mediaType && img.data).slice(0, 12)
        : [];
      if (imagenes.length) {
        const ultimo = historial[historial.length - 1];
        const partes = imagenes.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } }));
        partes.push({ type: 'text', text: ultimo.content || 'Revisa esta imagen de referencia y ayúdame con ideas de post.' });
        ultimo.content = partes;
      }

      const promptPreguntas = cargarPromptPreguntas();
      const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
      const arranque = body.fase === 'arranque' ? '\n\n' + cargarPromptArranque() : '';
      const armar = body.fase === 'armar' ? '\n\n' + cargarPromptArmar() : '';
      const etiquetas = await construirEnfoqueMenciones(clienteId, catalogo, body.menciones);
      const enfoqueBase = etiquetas.texto
        ? etiquetas.texto
        : productoId
        ? await construirEnfoqueProducto(clienteId, catalogo, productoId).catch(() => null)
        : await construirEcosistema(clienteId, catalogo, grupoId, false).catch(() => null);
      // Con una campaña de temporada elegida: estrategia completa + guía paso a paso (modo campaña)
      const modoCampana = await contextoCampanaModo(leerJSON, clienteId, etiquetas.campanaId || body.campanaId, 'contenido').catch(() => null);
      const enfoque = [textoFechaHoy(), enfoqueBase, modoCampana].filter(Boolean).join('\n\n') || null;
      const system = systemConCache(promptPreguntas + '\n\n' + cargarPromptMetodo() + arranque + armar, contexto, enfoque);

      const { texto, usage } = await llamarClaudeTexto({ system, messages: historialConCache(historial, { noReutilizable: imagenes.length > 0, total: validos.length, max: PREGUNTA_MAX_MESSAGES }), maxTokens: 2200, conBusqueda: true });
      if (!texto) {
        return res.status(502).json({ error: 'El Agente no devolvió respuesta. Intenta de nuevo.' });
      }
      await registrarUsoTokens(clienteId, 'generar-guion-organico-pregunta', usage);
      return res.status(200).json({ text: texto });
    }

    const promptFijo = cargarPromptFijo();
    const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
    const modoCampanaIdeas = await contextoCampanaModo(leerJSON, clienteId, body.campanaId, 'contenido').catch(() => null);
    const bloqueProducto = [formatearProducto(catalogo, productoId), modoCampanaIdeas].filter(Boolean).join('\n\n') || null;

    if (modo === 'ideas') {
      const tema = (body.tema || '').toString().trim();
      const cantidad = Math.min(Math.max(parseInt(body.cantidad, 10) || 6, 1), 10);

      // Con un producto elegido arriba, las ideas son solo de él; sin producto, de todo el ecosistema (o del grupo).
      const enfoqueIdeas = productoId
        ? (await construirEnfoqueProducto(clienteId, catalogo, productoId).catch(() => null)) || formatearProducto(catalogo, productoId)
        : await construirEcosistema(clienteId, catalogo, grupoId, true).catch(() => null);
      const bloqueEnfoqueIdeas = [enfoqueIdeas, modoCampanaIdeas].filter(Boolean).join('\n\n') || null;
      const anguloTexto = (body.angulo_texto || '').toString().replace(/\s+/g, ' ').trim().slice(0, 700);
      const existentes = (Array.isArray(body.existentes) ? body.existentes : []).map((x) => String(x || '').trim().slice(0, 160)).filter(Boolean).slice(0, 25);
      const ideaExacta = body.ideaExacta === true && !!tema;
      const paraHoy = body.paraHoy === true;
      // Estructuras del banco de ganchos (las elige la pantalla al azar en cada juego) para que las ideas de hoy no suenen a IA.
      const ganchosBase = paraHoy && Array.isArray(body.ganchosBase)
        ? body.ganchosBase.map((g) => String(g || '').replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean).slice(0, 8)
        : [];

      const instruccion = textoFechaHoy() + '\n\n' + 'INSTRUCCIÓN DE ESTA GENERACIÓN — MODO "ideas":\n' +
        `OBJETIVO: ${objetivo}\n` +
        `CANTIDAD DE IDEAS: ${ideaExacta ? 1 : cantidad}` +
        (ideaExacta
          ? `\nIDEA DE LA PERSONA (úsala tal cual en el campo "idea", sin cambiarla, y construye sus 7 ángulos): ${tema}`
          : (tema ? `\nTEMA / CONTEXTO SEMILLA (opcional, úsalo como punto de partida): ${tema}` : '')) +
        (anguloTexto ? `\n\nÁNGULO 366 ELEGIDO (enfoca las ideas SOLO en este ángulo, no lo mezcles con otros): ${anguloTexto}` : '') +
        (existentes.length ? '\n\nIDEAS YA REGISTRADAS (no las repitas ni las parafrasees):\n' + existentes.map((x) => '- ' + x).join('\n') : '') +
        (bloqueEnfoqueIdeas ? '\n\n' + bloqueEnfoqueIdeas : '') +
        (ganchosBase.length ? '\n\nGANCHOS DE PARTIDA (del banco de ganchos del Jefe: estructuras que ya funcionan en video corto):\n' + ganchosBase.map((g) => '- ' + g).join('\n') +
          '\nCada una de las 3 ideas abre con un gancho que parte de UNO distinto de esta lista: conserva su estructura y su tensión, pero escríbelo como lo diría una persona en voz alta, con una situación concreta del negocio o del cliente (nunca dejes corchetes ni copies el ejemplo tal cual). Si ninguno encaja con una idea, inventa uno igual de directo. Prohibido sonar a publicidad o a IA: nada de «descubre cómo», «transforma tu», «el secreto de», «potencia tu» ni signos de exclamación de más. La "idea" es una escena corta (qué grabas, dónde y qué dices en la primera frase), no la explicación del tema ni frases de manual como «explica los 3 errores». En cada idea agrega el campo "gancho_base" con la estructura del banco que usaste.' : '') +
        (paraHoy ? '\n\nSON LAS IDEAS PARA HOY: pocas, frescas y listas para grabar hoy con un celular y lo que el negocio ya tiene a la mano. Una debe ser viral o de entretenimiento (alcance), otra educativa o de consideración y otra de venta o prueba, cada una con su gancho creativo y una escena concreta. Piensa en la fecha de hoy: si hay una campaña vigente o una fecha cercana, aprovéchala; si no, no la inventes.' : '') +
        (productoId ? '\n\nEn cada idea agrega el campo "producto" con el nombre del producto enfocado.' : '') +
        (esTendencia ? '\n\nEl objetivo es "tendencia": usa la herramienta de búsqueda web para encontrar qué está pasando AHORA antes de responder. Basa las ideas en hallazgos reales, no en suposiciones.' : '');

      const system = systemConCache(promptFijo + '\n\n' + cargarPromptMetodo(), contexto, instruccion);
      const { parsed, usage } = await llamarClaude({
        system,
        mensaje: 'Genera las ideas de contenido orgánico pedidas, siguiendo el formato JSON obligatorio del MODO "ideas" al pie de la letra.',
        maxTokens: esTendencia ? 5000 : 4200,
        conBusqueda: esTendencia,
      });

      const ideas = Array.isArray(parsed.ideas) ? parsed.ideas : [];
      if (!ideas.length) {
        return res.status(502).json({ error: 'El modelo no devolvió ideas. Intenta de nuevo.' });
      }
      await registrarUsoTokens(clienteId, 'generar-guion-organico-ideas', usage);
      return res.status(200).json({ ideas, usage: camposUso(usage) });
    }

    // modo === 'contenido'
    const formato = (body.formato || 'reel').toString();
    const idea = body.idea;
    if (!idea || !idea.idea) {
      return res.status(400).json({ error: 'Falta la idea seleccionada.' });
    }

    const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN — MODO "contenido":\n' +
      `OBJETIVO: ${objetivo}\n` +
      `FORMATO: ${formato}\n` +
      'IDEA ELEGIDA (con sus ángulos):\n' + formatearIdeaSeleccionada(idea) +
      (bloqueProducto ? '\n\n' + bloqueProducto : '') +
      (esTendencia ? '\n\nEl objetivo es "tendencia": si es útil, usa la herramienta de búsqueda web para confirmar el hallazgo antes de escribir el contenido.' : '');

    const system = systemConCache(promptFijo + '\n\n' + cargarPromptMetodo(), contexto, instruccion);
    const { parsed, usage } = await llamarClaude({
      system,
      mensaje: 'Genera el caption y el guion pedidos para la idea elegida, siguiendo el formato JSON obligatorio del MODO "contenido" al pie de la letra.',
      maxTokens: esTendencia ? 2500 : 2000,
      conBusqueda: esTendencia,
    });

    if (!parsed.guion) {
      return res.status(502).json({ error: 'El modelo no devolvió el contenido esperado. Intenta de nuevo.' });
    }
    await registrarUsoTokens(clienteId, 'generar-guion-organico-contenido', usage);
    return res.status(200).json({
      caption: parsed.caption || '',
      guion: parsed.guion || '',
      notas_grabacion: parsed.notas_grabacion || '',
      duracion_aproximada: parsed.duracion_aproximada || '',
      usage: camposUso(usage),
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.status ? err.message : 'Error de conexión con el Agente.' });
  }
};

