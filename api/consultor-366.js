// Endpoint server-side del Jefe 366: el chat guiado multi-turno (Módulos 1-6, Documento Maestro)
// y el chat de Jefe de Temporada, que se fusionó aquí mismo por el límite de 12 Serverless
// Functions del plan Hobby de Vercel -- se distinguen por body.agente === 'temporada'.
// La rama de "pregunta suelta sin memoria" (Consulta en vivo con el Agente) que vivía aquí se
// retiró -- esa caja nunca guardaba nada en Notas y se quitó de la interfaz por ser redundante
// con el chat guiado.

const fs = require('fs');
const path = require('path');
const { sql } = require('@vercel/postgres');
const { sumarAlMes } = require('./_lib/uso-mensual');
const { revisar: revisarSaldo, cobrar: cobrarSaldo } = require('./_lib/saldo');
const { systemConCache, historialConCache, camposUso } = require('./_lib/cache-claude');

const DEFAULT_CLIENTE = 'rancho-seco'; // no rompe la ruta actual, que todavia no manda `cliente`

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

function truncar(str, limite) {
  if (!str) return str;
  return str.length > limite ? str.slice(0, limite) + '\n[...recortado...]' : str;
}

// Banco de Conversaciones reales de WhatsApp -- se guarda desde Jefe WhatsApp y Ventas
// ({cliente}:whatsapp-convos) y se lee aquí como contexto extra, misma memoria compartida, sin
// duplicarla.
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
  return 'BANCO DE CONVERSACIONES REALES DE WHATSAPP (guardadas por el usuario en Jefe WhatsApp y Ventas -- son transcripciones reales de clientes, úsalas para frases reales, objeciones y tono; no las inventes ni las repitas tal cual, tradúcelas a lo que estés construyendo):\n\n' + recortado;
}

async function llamarClaude(system, body) {
  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
  const data = await anthropicRes.json();
  return { ok: anthropicRes.ok, status: anthropicRes.status, data };
}

// =============================================================================================
// RAMA "builder" (original api/consultor-366.js) -- chat guiado multi-turno.
// =============================================================================================

const BUILDER_PROMPTS_POR_MODO = {
  normal: path.join(__dirname, '..', 'prompts', 'system-prompt-constructor-oferta-366.md'),
  'documento-maestro': path.join(__dirname, '..', 'prompts', 'system-prompt-documento-maestro.md'),
};

// RAMA "temporada" (nuevo -- Jefe de Temporada) se agrega más abajo, reempacada en este mismo
// archivo por el mismo límite de 12 Serverless Functions: reutiliza el contexto de negocio y
// las Notas Evergreen ya construidas aquí (builderConstruirContextoNegocio /
// builderFormatearNotasGuardadas) en vez de duplicarlas.
// Un solo chat guiado general (Definición → Producto → Perfil de Cliente → Comunicación →
// Documento Maestro → Metas..Calendario) -- antes existían 3 mini-chats aparte para Producto/
// Perfil de Cliente/Comunicación, pero eran una conversación redundante y desconectada de la
// principal (el chat general ya podía guardar en cualquier campo del documento vía
// procesarConfirmoTemporada, no estaba limitado). Se fusionaron dentro de
// system-prompt-temporada.md como PASO 2A/2B/2C.
const TEMPORADA_PROMPT_PATH = path.join(__dirname, '..', 'prompts', 'system-prompt-temporada.md');
let temporadaPromptCache = null;
function cargarPromptTemporada() {
  if (temporadaPromptCache) return temporadaPromptCache;
  temporadaPromptCache = fs.readFileSync(TEMPORADA_PROMPT_PATH, 'utf-8');
  return temporadaPromptCache;
}
const BUILDER_CONTEXT_CHAR_LIMIT = 6000;
const BUILDER_NOTAS_CHAR_LIMIT = 6000;
const TEMPORADA_CAMPANA_CHAR_LIMIT = 40000; // el Documento completo de una campaña de temporada
// Historial que se reenvía en cada turno (Builder del 366 y chat de Temporada). Con 40 mensajes la
// entrada crece sin tope y, al pasar de ~38, la caché del historial deja de reutilizarse. La campaña
// y el contexto del negocio van en el system, así que el historial solo lleva la conversación reciente.
const BUILDER_MAX_MESSAGES = 16;

const builderPromptCache = new Map();
function cargarPromptBuilder(modo) {
  const ruta = BUILDER_PROMPTS_POR_MODO[modo] || BUILDER_PROMPTS_POR_MODO.normal;
  if (builderPromptCache.has(ruta)) return builderPromptCache.get(ruta);
  const contenido = fs.readFileSync(ruta, 'utf-8');
  builderPromptCache.set(ruta, contenido);
  return contenido;
}

const builderHits = new Map();
const BUILDER_WINDOW_MS = 10 * 60 * 1000;
const BUILDER_MAX_REQUESTS = 40;
function builderRateLimited(ip) {
  const now = Date.now();
  const recent = (builderHits.get(ip) || []).filter((t) => now - t < BUILDER_WINDOW_MS);
  recent.push(now);
  builderHits.set(ip, recent);
  return recent.length > BUILDER_MAX_REQUESTS;
}

async function registrarUsoTokens(clienteId, endpoint, usage) {
  try {
    const key = `${clienteId}:uso-tokens-log`;
    const items = (await leerJSON(key)) || [];
    items.push({
      date: new Date().toISOString(),
      endpoint,
      ...camposUso(usage),
    });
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

function builderFormatearIdentidad(d) {
  if (!d) return null;
  const lineas = [];
  if (d.nombre) lineas.push(`Nombre: ${d.nombre}`);
  if (d.giro_categoria || d.giro_texto) lineas.push(`Giro: ${d.giro_texto || d.giro_categoria}`);
  if (d.producto_estrella) lineas.push(`Producto estrella: ${d.producto_estrella}`);
  if (Array.isArray(d.objetivos) && d.objetivos.length) lineas.push(`Objetivos: ${d.objetivos.join(', ')}`);
  if (d.objetivo_principal) lineas.push(`Objetivo principal: ${d.objetivo_principal}`);
  if (d.historia) lineas.push(`Historia: ${d.historia}`);
  if (d.mejora_deseada) lineas.push(`Qué quiere mejorar: ${d.mejora_deseada}`);
  if (lineas.length === 0) return null;
  return 'IDENTIDAD DEL NEGOCIO:\n' + lineas.join('\n');
}

function builderFormatearTono(d) {
  if (!d) return null;
  const lineas = [];
  if (Array.isArray(d.tonos) && d.tonos.length) lineas.push(`Tonos: ${d.tonos.join(', ')}`);
  if (d.persona) lineas.push(`Persona de marca: ${d.persona}`);
  if (Array.isArray(d.palabras_si) && d.palabras_si.length) lineas.push(`Palabras que sí usa: ${d.palabras_si.join(', ')}`);
  if (Array.isArray(d.palabras_no) && d.palabras_no.length) lineas.push(`Palabras que NO usa: ${d.palabras_no.join(', ')}`);
  if (d.ejemplo_si) lineas.push(`Ejemplo de tono correcto: ${d.ejemplo_si}`);
  if (d.ejemplo_no) lineas.push(`Ejemplo de tono incorrecto: ${d.ejemplo_no}`);
  if (lineas.length === 0) return null;
  return 'TONO DE MARCA:\n' + lineas.join('\n');
}

// Perfiles de cliente: misma llave que usa Jefe 366 para su "Perfil de Cliente" en pestañas
// (brand-book.audiencias, {lista:[...]}) -- una sola fuente de verdad, se edita solo en Jefe 366,
// el ADN la muestra de solo lectura. El orden de la lista es la prioridad de compra.
async function builderLeerAudiencias(clienteId) {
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

// Busca el nombre real de un grupo de negocio (Publicidad, Torneo...) por su id -- usado para
// etiquetar cada Perfil/Producto/Sistema/Comunicación con a qué grupo pertenece, porque sin esta
// etiqueta la IA solo sabe a qué grupo pertenece cada item por lo que se haya dicho en la
// conversación (frágil: se pierde si el chat reinicia o si el módulo cambia de tema).
function builderNombreGrupo(grupos, grupoId) {
  if (!grupoId || !Array.isArray(grupos)) return '';
  const g = grupos.find((x) => x && x.id === grupoId);
  return g ? g.nombre : '';
}

// Análisis profundo del perfil en 7 partes (system-prompt-constructor-oferta-366.md). La parte
// siguiente se calcula aquí desde lo GUARDADO, para que la IA no dependa de contar mensajes del chat.
const PARTES_PERFIL_366 = [
  { parte: 1, campos: ['descripcion_breve', 'situacion_compra', 'problema_resuelve', 'emocion_impulsa', 'que_convenceria'] },
  { parte: 2, tabla: 'caracteristicas' },
  { parte: 3, tabla: 'dolores' },
  { parte: 4, tabla: 'miedos' },
  { parte: 5, tabla: 'deseos' },
  { parte: 6, tabla: 'objeciones', minFilas: 15 }, // se da en 3 tandas (5 internas, 5 externas, 5 hacia el producto)
  { parte: 7, tabla: 'frases_reales' },
];

function filasLlenas(v) {
  return Array.isArray(v) ? v.filter((f) => f && Object.values(f).some((x) => (x || '').toString().trim())).length : 0;
}

function builderEstadoPartesPerfil366(a) {
  const lleno = (v) => (Array.isArray(v) ? v.some((f) => f && Object.values(f).some((x) => (x || '').toString().trim())) : (v || '').toString().trim() !== '');
  const hechas = PARTES_PERFIL_366.map((p) => ({
    parte: p.parte,
    hecha: p.campos ? p.campos.some((c) => lleno(a[c])) : (p.minFilas ? filasLlenas(a[p.tabla]) >= p.minFilas : lleno(a[p.tabla])),
  }));
  const siguiente = hechas.find((p) => !p.hecha);
  return { hechas, siguiente: siguiente ? siguiente.parte : null };
}

function builderFormatearAudiencias(items, grupos) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((a) => a && (a.nombre || a.ocupacion || a.descripcion_breve))
    .map((a, i) => {
      const nombreG = builderNombreGrupo(grupos, a.grupo_id);
      const l = [`Perfil ${i + 1}${a.nombre ? ': ' + a.nombre : ''}${nombreG ? ` [Grupo: ${nombreG}]` : ''} (prioridad de compra ${i + 1} de ${items.length})`];
      if (a.producto_relacionado) l.push(`  Producto/oferta que más probablemente compra: ${a.producto_relacionado}`);
      if (a.ocupacion) l.push(`  Ocupación: ${a.ocupacion}`);
      if (a.edad) l.push(`  Edad: ${a.edad}`);
      if (a.ubicacion) l.push(`  Ubicación: ${a.ubicacion}`);
      if (a.miedo_deseo) l.push(`  Miedo/deseo: ${a.miedo_deseo}`);
      if (a.como_ayuda) l.push(`  Cómo le ayuda: ${a.como_ayuda}`);
      if (a.quien_compra) l.push(`  Quién compra: ${a.quien_compra}`);
      if (a.que_busca) l.push(`  Qué busca: ${a.que_busca}`);
      if (a.objecion_comun) l.push(`  Objeción más común: ${a.objecion_comun}`);
      if (a.por_que_si) l.push(`  Por qué SÍ compran: ${a.por_que_si}`);
      if (a.por_que_no) l.push(`  Por qué NO compran: ${a.por_que_no}`);
      if (a.dudas) l.push(`  Dudas frecuentes: ${a.dudas}`);
      if (a.frases) l.push(`  Frases reales de clientes: ${a.frases}`);
      if (a.descripcion_breve) l.push(`  Descripción breve: ${a.descripcion_breve}`);
      if (a.situacion_compra) l.push(`  Situación de compra: ${a.situacion_compra}`);
      if (a.problema_resuelve) l.push(`  Problema que resuelve: ${a.problema_resuelve}`);
      if (a.emocion_impulsa) l.push(`  Emoción que lo impulsa: ${a.emocion_impulsa}`);
      if (a.que_convenceria) l.push(`  Qué lo convencería: ${a.que_convenceria}`);
      if (a.insight_estrategico) l.push(`  Insight estratégico: ${a.insight_estrategico}`);
      const estado = builderEstadoPartesPerfil366(a);
      const resumenPartes = estado.hechas.map((p) => `Parte ${p.parte} ${p.hecha ? 'GUARDADA' : 'pendiente'}`).join(', ');
      l.push(`  ESTADO DEL ANÁLISIS EN 7 PARTES (lo calcula la app desde lo guardado; es la verdad): ${resumenPartes}. ` +
        (estado.siguiente ? `La SIGUIENTE parte que toca para este perfil es la Parte ${estado.siguiente} de 7. Usa ese número exacto, no cuentes mensajes del chat.` : 'Las 7 partes ya están guardadas para este perfil.'));
      Object.entries(TABLAS_AUDIENCIAS_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = builderFormatearFilasConLabel(a[campo], columnas);
        if (f) l.push(`  ${nombreGuardar} (nombre exacto para 🤖✅ GUARDAR -- si agregas o ajustas filas, reentrega la tabla COMPLETA con estas filas ya incluidas más las nuevas, usando el nombre EXACTO de columna que ves aquí):\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'PERFILES DE CLIENTE (ordenados de mayor a menor probabilidad de compra -- si el producto/ángulo en cuestión coincide con el "producto relacionado" de un perfil, prioriza ese; si no, usa el primero de la lista. Si el negocio tiene varios grupos de negocio, cada perfil trae "[Grupo: nombre]" -- usa SOLO los perfiles del grupo con el que se está trabajando, nunca mezcles perfiles de grupos distintos):\n' + bloques.join('\n\n');
}

function builderFormatearGrupos(grupos) {
  if (!Array.isArray(grupos) || grupos.length === 0) return null;
  return 'GRUPOS DE NEGOCIO YA DEFINIDOS (líneas de producto/servicio -- usa estos nombres tal cual, nunca inventes otros; si el usuario menciona una línea que no está aquí, dile que la agregue en el Catálogo del ADN):\n' +
    grupos.map((g) => `- ${g.nombre}`).join('\n');
}

function builderFormatearCatalogo(items, grupos) {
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
      if (p.que_tanto_se_vende) partes.push(`se vende: ${p.que_tanto_se_vende}`);
      if (p.inventario) partes.push(`inventario: ${p.inventario}`);
      if (p.notas) partes.push(`notas: ${p.notas}`);
      return '- ' + partes.join(' · ');
    });
  if (lineas.length === 0) return null;
  return 'CATÁLOGO DE PRODUCTOS:\n' + lineas.join('\n');
}

function builderFormatearJourney(d) {
  if (!d) return null;
  const lineas = [];
  if (Array.isArray(d.pasos) && d.pasos.length) {
    d.pasos.forEach((p, i) => {
      if (p && (p.opciones?.length || p.otro)) {
        lineas.push(`Paso ${i + 1}: ${(p.opciones || []).join(', ')}${p.otro ? ' — ' + p.otro : ''}`);
      }
    });
  }
  const diag = d.diagnostico || {};
  const diagLineas = [];
  if (diag.perdida) diagLineas.push(`Dónde se pierden ventas: ${diag.perdida}`);
  if (diag.objecion) diagLineas.push(`Objeción más común en journey: ${diag.objecion}`);
  if (diag.desorden) diagLineas.push(`Qué está desordenado: ${diag.desorden}`);
  const todo = [...lineas, ...diagLineas];
  if (todo.length === 0) return null;
  return 'CUSTOMER JOURNEY ACTUAL:\n' + todo.join('\n');
}

function builderFormatearMetricasFinancieros(m, f) {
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
  return 'MÉTRICAS Y FINANCIEROS:\n' + lineas.join('\n');
}

async function builderConstruirContextoNegocio(clienteId) {
  const [identidad, tono, audiencia, catalogo, grupos, journey, metricas, financieros] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    builderLeerAudiencias(clienteId).catch(() => []),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.customer_journey`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.metricas`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.financieros`).catch(() => null),
  ]);

  const bloques = [
    builderFormatearIdentidad(identidad),
    builderFormatearTono(tono),
    builderFormatearAudiencias(audiencia, grupos),
    builderFormatearGrupos(grupos),
    builderFormatearCatalogo(catalogo, grupos),
    builderFormatearJourney(journey),
    builderFormatearMetricasFinancieros(metricas, financieros),
  ].filter(Boolean);

  if (bloques.length === 0) {
    return 'CONTEXTO DEL NEGOCIO: el ADN de esta marca todavía no tiene datos guardados. Avísale al usuario que antes de continuar sería ideal llenar el ADN, pero si quiere seguir de todas formas, hazle tú las preguntas mínimas necesarias antes del Paso 1.';
  }
  return 'CONTEXTO DEL NEGOCIO (ya cargado del ADN — no le pidas al usuario que lo repita):\n\n' + truncar(bloques.join('\n\n'), BUILDER_CONTEXT_CHAR_LIMIT);
}

function builderFormatearValorNota(valor) {
  if (valor == null) return '';
  if (Array.isArray(valor)) {
    const filas = valor.filter((f) => f && Object.values(f).some((v) => (v || '').toString().trim()));
    if (filas.length === 0) return '';
    return filas
      .map((f) => Object.entries(f).filter(([k, v]) => k !== '_marcada' && (v || '').toString().trim()).map(([k, v]) => `${k}: ${v}`).join(' | '))
      .map((l) => '  - ' + l)
      .join('\n');
  }
  if (typeof valor === 'object') {
    const partes = Object.entries(valor).filter(([, v]) => (v || '').toString().trim()).map(([k, v]) => `  - ${k}: ${v}`);
    return partes.join('\n');
  }
  return valor.toString().trim() ? '  ' + valor.toString().trim() : '';
}

// Sistema 366 y Comunicación 366 también funcionan con pestañas (varios sistemas/comunicaciones
// -- uno compartido para todo el negocio, u otros independientes por grupo/producto). Misma
// migración de 3 niveles que Producto 366 y Perfil de Cliente.
async function builderLeerSistemas366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-sistema`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Sistema Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-sistema`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Sistema Principal' }, viejo)];
  return [];
}

// Nombre EXACTO de 🤖✅ GUARDAR y columnas EXACTAS (deben calzar con CAMPO_LOOKUP/TABLA_CONFIGS de
// consultor-366.html) para TODAS las tablas de las 4 secciones de Notas -- si aquí se le muestra
// a la IA el contenido ya guardado con nombres de campo internos (ej. "mes", "titulo") en vez de
// estos nombres reales, la IA no sabe cómo reproducirlos al querer agregar o ajustar filas y se
// atora o inventa un formato que el parser de CONFIRMO JEFE no reconoce.
const TABLAS_SISTEMA_366 = {
  plan_implementacion: { nombreGuardar: 'Plan de Implementación', columnas: [['plazo', 'Plazo'], ['cuando', 'Semana / Mes'], ['fecha', 'Fecha objetivo'], ['que_se_implementa', 'Qué se implementa'], ['estado', 'Estado']] },
  secuencia_seguimiento: { nombreGuardar: 'Secuencia de Seguimiento', columnas: [['mes', 'Día'], ['titulo', 'Título del ciclo'], ['mensaje', 'Mensaje / contenido']] },
  oportunidades_iniciales: { nombreGuardar: 'Oportunidades iniciales', columnas: [['oportunidad', 'Oportunidad'], ['como', 'Por qué / cómo aprovecharla']] },
};

const TABLAS_AUDIENCIAS_366 = {
  caracteristicas: { nombreGuardar: 'Características clave', columnas: [['caracteristica', 'Característica'], ['importa', 'Por qué importa para venderle']] },
  dolores: { nombreGuardar: 'Dolores (visibles y ocultos)', columnas: [['visible', 'Visible'], ['oculto', 'Oculto']] },
  miedos: { nombreGuardar: 'Miedos', columnas: [['miedo', 'Miedo'], ['frena', 'Cómo puede frenar la compra']] },
  deseos: { nombreGuardar: 'Deseos (visibles y secretos)', columnas: [['visible', 'Visible'], ['secreto', 'Secreto']] },
  objeciones: { nombreGuardar: 'Objeciones', columnas: [['tipo', 'Tipo'], ['objecion', 'Objeción'], ['porque', 'Por qué la tiene'], ['resuelve', 'Cómo podemos resolverla']] },
  frases_reales: { nombreGuardar: 'Frases reales del cliente', columnas: [['frase', 'Frase real'], ['revela', 'Qué revela'], ['respuesta', 'Respuesta estratégica'], ['tono', 'Tono recomendado']] },
};

const TABLAS_PRODUCTO_366 = {
  pilar_deseo: { nombreGuardar: '🔥 Deseo', columnas: [['pregunta', '¿Qué desea lograr / sentir?'], ['resolucion', '¿Cómo lo resolvemos con nuestra oferta?']] },
  pilar_confianza: { nombreGuardar: '🟢 Confianza', columnas: [['pregunta', '¿Qué duda / miedo tiene?'], ['resolucion', '¿Cómo lo resolvemos dentro de la oferta?']] },
  pilar_facilidad: { nombreGuardar: '🔵 Facilidad', columnas: [['pregunta', '¿Qué frena la compra?'], ['resolucion', '¿Cómo hacemos más fácil que compre hoy?']] },
  frases_enfatizar: { nombreGuardar: 'Frases que debo enfatizar al vender', columnas: [['frase', 'Frase real'], ['revela', 'Qué revela']] },
  frases_evitar: { nombreGuardar: 'Frases que debo evitar al vender', columnas: [['frase', 'Frase real'], ['revela', 'Qué revela']] },
  sistema_productos: { nombreGuardar: 'Sistema de Productos 366', columnas: [['tipo', 'Tipo'], ['producto', 'Producto'], ['incluye', 'Qué incluye'], ['precio', 'Precio'], ['porque_funciona', 'Por qué funciona'], ['dato_estrategico', 'Dato estratégico']] },
};

const TABLAS_COMUNICACION_366 = {
  frases_maestras: { nombreGuardar: 'Frases maestras', columnas: [['frase', 'Frase'], ['activa', 'Qué activa en el cliente'], ['donde', 'Dónde usarla']] },
  frases_objeciones: { nombreGuardar: 'Frases para objeciones', columnas: [['objecion', 'Objeción'], ['frase', 'Frase para responderla']] },
  frases_conexion: { nombreGuardar: 'Frases para conectar la oferta al resultado emocional', columnas: [['frase', 'Frase'], ['resultado', 'Resultado emocional que busca el cliente']] },
  angulos_evergreen: { nombreGuardar: 'Ángulos 366', columnas: [['angulo', 'Ángulo'], ['accion', 'Acción'], ['emocion', 'Qué emoción activa'], ['conecta', 'Cómo conecta con la venta'], ['ejemplo', 'Ejemplo de mensaje']] },
};

function builderFormatearFilasConLabel(filas, columnas) {
  if (!Array.isArray(filas)) return '';
  const vivas = filas.filter((f) => f && columnas.some(([key]) => (f[key] || '').toString().trim()));
  if (vivas.length === 0) return '';
  return vivas
    .map((f) => columnas.map(([key, label]) => `${label}: ${(f[key] || '').toString().trim()}`).filter((s) => !s.endsWith(': ')).join(' | '))
    .map((l) => '  - ' + l)
    .join('\n');
}

function builderFormatearSistemas366(items, grupos) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.contexto_general || (p.customer_journey && Object.keys(p.customer_journey).length)))
    .map((p, i) => {
      const nombreG = builderNombreGrupo(grupos, p.grupo_id);
      const l = [`Sistema ${i + 1}${p.nombre ? ': ' + p.nombre : ''}${nombreG ? ` [Grupo: ${nombreG}]` : ''}`];
      if (p.contexto_general) l.push(`  Contexto general: ${p.contexto_general}`);
      const cj = builderFormatearValorNota(p.customer_journey);
      if (cj) l.push(`  Tu Sistema 366 (qué hacemos por etapa):\n${cj}`);
      Object.entries(TABLAS_SISTEMA_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = builderFormatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar} (nombre exacto para 🤖✅ GUARDAR -- si agregas o ajustas filas, reentrega la tabla COMPLETA con estas filas ya incluidas más las nuevas, usando el nombre EXACTO de columna que ves aquí):\n${f}`);
      });
      if (p.info_faltante) l.push(`  Información faltante: ${p.info_faltante}`);
      if (p.reglas_equipo_ia) l.push(`  Reglas para el Equipo de Marketing IA: ${p.reglas_equipo_ia}`);
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'SISTEMA 366 (puede haber varios sistemas guardados. Si el negocio tiene varios grupos de negocio, cada sistema trae "[Grupo: nombre]" -- usa SOLO el del grupo con el que se está trabajando):\n' + bloques.join('\n\n');
}

async function builderLeerComunicaciones366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-comunicacion`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Comunicación Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-comunicacion`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Comunicación Principal' }, viejo)];
  return [];
}

function builderFormatearComunicaciones366(items, grupos) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.posicionamiento))
    .map((p, i) => {
      const nombreG = builderNombreGrupo(grupos, p.grupo_id);
      const l = [`Comunicación ${i + 1}${p.nombre ? ': ' + p.nombre : ''}${nombreG ? ` [Grupo: ${nombreG}]` : ''}`];
      if (p.posicionamiento) l.push(`  Posicionamiento: ${p.posicionamiento}`);
      if (p.diferenciador) l.push(`  Diferenciador principal: ${p.diferenciador}`);
      if (p.que_no_es) l.push(`  Qué NO es la oferta: ${p.que_no_es}`);
      if (p.resultado_entender) l.push(`  Resultado que el cliente debe entender: ${p.resultado_entender}`);
      if (p.por_que_elegirnos) l.push(`  Por qué elegirnos: ${p.por_que_elegirnos}`);
      Object.entries(TABLAS_COMUNICACION_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = builderFormatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar} (nombre exacto para 🤖✅ GUARDAR -- si agregas o ajustas filas, reentrega la tabla COMPLETA con estas filas ya incluidas más las nuevas, usando el nombre EXACTO de columna que ves aquí):\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'COMUNICACIÓN 366 (puede haber varias guardadas, una por grupo de negocio -- cada una trae "[Grupo: nombre]" si aplica, usa SOLO la del grupo con el que se está trabajando):\n' + bloques.join('\n\n');
}

// Producto 366 también funciona con pestañas (varias ofertas) -- misma migración de 3 niveles
// que audiencias: {lista:[...]} nuevo -> objeto plano 366-producto viejo -> evergreen-producto.
async function builderLeerProductos366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-producto`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Producto Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-producto`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Producto Principal' }, viejo)];
  return [];
}

function builderFormatearProductos366(items, grupos) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.que_vendemos))
    .map((p, i) => {
      const nombreG = builderNombreGrupo(grupos, p.grupo_id);
      const l = [`Oferta ${i + 1}${p.nombre ? ': ' + p.nombre : ''}${nombreG ? ` [Grupo: ${nombreG}]` : ''}`];
      if (p.que_vendemos) l.push(`  Qué vendemos: ${p.que_vendemos}`);
      if (p.por_que_potencial) l.push(`  Por qué tiene potencial 366: ${p.por_que_potencial}`);
      if (p.oferta_irresistible) l.push(`  Oferta Irresistible 366: ${p.oferta_irresistible}`);
      if (p.insight_estrategico) l.push(`  Insight estratégico: ${p.insight_estrategico}`);
      Object.entries(TABLAS_PRODUCTO_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = builderFormatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar} (nombre exacto para 🤖✅ GUARDAR -- si agregas o ajustas filas, reentrega la tabla COMPLETA con estas filas ya incluidas más las nuevas, usando el nombre EXACTO de columna que ves aquí):\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'PRODUCTO 366 (puede haber varias ofertas guardadas. Si el negocio tiene varios grupos de negocio, cada oferta trae "[Grupo: nombre]" -- usa SOLO la del grupo con el que se está trabajando):\n' + bloques.join('\n\n');
}

async function builderFormatearNotasGuardadas(clienteId) {
  const [perfiles, productos, sistemas, comunicaciones, grupos] = await Promise.all([
    builderLeerAudiencias(clienteId).catch(() => []),
    builderLeerProductos366(clienteId).catch(() => []),
    builderLeerSistemas366(clienteId).catch(() => []),
    builderLeerComunicaciones366(clienteId).catch(() => []),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
  ]);
  const bloques = [];
  // Perfil de Cliente 366 ya no vive en su propio grupo de Notas -- vive en brand-book.audiencias
  // (los mismos perfiles que Jefe 366 y el ADN comparten), se agrega aquí para que la regla de
  // "revisa lo ya guardado antes de proponer" también aplique a estos campos.
  const perfilesBloque = builderFormatearAudiencias(perfiles, grupos);
  if (perfilesBloque) bloques.push('PERFIL DE CLIENTE 366:\n' + perfilesBloque);
  const productosBloque = builderFormatearProductos366(productos, grupos);
  if (productosBloque) bloques.push(productosBloque);
  const sistemasBloque = builderFormatearSistemas366(sistemas, grupos);
  if (sistemasBloque) bloques.push(sistemasBloque);
  const comunicacionesBloque = builderFormatearComunicaciones366(comunicaciones, grupos);
  if (comunicacionesBloque) bloques.push(comunicacionesBloque);

  if (bloques.length === 0) {
    return 'NOTAS 366 YA GUARDADAS: todavía no hay nada guardado en ninguna de las 4 secciones de Notas.';
  }
  return 'NOTAS 366 YA GUARDADAS (esto es lo real, guardado por el usuario -- tu revisión se basa en esto, no en esta conversación):\n\n' + truncar(bloques.join('\n\n'), BUILDER_NOTAS_CHAR_LIMIT);
}

async function manejarChatGuiado(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
  if (builderRateLimited(ip)) {
    return res.status(429).json({ error: 'Demasiadas solicitudes, espera unos minutos.' });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
  }

  const body = req.body || {};
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const modo = body.modo === 'documento-maestro' ? 'documento-maestro' : 'normal';
  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages || messages.length === 0) {
    return res.status(400).json({ error: 'Falta el historial de la conversación (messages).' });
  }
  const validos = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim());
  const limpio = validos
    .slice(-BUILDER_MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content }));
  // La app escribe sola unos primeros mensajes (bienvenida y prueba de conexión) como del asistente: la API
  // exige que la conversación empiece con un mensaje de la usuaria, así que esos se descartan al inicio.
  while (limpio.length && limpio[0].role === 'assistant') limpio.shift();
  if (limpio.length === 0 || limpio[limpio.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'El último mensaje debe ser del usuario.' });
  }

  const imagenes = Array.isArray(body.imagenes) ? body.imagenes.filter((img) => img && img.mediaType && img.data).slice(0, 6) : [];
  const txtConversacion = typeof body.txtConversacion === 'string' ? body.txtConversacion : '';
  if (imagenes.length || txtConversacion.trim()) {
    const ultimo = limpio[limpio.length - 1];
    const partes = imagenes.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } }));
    let texto = ultimo.content;
    if (txtConversacion.trim()) {
      texto += '\n\n--- Conversación(es) de WhatsApp adjuntas por el usuario ---\n' + truncar(txtConversacion.trim(), 90000);
    }
    partes.push({ type: 'text', text: texto });
    ultimo.content = partes;
  }

  try {
    const promptFijo = cargarPromptBuilder(modo);
    const contexto = await builderConstruirContextoNegocio(clienteId);
    const partesContexto = [contexto];
    const bancoConversaciones = await formatearBancoConversacionesWhatsApp(clienteId).catch(() => null);
    if (bancoConversaciones) partesContexto.push(bancoConversaciones);
    // Se inyecta siempre (no solo en modo documento-maestro) para que el chat guiado normal
    // también sepa qué ya está guardado y pueda comparar en vez de proponer siempre desde cero.
    partesContexto.push(await builderFormatearNotasGuardadas(clienteId));
    const campsCtx = await builderFormatearCampanasTemporada(clienteId).catch(() => '');
    if (campsCtx) partesContexto.push(campsCtx);
    // Lo que cambia según el turno (activado, foco, primera vez) va aparte y al final para no romper la caché.
    const partesSystem = [];
    // Primera vez de la usuaria en este chat (todavia no hay ninguna respuesta tuya): la bienvenida es lo primero,
    // y debe explicar quien es el Jefe y que van a hacer ahora. Se refuerza aqui para que no se la salte
    // aunque su primer mensaje sea una peticion concreta ("quiero empezar a construir mi oferta...").
    const yaHuboRespuesta = messages.some((m) => m && m.role === 'assistant' && typeof m.content === 'string' && m.content.trim());
    const activado = modo === 'normal' && body.onboarding === 'activado';
    const primeraVez = modo === 'normal' && !yaHuboRespuesta && !activado;
    if (activado) {
      partesSystem.push(
        'LA USUARIA YA ACTIVÓ SU JEFE: en la pantalla ya hizo la activación (vio de qué trata el Jefe 366, comprobó el chat y confirmó con CONFIRMO JEFE el mensaje de prueba «Arranquemos Jefe»). NO te presentes de nuevo, NO repitas la bienvenida ni el mini-diagnóstico. Su mensaje (por ejemplo "seguimos") es la señal para arrancar: entra directo al PASO PREVIO — TU PRODUCTO, con UNA sola pregunta. Si su mensaje trae una pregunta concreta, respóndela en 1-2 líneas y enseguida arranca el PASO PREVIO.'
      );
    }
    const foco = body.foco && typeof body.foco === 'object' && typeof body.foco.nombre === 'string' && body.foco.nombre.trim() ? body.foco : null;
    if (foco) {
      partesSystem.push(
        'FOCO ELEGIDO ARRIBA: la usuaria eligió en la pastilla de la parte de arriba ' + (foco.esGrupo ? 'el GRUPO "' : 'el PRODUCTO O SERVICIO "') + String(foco.nombre).trim().slice(0, 120) + '". Es con ' + (foco.esGrupo ? 'ese grupo' : 'ese producto') + ' con lo que se trabaja ahora: no le preguntes cuál es, y todo lo que se guarde es de ' + (foco.esGrupo ? 'ese grupo' : 'ese producto') + '. Recuérdale, cuando toque, que arriba puede cambiar de producto para llenar las fichas de los demás.'
      );
    }
    const mencionesCtx = modo === 'normal' ? await builderFormatearMenciones(clienteId, body.menciones).catch(() => '') : '';
    if (mencionesCtx) partesSystem.push(mencionesCtx);
    const em = modo === 'normal' && body.estadoMapa && typeof body.estadoMapa === 'object' ? body.estadoMapa : null;
    if (em && Array.isArray(em.partes) && em.partes.length) {
      const partes = em.partes.slice(0, 6).map((p) => ({ paso: Number(p.paso), pantalla: String(p.pantalla || '').slice(0, 60), completo: !!p.completo })).sort((a, b) => a.paso - b.paso);
      const lineas = partes.map((p) => '- Paso ' + p.paso + ' — ' + p.pantalla + ': ' + (p.completo ? 'COMPLETO' : 'INCOMPLETO'));
      const primero = partes.find((p) => !p.completo);
      const NL = String.fromCharCode(10);
      partesSystem.push(
        'ESTADO REAL DEL MAPA PARA «' + String(em.producto || '').slice(0, 120) + '» (lo calcula la pantalla, igual que el tablero que ve la usuaria; es la verdad, no lo que recuerdes de la conversación):' + NL + lineas.join(NL) + NL +
        (primero ? 'Lo que toca ahora es el Paso ' + primero.paso + ' — ' + primero.pantalla + '. ' : 'Los cuatro pasos están completos. ') +
        'Pasos completos ahora: ' + partes.filter((p) => p.completo).length + ' de ' + partes.length + '. ' +
        'CELEBRACIÓN AL TERMINAR UNA ETAPA: si el último mensaje de la usuaria fue CONFIRMO JEFE y con eso un paso que antes estaba INCOMPLETO quedó COMPLETO, empieza tu respuesta con aplausos (👏👏) y "¡Felicidades! Terminamos la etapa N — Nombre del paso." (con el número y el nombre reales de la lista). Luego di "Lo que sigue es la etapa M — Nombre del paso", en una sola línea explica qué vamos a lograr en esa etapa, y termina con "Llevas X de N pasos completos." (cifras reales de arriba) y la pregunta para arrancarla. Si no se terminó ninguna etapa en este turno, no celebres.' +
        'REGLA DURA: el orden es el del mapa en pantalla (paso 1 → 2 → 3 → 4), el mismo que ve la usuaria. Cuando diga que quiere continuar o seguir, entra al PRIMER paso INCOMPLETO de esta lista. NUNCA entres a un paso posterior mientras uno anterior esté INCOMPLETO. Si ella te pide expresamente saltar, avísale en una línea cuál paso anterior sigue vacío y pregúntale si prefiere cerrarlo primero. Háblale siempre con "Paso N — Nombre" (como en el tablero), nunca con "Módulo N", y dile cuántos de los 4 pasos lleva completos.'
      );
    }

    if (modo === 'normal' && body.confirmoSinBloque === true) {
      partesSystem.push(
        'AVISO DEL SISTEMA (obligatorio): la usuaria acaba de escribir CONFIRMO JEFE, pero en tu mensaje anterior NO venía ningún bloque entre 🤖 INICIO y 🤖✅ GUARDAR, así que la pantalla NO guardó NADA. Tienes PROHIBIDO decir que algo quedó guardado, listo o confirmado. Discúlpate en UNA línea, vuelve a entregar ahora mismo el bloque completo con sus marcadores 🤖 INICIO / 🤖✅ GUARDAR: [nombre exacto] y pídele de nuevo que escriba CONFIRMO JEFE. No avances a otro tema todavía.'
      );
    }
    if (primeraVez) {
      partesSystem.push(
        'ES LA PRIMERA VEZ QUE LA USUARIA TE ESCRIBE (no hay ninguna respuesta tuya antes en esta conversación). Tu mensaje DEBE EMPEZAR con la bienvenida de "Al iniciar la conversación", completa y en este orden: (1) saludo cálido, quién eres y para qué existes, (2) que aquí puede preguntarte lo que sea y que ya vienes preparado con su ADN y la estrategia 366, (3) QUÉ VAN A HACER AHORA JUNTOS y cómo funciona, (4) el mini-diagnóstico, (5) "arrancamos" con UNA sola pregunta. NO empieces con el mini-diagnóstico ni con una pregunta: primero la bienvenida y la explicación. Háblale en primera persona y con frases cortas, fáciles de leer.'
      );
    }
    const system = systemConCache(promptFijo, partesContexto.join('\n\n'), ...partesSystem);
    // Con adjuntos el siguiente turno ya no los vuelve a mandar: ese mensaje no se cachea.
    const conAdjuntos = imagenes.length > 0 || !!txtConversacion.trim();

    const { ok, status, data } = await llamarClaude(system, {
      model: 'claude-sonnet-4-6',
      max_tokens: modo === 'documento-maestro' ? 3000 : (primeraVez ? 2800 : 2200),
      system,
      messages: historialConCache(limpio, { noReutilizable: conAdjuntos, total: validos.length, max: BUILDER_MAX_MESSAGES }),
    });
    if (!ok) {
      return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
    }

    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    if (!text) {
      return res.status(502).json({ error: 'Respuesta vacía del modelo.' });
    }
    await registrarUsoTokens(clienteId, 'consultor-366-builder', data.usage);
    return res.status(200).json({
      text,
      usage: camposUso(data.usage),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
}

// =============================================================================================
// Las campañas de temporada ya planeadas (viven en Jefe de Temporada) también se le muestran al chat del Jefe 366, en resumen, para que
// no pregunte lo que ya está definido allá y sepa a qué campaña se refiere la usuaria cuando habla de un taller, evento o lanzamiento.
function builderResumenCampana(c, largo) {
  const lim = largo ? 420 : 220;
  const prod = ((c.producto_origen === 'nuevo' ? c.producto_nuevo : c.producto_nombre) || '').toString().trim();
  const partes = ['«' + (c.nombre || '(sin nombre)') + '»', c.estado || 'borrador'];
  if (prod) partes.push('producto o servicio: ' + prod);
  if (c.temporada) partes.push('qué es: ' + truncar(c.temporada, lim));
  if (c.fecha_inicio_activa || c.fecha_fin_activa) partes.push('fechas ' + (c.fecha_inicio_activa || '?') + ' a ' + (c.fecha_fin_activa || '?'));
  if (c.objetivo_principal) partes.push('objetivo: ' + truncar(c.objetivo_principal, lim));
  if (c.incentivo) partes.push('incentivo o urgencia: ' + truncar(c.incentivo, lim));
  if (c.dm_oferta) partes.push('oferta: ' + truncar(c.dm_oferta, lim));
  if (largo && c.prod_por_que) partes.push('por qué este producto en esta temporada: ' + truncar(c.prod_por_que, lim));
  if (largo && c.ticket_promedio) partes.push('ticket promedio: ' + c.ticket_promedio);
  return '- ' + partes.join(' · ');
}

async function builderFormatearCampanasTemporada(clienteId) {
  const camps = (await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null)) || [];
  if (!Array.isArray(camps) || !camps.length) return '';
  const lineas = camps.filter((c) => c && c.id).slice(0, 8).map((c) => {
    const prod = ((c.producto_origen === 'nuevo' ? c.producto_nuevo : c.producto_nombre) || '').toString().trim();
    const partes = ['«' + (c.nombre || '(sin nombre)') + '»', c.estado || 'borrador'];
    if (prod) partes.push('producto: ' + prod);
    if (c.temporada) partes.push('qué es: ' + truncar(c.temporada, 220));
    if (c.fecha_inicio_activa || c.fecha_fin_activa) partes.push('campaña activa ' + (c.fecha_inicio_activa || '?') + ' a ' + (c.fecha_fin_activa || '?'));
    if (c.objetivo_principal) partes.push('objetivo: ' + truncar(c.objetivo_principal, 200));
    if (c.incentivo) partes.push('incentivo o urgencia: ' + truncar(c.incentivo, 200));
    if (c.dm_oferta) partes.push('oferta: ' + truncar(c.dm_oferta, 220));
    return '- ' + partes.join(' · ');
  });
  if (!lineas.length) return '';
  return 'CAMPAÑAS DE TEMPORADA YA PLANEADAS (viven en el Jefe de Temporada; aquí son solo contexto, para que no le preguntes a la usuaria lo que ya está definido allá). Si menciona un taller, evento, lanzamiento o promoción con fecha, búscalo aquí primero y úsalo (por ejemplo como gancho en el Sistema de Productos). Aquí SOLO usas esa información como contexto de ese producto o servicio dentro del sistema 366 (nunca trabajes la campaña como si fueras el Jefe de Temporada: no recorras sus módulos, no la replanees ni se la sugieras); no guardes los detalles de la campaña en las Notas 366.\n' + lineas.join('\n');
}

// Etiquetas @ del mensaje (productos o campañas que la usuaria señala a propósito): se le da a la IA el detalle de lo etiquetado.
async function builderFormatearMenciones(clienteId, menciones) {
  if (!Array.isArray(menciones) || !menciones.length) return '';
  const [campsRaw, catalogoRaw, grupos] = await Promise.all([
    leerJSON(`${clienteId}:temporada-campanas`).catch(() => null),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
  ]);
  const camps = Array.isArray(campsRaw) ? campsRaw : [];
  const catalogo = Array.isArray(catalogoRaw) ? catalogoRaw : [];
  const partes = [];
  for (const m of menciones.slice(0, 3)) {
    if (!m || typeof m !== 'object') continue;
    if (m.tipo === 'campana') {
      const c = camps.find((x) => x && x.id === String(m.id));
      if (c) partes.push('PRODUCTO O SERVICIO ETIQUETADO (viene de una campaña de temporada):' + String.fromCharCode(10) + builderResumenCampana(c, true));
    } else if (m.tipo === 'producto') {
      const nombre = String(m.nombre || '').trim().slice(0, 120);
      if (!nombre) continue;
      const prod = catalogo.find((p) => p && (p.id === m.id || String(p.nombre || '').trim().toLowerCase() === nombre.toLowerCase()));
      partes.push('PRODUCTO ETIQUETADO «' + nombre + '»' + (prod ? ':' + String.fromCharCode(10) + temporadaLineaProducto(prod, grupos) : '. Sus fichas del 366 vienen en NOTAS 366 YA GUARDADAS (busca las de ese producto).'));
    }
  }
  if (!partes.length) return '';
  return 'ETIQUETAS @ DE ESTE MENSAJE: la usuaria etiquetó con @ lo siguiente. Para ESTE mensaje usa lo etiquetado SOLO como contexto de ese producto, servicio o sistema (qué es, precio, qué incluye, fechas) para lo que están armando AQUÍ en el Jefe 366 (por ejemplo su lugar en el Sistema de Productos: gancho, downsell, upsell...). NUNCA trabajes una campaña como si fueras el Jefe de Temporada: no recorras sus módulos, no la replanees y no se la sugieras. Si es un producto distinto al del foco de arriba, NO guardes nada en las fichas del foco como si fuera de ese otro producto: dilo en una línea y pregúntale si quiere cambiar el producto de arriba.' + String.fromCharCode(10, 10) + partes.join(String.fromCharCode(10, 10));
}

// RAMA "temporada" (Jefe de Temporada) -- chat guiado multi-turno, igual forma que el builder
// (body.messages) pero con su propio prompt y su propio contexto: la campaña de temporada en
// curso, además del contexto de negocio y las Notas Evergreen que ya construye este archivo.
// =============================================================================================

const TEMPORADA_CAMPO_LABEL = {
  temporada: 'Temporada o evento', objetivo_principal: 'Objetivo principal', incentivo: 'Incentivo o urgencia real',
  prod_por_que: 'Por qué este producto hace sentido para esta temporada', prod_incentivos: 'Incentivos de producto',
  cliente_que_pasa: '¿Qué está pasando en su vida en este momento?', cliente_diferencias: 'Diferencias clave',
  cliente_que_haria_hoy: '¿Qué haría que compre hoy?', cliente_que_cambio: '¿Qué cambió vs el cliente recurrente?',
  com_mensajes_opciones: 'Opciones de mensaje principal', com_mensaje_elegido: 'Mensaje elegido',
  com_razon_ahora: 'Razón para comprar ahora', com_mensajes_clave: 'Mensajes clave',
  com_frases_maestras: 'Frases maestras de campaña', com_objeciones: 'Objeciones de campaña',
  com_angulos: 'Ángulos de venta de campaña', com_ctas: 'CTAs de campaña',
  dm_cliente_ideal_temporada: 'Cliente ideal de temporada', dm_que_cambia: 'Qué cambia en este cliente por la temporada',
  dm_dolor: 'Dolor principal de temporada', dm_deseo: 'Deseo principal de temporada', dm_objeciones: 'Objeciones específicas de temporada',
  dm_oferta: 'Oferta principal', dm_incentivo: 'Incentivo', dm_urgencia: 'Urgencia real', dm_mensaje_principal: 'Mensaje principal',
  dm_frases_clave: 'Frases clave de comunicación', dm_canal_conversion: 'Canal principal de conversión', dm_accion_cliente: 'Acción que queremos que tome el cliente',
  meta_ventas: 'Meta de ventas', ticket_promedio: 'Ticket promedio', conversion_pct: 'Conversión estimada %',
  presupuesto_ads: 'Presupuesto de ads', base_datos_disponible: 'Base de datos disponible',
  pre_objetivo: 'Objetivo de precampaña', pre_captacion: 'Cómo vamos a captar contactos', pre_donde_quedan: 'Dónde se quedan los contactos',
  pre_incentivo_registro: 'Incentivo de registro', pre_duracion: 'Duración de precampaña', pre_calentamiento: 'Plan de calentamiento',
  activa_fases: 'Fases de campaña activa', bd_segmentos: 'Segmentos de base de datos', post_acciones: 'Acciones de postcampaña',
  ads_objetivo: 'Objetivo de campaña de ads', ads_tipo_campana: 'Tipo de campaña', ads_producto: 'Producto o servicio a vender',
  ads_resultado_esperado: 'Resultado esperado (ads)', ads_publico: 'Público objetivo', ads_oferta: 'Oferta principal (ads)',
  ads_tipo_contenido: 'Tipo de contenido (ads)', ads_presupuesto_diario: 'Presupuesto diario sugerido',
  ads_duracion: 'Duración de campaña (ads)', ads_metrica: 'Métrica principal',
  ads_ubicacion: 'Ubicación (targeting)', ads_edad: 'Edad (targeting)', ads_genero: 'Género (targeting)', ads_intereses: 'Intereses (targeting)',
  ads_creativos: 'Creativos de ads', calendario: 'Calendario final de ejecución',
};

// Columnas EXACTAS de las tablas editables de Jefe de Temporada (deben calzar con TEMPORADA_TABLAS
// de jefe-temporada.html) -- mismo motivo que TABLAS_SISTEMA_366: si aquí se le muestra a la IA
// el contenido ya guardado con claves internas en vez de los labels reales, la IA describe mal lo
// que ya está lleno y puede confundir al usuario sobre qué falta.
const TABLAS_TEMPORADA_366 = {
  prod_incentivos: [['objetivo', 'Objetivo'], ['incentivo', 'Incentivo'], ['resultado_esperado', 'Resultado esperado']],
  cliente_diferencias: [['aspecto', 'Aspecto'], ['respuesta', 'Respuesta']],
  com_mensajes_opciones: [['mensaje', 'Mensaje principal'], ['por_que', 'Por qué funciona']],
  com_mensaje_elegido: [['pregunta', 'Pregunta'], ['respuesta', 'Respuesta']],
  com_razon_ahora: [['elemento', 'Elemento'], ['respuesta', 'Respuesta']],
  com_mensajes_clave: [['mensaje', 'Mensaje clave'], ['que_entender', 'Qué debe entender'], ['emocion', 'Emoción que activa'], ['conecta', 'Cómo conecta con la venta']],
  com_frases_maestras: [['tipo', 'Tipo de frase'], ['frases', 'Frases']],
  com_objeciones: [['objecion', 'Objeción'], ['que_piensa', 'Qué está pensando'], ['que_necesita', 'Qué necesita escuchar'], ['respuesta', 'Respuesta corta'], ['como_usarlo', 'Cómo usarlo en contenido']],
  com_angulos: [['angulo', 'Ángulo'], ['enfoque', 'Enfoque'], ['emocion', 'Emoción'], ['idea_principal', 'Idea principal'], ['hook', 'Ejemplo de hook']],
  com_ctas: [['momento', 'Momento'], ['suave', 'CTA suave'], ['directo', 'CTA directo'], ['urgente', 'CTA urgente']],
  pre_calentamiento: [['fecha', 'Fecha'], ['dia', 'Día'], ['canal', 'Canal'], ['contenido', 'Tipo de contenido'], ['mensaje', 'Mensaje clave'], ['objetivo', 'Objetivo']],
  activa_fases: [['fase', 'Fase'], ['objetivo', 'Objetivo'], ['contenido_organico', 'Contenido orgánico'], ['ads', 'Ads'], ['base_datos', 'Base de datos'], ['mensaje_urgencia', 'Mensaje de urgencia'], ['cta', 'CTA']],
  bd_segmentos: [['publico', 'Público'], ['de_donde_sale', 'De dónde sale'], ['mensaje', 'Qué mensaje recibirá'], ['cuando_contactar', 'Cuándo contactarlo'], ['objetivo', 'Objetivo']],
  post_acciones: [['fecha', 'Fecha'], ['accion', 'Acción'], ['estrategia', 'Estrategia'], ['mensaje', 'Mensaje sugerido'], ['momento', 'Momento']],
  ads_creativos: [['creativo', 'Creativo'], ['tipo', 'Tipo'], ['que_mostrar', 'Qué mostrar'], ['hook', 'Hook primeros 3 segundos'], ['etapa', 'Etapa']],
  calendario: [['fecha', 'Fecha'], ['fase', 'Fase'], ['accion', 'Acción']],
};

// Una línea con los datos del catálogo del ADN de un producto (tipo, precio, notas, grupo).
function temporadaLineaProducto(p, grupos) {
  const g = (Array.isArray(grupos) ? grupos : []).find((x) => x && x.id === p.grupo_id);
  const partes = [p.nombre];
  if (p.tipo) partes.push(p.tipo);
  if (p.precio) partes.push(`precio: ${p.precio}`);
  if (g && g.nombre) partes.push(`grupo: ${g.nombre}`);
  if (p.notas) partes.push(`notas: ${p.notas}`);
  return '- ' + partes.join(' · ');
}

// Producto o grupo en que se enfoca la campaña. Se lee del catálogo en vivo (precio, tipo, notas) y la
// regla es que TODO el Documento sirva para vender ESO, sin mezclar otros productos del negocio.
function temporadaFormatearProducto(camp, catalogo, grupos) {
  const cat = Array.isArray(catalogo) ? catalogo.filter((p) => p && p.nombre) : [];
  if (camp.producto_origen === 'nuevo' && camp.producto_nuevo) return `Producto/oferta NUEVO de esta temporada (no está en Evergreen): ${camp.producto_nuevo}`;
  const regla = 'Todo lo que armes en esta campaña (mensajes, ángulos, ofertas, ads, calendario) debe servir para VENDER esto; no mezcles otros productos del catálogo.';
  const prod = camp.producto_id ? cat.find((p) => p.id === camp.producto_id) : null;
  if (prod) return `PRODUCTO EN EL QUE SE ENFOCA LA CAMPAÑA (del catálogo del ADN). ${regla}\n${temporadaLineaProducto(prod, grupos)}`;
  if (camp.producto_origen === 'evergreen' && camp.producto_nombre) return `Producto evergreen elegido como base: ${camp.producto_nombre}`;
  if (camp.grupo_id) {
    const g = (Array.isArray(grupos) ? grupos : []).find((x) => x && x.id === camp.grupo_id);
    const delGrupo = cat.filter((p) => p.grupo_id === camp.grupo_id);
    if (g || delGrupo.length) {
      return `GRUPO DE PRODUCTOS EN EL QUE SE ENFOCA LA CAMPAÑA: ${g && g.nombre ? g.nombre : camp.grupo_id}. La campaña es para este grupo completo, no para otros grupos del negocio. Todo lo que armes en esta campaña (mensajes, ángulos, ofertas, ads, calendario) debe servir para VENDER los productos y servicios de este grupo; no mezcles los de otros grupos.\n` +
        (delGrupo.length ? 'Productos y servicios del grupo:\n' + delGrupo.map((p) => temporadaLineaProducto(p, grupos)).join('\n') : '');
    }
  }
  return null;
}

// El PASO 2B del prompt pide explícitamente no recrear al cliente recurrente desde cero, así que
// siempre se le manda el Perfil de Cliente 366 ya guardado. Los perfiles viven en
// brand-book.audiencias (varios, en orden de prioridad de compra); si la campaña ya tiene un
// producto elegido se usa el perfil cuyo "producto relacionado" coincida, si no hay coincidencia
// (o no hay producto elegido) se usa el primero de la lista.
async function temporadaFormatearClienteRecurrente(clienteId, productoNombre) {
  const perfiles = await builderLeerAudiencias(clienteId).catch(() => []);
  if (!perfiles.length) return 'CLIENTE RECURRENTE (Perfil de Cliente 366): todavía no está guardado -- pregúntale al usuario lo mínimo indispensable antes de seguir.';
  const nombreBuscado = (productoNombre || '').toString().trim().toLowerCase();
  const porProducto = nombreBuscado
    ? perfiles.find((p) => p && p.producto_relacionado && p.producto_relacionado.toString().toLowerCase().includes(nombreBuscado))
    : null;
  const elegido = porProducto || perfiles[0];
  const campos = { nombre: 'Nombre del perfil', descripcion_breve: 'Descripción breve', situacion_compra: 'Situación de compra', problema_resuelve: 'Qué problema resuelve', emocion_impulsa: 'Qué emoción lo impulsa', que_convenceria: 'Qué lo convencería', quien_compra: 'Quién compra', miedo_deseo: 'Miedo/deseo' };
  const lineas = Object.keys(campos).map((k) => (elegido[k] ? `${campos[k]}: ${elegido[k]}` : null)).filter(Boolean);
  if (lineas.length === 0) return 'CLIENTE RECURRENTE (Perfil de Cliente 366): todavía no está guardado -- pregúntale al usuario lo mínimo indispensable antes de seguir.';
  return 'CLIENTE RECURRENTE (Perfil de Cliente 366 ya construido' + (porProducto ? ', elegido por coincidir con el producto de esta campaña' : '') + ' -- nunca lo recrees desde cero):\n' + lineas.join('\n');
}

// Contexto liviano de las demás campañas ya guardadas (nombre/temporada/estado/fechas), para que
// el Jefe no proponga algo que contradiga o duplique exactamente una campaña ya hecha -- nunca el
// detalle completo de cada una (serían demasiados tokens y no aporta para la campaña en curso).
function temporadaFormatearOtrasCampanas(campanas, campanaActualId) {
  const otras = (campanas || []).filter((c) => c && c.id !== campanaActualId);
  if (otras.length === 0) return null;
  const lineas = otras.slice(0, 15).map((c) => {
    const partes = [c.nombre || '(sin nombre)'];
    if (c.temporada) partes.push(c.temporada);
    if (c.estado) partes.push('estado: ' + c.estado);
    if (c.fecha_inicio_activa || c.fecha_fin_activa) partes.push(`activa ${c.fecha_inicio_activa || '?'} a ${c.fecha_fin_activa || '?'}`);
    return '- ' + partes.join(' · ');
  });
  return 'OTRAS CAMPAÑAS DE TEMPORADA DE ESTE NEGOCIO (ya guardadas -- no las repitas ni las contradigas, es solo para que tengas contexto de qué más ha hecho el negocio):\n' + lineas.join('\n');
}

function temporadaFormatearCampana(camp, catalogo, grupos) {
  if (!camp) return 'CAMPAÑA DE TEMPORADA EN CURSO: todavía no hay campaña seleccionada -- si el usuario no ha dicho qué campaña quiere trabajar, pregúntaselo primero.';
  const lineas = [`Nombre de campaña: ${camp.nombre || '(sin nombre todavía)'}`, `Estado: ${camp.estado || 'borrador'}`];
  const prod = temporadaFormatearProducto(camp, catalogo, grupos);
  if (prod) lineas.push(prod);
  if (camp.fecha_inicio_activa || camp.fecha_fin_activa) lineas.push(`Fecha de campaña activa: ${camp.fecha_inicio_activa || '?'} a ${camp.fecha_fin_activa || '?'}`);
  Object.keys(TEMPORADA_CAMPO_LABEL).forEach((campo) => {
    const columnas = TABLAS_TEMPORADA_366[campo];
    const formateado = columnas ? builderFormatearFilasConLabel(camp[campo], columnas) : builderFormatearValorNota(camp[campo]);
    if (formateado) lineas.push(`${TEMPORADA_CAMPO_LABEL[campo]}:\n${formateado}`);
  });
  // Una campaña completa (12 módulos con sus tablas) pasa de 20,000 caracteres: con el límite general de notas (6,000) el Jefe solo veía
  // los primeros módulos y creía que el resto estaba vacío. Aquí se deja pasar todo el Documento.
  return 'CAMPAÑA DE TEMPORADA EN CURSO (esto es lo real, ya guardado por el usuario en el Documento de esta campaña -- tu trabajo es completar lo que falte, no repetir lo que ya está):\n\n' + truncar(lineas.join('\n'), TEMPORADA_CAMPANA_CHAR_LIMIT);
}

const TEMPORADA_INSTRUCCION_EXTRAER = [
  'INSTRUCCIÓN DEL SISTEMA (no es un mensaje del usuario): EXTRAE AHORA, de TODO lo conversado, lo que ya quedó acordado para llenar los cuadros del Documento.',
  'Entrega SOLO bloques 🤖 INICIO / 🤖✅ GUARDAR con los nombres exactos de CAMPOS REALES DEL DOCUMENTO (nombre pelado, tablas fila por fila con "Columna: valor").',
  'Incluye únicamente lo que el usuario ya aceptó o que tú entregaste como definitivo; si hubo varias versiones, la última aceptada. NO inventes ni rellenes lo que no se acordó.',
  'Las fechas de la campaña activa NO van por chat; el producto solo si se acordó por chat al arrancar la campaña (campo "Producto de la campaña"). Sin texto antes, entre ni después de los bloques. Si no hay nada acordado, responde exactamente: SIN_CAMBIOS',
].join(' ');

async function manejarChatTemporada(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
  if (builderRateLimited(ip)) {
    return res.status(429).json({ error: 'Demasiadas solicitudes, espera unos minutos.' });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar ANTHROPIC_API_KEY en el servidor.' });
  }

  const body = req.body || {};
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages || messages.length === 0) {
    return res.status(400).json({ error: 'Falta el historial de la conversación (messages).' });
  }
  const validos = messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim());
  const limpio = validos
    .slice(-BUILDER_MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content }));
  // accion "extraer": la página pide sacar de TODA la conversación lo ya acordado, en bloques 🤖 INICIO/🤖✅ GUARDAR, para
  // llenar los cuadros del Documento (cuando el Jefe no los entregó, o al pulsar "Llenar cuadros con lo platicado").
  const extraer = body.accion === 'extraer';
  if (extraer) {
    const ultimoMsg = limpio[limpio.length - 1];
    if (ultimoMsg && ultimoMsg.role === 'user') {
      ultimoMsg.content += '\n\n' + TEMPORADA_INSTRUCCION_EXTRAER;
    } else {
      limpio.push({ role: 'user', content: TEMPORADA_INSTRUCCION_EXTRAER });
    }
  }
  if (limpio.length === 0 || limpio[limpio.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'El último mensaje debe ser del usuario.' });
  }

  const imagenes = Array.isArray(body.imagenes) ? body.imagenes.filter((img) => img && img.mediaType && img.data).slice(0, 6) : [];
  const txtConversacion = typeof body.txtConversacion === 'string' ? body.txtConversacion : '';
  if (imagenes.length || txtConversacion.trim()) {
    const ultimo = limpio[limpio.length - 1];
    const partes = imagenes.map((img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } }));
    let texto = ultimo.content;
    if (txtConversacion.trim()) {
      texto += '\n\n--- Conversación(es) o notas adjuntas por el usuario ---\n' + truncar(txtConversacion.trim(), 90000);
    }
    partes.push({ type: 'text', text: texto });
    ultimo.content = partes;
  }

  try {
    const campanas = (await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null)) || [];
    const campanaId = (body.campanaId || '').toString();
    const campanaGuardada = campanaId ? campanas.find((c) => c && c.id === campanaId) : null;
    // El navegador manda el producto/grupo vigente (puede que aún no se haya guardado en storage);
    // si viene, manda sobre lo guardado.
    const campana = campanaGuardada ? { ...campanaGuardada } : null;
    if (campana) {
      ['producto_origen', 'producto_id', 'producto_nombre', 'grupo_id'].forEach((k) => {
        if (typeof body[k] === 'string') campana[k] = body[k];
      });
    }
    const [catalogoBase, gruposNegocio, ofertas366] = await Promise.all([
      leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
      leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
      leerJSON(`${clienteId}:brand-book.366-producto`).catch(() => null),
    ]);
    // Catálogo del ADN + ofertas de Producto 366 que no estén en él (id '366-<slug>', como en la pastilla de foco).
    const catalogoProd = Array.isArray(catalogoBase) ? catalogoBase.slice() : [];
    (ofertas366 && Array.isArray(ofertas366.lista) ? ofertas366.lista : []).forEach((o) => {
      const nombre = ((o && o.nombre) || '').toString().trim();
      if (!nombre || catalogoProd.some((p) => p && p.nombre && p.nombre.toString().trim().toLowerCase() === nombre.toLowerCase())) return;
      const slug = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const notas = [o.que_vendemos, o.oferta_irresistible && `Oferta irresistible: ${o.oferta_irresistible}`].filter(Boolean).join(' | ');
      catalogoProd.push({ id: '366-' + slug, nombre, tipo: 'Oferta 366', grupo_id: o.grupo_id || '', notas: truncar(notas, 700) });
    });
    const productoDeCatalogo = campana && campana.producto_id && Array.isArray(catalogoProd)
      ? catalogoProd.find((p) => p && p.id === campana.producto_id) : null;
    if (campana && productoDeCatalogo && productoDeCatalogo.nombre) campana.producto_nombre = productoDeCatalogo.nombre;

    // clienteRecurrente se manda siempre (no solo para un modulo puntual): el chat único ahora
    // cubre Producto/Perfil de Cliente/Comunicación dentro de la misma conversación (PASO 2A/2B/2C
    // de system-prompt-temporada.md), y el PASO 2B lo necesita.
    const [contextoNegocio, notasEvergreen, clienteRecurrente] = await Promise.all([
      builderConstruirContextoNegocio(clienteId),
      builderFormatearNotasGuardadas(clienteId),
      temporadaFormatearClienteRecurrente(clienteId, campana && (campana.producto_nombre || campana.producto_nuevo)),
    ]);
    // Sin esto el modelo no tiene forma de saber qué día es "hoy" de verdad -- puede proponer
    // fechas ya pasadas o no notar que una fecha crítica ya venció sin que se haya ejecutado esa
    // fase. Se manda como fecha real del servidor, no la que diga el navegador del usuario.
    const hoyISO = new Date().toISOString().slice(0, 10);
    const fechaHoyContexto = `FECHA DE HOY: ${hoyISO} (fecha real, no la calcules ni la asumas de otra forma). Usa esto como referencia para TODAS las fechas: si vas a proponer o calcular una fecha, nunca propongas una que ya sea anterior a hoy. Si alguna fecha ya guardada en CAMPAÑA DE TEMPORADA EN CURSO (fecha de campaña activa, del calendario final, de precampaña, etc.) ya pasó y no hay indicio de que esa fase ya se ejecutó, dilo explícito ANTES de seguir (ej. "la fecha de precampaña que tenías ya pasó, ¿quieres recalcular las fechas o ya arrancaste?") en vez de asumir que sigue vigente o de ignorarlo.`;
    const partesContexto = [fechaHoyContexto, contextoNegocio, notasEvergreen];
    if (clienteRecurrente) partesContexto.push(clienteRecurrente);
    const otrasCampanas = temporadaFormatearOtrasCampanas(campanas, campanaId);
    if (otrasCampanas) partesContexto.push(otrasCampanas);
    // La campaña en curso se edita durante el chat: va al final, fuera de la caché.
    const system = systemConCache(cargarPromptTemporada(), partesContexto.join('\n\n'), temporadaFormatearCampana(campana, catalogoProd, gruposNegocio) + (typeof body.estadoDocumento === 'string' && body.estadoDocumento.trim() ? '\n\nESTADO REAL DE LLENADO DEL DOCUMENTO (lo calcula la página, es la verdad; si un módulo dice INCOMPLETO la campaña NO está completa):\n' + body.estadoDocumento.trim().slice(0, 3000) : ''));
    const conAdjuntos = imagenes.length > 0 || !!txtConversacion.trim();

    const { ok, status, data } = await llamarClaude(system, {
      model: 'claude-sonnet-4-6',
      max_tokens: extraer ? 8000 : 3200,
      system,
      messages: historialConCache(limpio, { noReutilizable: conAdjuntos || extraer, total: validos.length, max: BUILDER_MAX_MESSAGES }),
    });
    if (!ok) {
      return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
    }

    const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    if (!text) {
      return res.status(502).json({ error: 'Respuesta vacía del modelo.' });
    }
    await registrarUsoTokens(clienteId, 'consultor-temporada-chat', data.usage);
    return res.status(200).json({
      text,
      usage: camposUso(data.usage),
    });
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
}

// =============================================================================================
// handler -- messages con agente:'temporada' va a Jefe de Temporada, cualquier otro con
// messages va al chat guiado de Jefe 366.
// =============================================================================================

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

  const body = req.body || {};
  if (Array.isArray(body.messages)) {
    if (body.agente === 'temporada') return manejarChatTemporada(req, res);
    return manejarChatGuiado(req, res);
  }
  return res.status(400).json({ error: 'Falta el historial de la conversación (messages).' });
};
