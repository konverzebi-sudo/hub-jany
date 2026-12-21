// Endpoint server-side para el Jefe de Anuncios y Campañas de Paga -- consolida en UN solo
// archivo (por el límite de 12 Serverless Functions del plan Hobby de Vercel) los 2 modos que
// antes vivían en api/generar-ideas-anuncios.js y api/generar-detalle-anuncio.js. Cada modo
// conserva exactamente su lógica y forma de respuesta original -- esto es solo reempaquetado,
// no cambia comportamiento.
//
// body.modo === 'ideas'   -> genera ideas LIGERAS (titulo+hook+porque) por etapa -- cantidad por
//                            etapa configurable (1-3) y opcionalmente scoped a un solo ángulo.
// body.modo === 'detalle' -> desarrolla el detalle completo de un lote de ideas ya aprobadas.
//
// Multi-tenant, sin datos hardcoded de ninguna marca -- ver prompts/system-prompt-ideas-anuncios.md
// y prompts/system-prompt-detalle-anuncio.md.

const fs = require('fs');
const path = require('path');
const { sql } = require('@vercel/postgres');
const { sumarAlMes } = require('./_lib/uso-mensual');
const { revisar: revisarSaldo, cobrar: cobrarSaldo } = require('./_lib/saldo');
const { systemConCache, historialConCache, camposUso } = require('./_lib/cache-claude');
const { formatearCampanaSeleccionada, contextoCampanaModo } = require('./_lib/campana-temporada');

const DEFAULT_CLIENTE = 'jefeshub';
const PROMPT_PATH_IDEAS = path.join(__dirname, '..', 'prompts', 'system-prompt-ideas-anuncios.md');
const PROMPT_PATH_DETALLE = path.join(__dirname, '..', 'prompts', 'system-prompt-detalle-anuncio.md');
const PROMPT_PATH_TARGETING = path.join(__dirname, '..', 'prompts', 'system-prompt-targeting-anuncios.md');
const PROMPT_PATH_CAMPOS_META = path.join(__dirname, '..', 'prompts', 'system-prompt-campos-meta.md');
const PROMPT_PATH_CHAT = path.join(__dirname, '..', 'prompts', 'system-prompt-chat-anuncios.md');
const PROMPT_PATH_PIEZA = path.join(__dirname, '..', 'prompts', 'system-prompt-pieza-anuncio.md');
const PROMPT_PATH_ESTILO = path.join(__dirname, '..', 'prompts', 'system-prompt-estilo-referencia.md');
const CHAT_MAX_MESSAGES = 16;
// 10000 se quedaba corto para negocios con ADN/audiencias/catálogo detallados (ej. Rancho Seco,
// donde solo el bloque de Audiencias ya mide ~55000 caracteres y las 4 Notas 366 ~85000): el
// corte caía a mitad de "CONTEXTO DEL NEGOCIO", tumbando por completo Redes/Contacto, Identidad
// Visual, y casi todo el CONTEXTO 366 (ángulos, frases maestras, perfil de cliente) -- el contexto
// más importante de este Jefe. Medido con modo debug_contexto: el total real de todos los bloques
// juntos ronda los 150000 caracteres para un cliente con ADN completo. Claude Sonnet soporta un
// contexto enorme (~150k caracteres son ~35-40k tokens, nada comparado a su ventana de 200k
// tokens) -- se sube el límite para que quepa todo con margen, en vez de truncar contenido real.
const CONTEXT_CHAR_LIMIT = 200000;
const MAX_IDEAS_POR_LOTE = 9;
const MAX_CAMPOS_META_POR_LOTE = 12;
const FORMATOS_VALIDOS = ['reel', 'imagen estática', 'carrusel'];
const ETAPAS = ['adquisicion', 'consideracion', 'conversion'];
// Tipos de imagen que acepta la API de Claude -- el cliente ya normaliza todo a JPEG antes de
// mandarlo, pero se valida por si acaso.
const MEDIA_TYPES_IMAGEN_VALIDOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
// Base64 crudo tal cual llega en el body -- limita el tamaño para no pegarle al límite de payload
// de la función serverless (el cliente ya comprime la imagen antes de mandarla).
const MAX_IMAGEN_BASE64_CHARS = 6 * 1024 * 1024;
const MAX_CUADROS_ESTILO = 24;
// Lista fija de botones de CTA que existen de verdad en Meta Ads Manager -- nunca se le pide al
// modelo que invente uno nuevo, solo que elija de esta lista.
const CTA_OPTIONS = ['Enviar mensaje', 'Más información', 'Comprar ahora', 'Reservar', 'Solicitar hora', 'Registrarte', 'Contactarnos', 'Llamar ahora', 'Obtener oferta', 'Suscribirse'];
// Link de destino real según el botón: los botones de mensaje llevan al WhatsApp; los demás, a la página (landing) del ecosistema.
function linkHttpsWeb(v) { v = (v || '').toString().trim(); return v ? (/^https?:\/\//i.test(v) ? v : 'https://' + v) : ''; }
function linkSegunCta(cta, linkWa, linkWeb) {
  const esMensaje = /mensaje|whatsapp|messenger|contact|llam/i.test((cta || '').toString());
  return esMensaje ? (linkWa || linkWeb || '') : (linkWeb || linkWa || '');
}
function validarCta(valor) {
  const encontrado = CTA_OPTIONS.find((c) => c.toLowerCase() === (valor || '').toString().trim().toLowerCase());
  return encontrado || '';
}

// Reglas de calidad compartidas (texto que suena a persona, carruseles virales, imágenes de nivel):
// se agregan a los prompts que escriben copy o describen piezas.
const PROMPT_PATH_REGLAS = path.join(__dirname, '..', 'prompts', 'reglas-calidad-contenido.md');
const PROMPTS_CON_REGLAS = [PROMPT_PATH_DETALLE, PROMPT_PATH_PIEZA, PROMPT_PATH_CHAT];

const promptCache = {};
function cargarPrompt(rutaAbsoluta) {
  if (promptCache[rutaAbsoluta]) return promptCache[rutaAbsoluta];
  let texto = fs.readFileSync(rutaAbsoluta, 'utf-8');
  if (PROMPTS_CON_REGLAS.includes(rutaAbsoluta)) texto += `\n\n${fs.readFileSync(PROMPT_PATH_REGLAS, 'utf-8')}`;
  promptCache[rutaAbsoluta] = texto;
  return promptCache[rutaAbsoluta];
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

// ---------- formateo del CONTEXTO DEL NEGOCIO (compartido por ambos modos) ----------

function formatearIdentidad(d) {
  if (!d) return null;
  const lineas = [];
  if (d.nombre) lineas.push(`Nombre: ${d.nombre}`);
  if (d.giro_categoria || d.giro_texto) lineas.push(`Giro: ${d.giro_texto || d.giro_categoria}`);
  if (d.producto_estrella) lineas.push(`Producto estrella: ${d.producto_estrella}`);
  if (lineas.length === 0) return null;
  return 'IDENTIDAD DEL NEGOCIO:\n' + lineas.join('\n');
}

const { descripcionLetras, reglasEstilo } = require('./_lib/marca-estilo');

// Datos reales del paso "Logo y Colores" del ADN (brand-book.visual) -- sin esto los prompts de
// imagen/video salen genéricos (sin colores ni tipografía de la marca) e incluso inventan un logo
// que no existe. Nunca se inventa un color o fuente que no venga aquí.
function formatearVisual(d) {
  if (!d) return null;
  const lineas = [];
  if (Array.isArray(d.paleta) && d.paleta.length) {
    lineas.push(`Paleta de colores real de la marca (usa EXACTAMENTE estos colores en prompt_imagen y prompt_video, no inventes otros): ${d.paleta.join(', ')}`);
  }
  const letras = descripcionLetras(d); if (letras) lineas.push(letras);
  const reglas = reglasEstilo(d); if (reglas) lineas.push(reglas);
  if (d.logo) {
    lineas.push('La marca YA tiene un logo real definido -- en prompt_imagen y prompt_video nunca describas ni inventes un logo, símbolo o ícono de marca nuevo; en vez de eso, si el anuncio lo pide, indica dejar un espacio limpio para pegar el logo real después.');
  }
  if (lineas.length === 0) return null;
  return 'IDENTIDAD VISUAL DE LA MARCA:\n' + lineas.join('\n');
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

// Mismos datos que guarda ADN > Redes (brand-book.redes): uno o varios mensajes de WhatsApp ya
// armados con wa.me (o su link corto si el usuario lo pegó), handles de redes sociales ya
// convertidos a link, y dirección/link de Google Maps si el negocio tiene ubicación física. Si hay
// varios mensajes de WhatsApp, cada uno trae su etiqueta (ej. "Agendar cita") -- usa el que mejor
// encaje con el objetivo de este anuncio. Se usan tal cual en los CTA -- nunca se inventa un dato
// si esto viene vacío (mismo patrón que api/generar-guion-organico.js).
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
  return 'CONTACTO Y REDES (datos reales -- úsalos tal cual en CTAs que piden mensaje, llamada o visita, nunca inventes un link, número o dirección si no aparece aquí):\n' + lineas.map((l) => '  ' + l).join('\n');
}

// Perfiles de cliente: misma llave que usa Jefe 366 para su "Perfil de Cliente" en pestañas
// (brand-book.audiencias, {lista:[...]}) -- una sola fuente de verdad, se edita solo en Jefe 366,
// el ADN la muestra de solo lectura. El orden de la lista es la prioridad de compra: el primero
// es el más probable comprador cuando no hay un producto específico en juego.
async function leerAudiencias(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.audiencias`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  const viejo = await leerJSON(`${clienteId}:brand-book.audiencia`).catch(() => null);
  if (Array.isArray(viejo) && viejo.length) return viejo;
  if (viejo && viejo.descripcion_clientes) return [{ nombre: 'Perfil Principal', quien_compra: viejo.descripcion_clientes }];
  // Último recurso: el perfil plano que guardaba Jefe 366 antes de tener varios perfiles (o su
  // nombre aún más viejo) -- se muestra como perfil único hasta que el cliente visite Jefe 366
  // y complete la migración a brand-book.audiencias.
  const perfil366 = (await leerJSON(`${clienteId}:brand-book.366-perfil-cliente`).catch(() => null))
    || (await leerJSON(`${clienteId}:brand-book.evergreen-perfil-cliente`).catch(() => null));
  if (perfil366 && Object.keys(perfil366).length) return [Object.assign({ nombre: 'Perfil Principal' }, perfil366)];
  return [];
}

function formatearAudiencias(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((a) => a && (a.nombre || a.ocupacion || a.descripcion_breve))
    .map((a, i) => {
      const l = [`Perfil ${i + 1}${a.nombre ? ': ' + a.nombre : ''} (prioridad de compra ${i + 1} de ${items.length})`];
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
      Object.entries(TABLAS_AUDIENCIAS_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = formatearFilasConLabel(a[campo], columnas);
        if (f) l.push(`  ${nombreGuardar}:\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'PERFILES DE CLIENTE (de Jefe 366, ordenados de mayor a menor probabilidad de compra -- si el producto/ángulo que estás trabajando coincide con el "producto relacionado" de un perfil, prioriza ese perfil; si no hay coincidencia o no hay producto específico, usa el primero de la lista):\n' + bloques.join('\n\n');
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
    if (p.precio) partes.push(`precio: ${p.precio}`);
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

// Columnas EXACTAS (deben calzar con CAMPO_LOOKUP/TABLA_CONFIGS de consultor-366.html) para las
// tablas de las 4 secciones de Notas 366 -- sin esto, formatearValorNota mostraría las claves
// internas del objeto (ej. "mes", "titulo") en vez de los nombres de columna reales.
function formatearFilasConLabel(filas, columnas) {
  if (!Array.isArray(filas)) return '';
  const vivas = filas.filter((f) => f && columnas.some((c) => (f[c.key] || '').toString().trim()));
  if (vivas.length === 0) return '';
  return vivas
    .map((f) => columnas.map((c) => `${c.label}: ${(f[c.key] || '').toString().trim()}`).filter((s) => !s.endsWith(': ')).join(' | '))
    .map((l) => '  - ' + l)
    .join('\n');
}

const TABLAS_AUDIENCIAS_366 = {
  caracteristicas: { nombreGuardar: 'Características clave', columnas: [{ key: 'caracteristica', label: 'Característica' }, { key: 'importa', label: 'Por qué importa para venderle' }] },
  dolores: { nombreGuardar: 'Dolores (visibles y ocultos)', columnas: [{ key: 'visible', label: 'Visible' }, { key: 'oculto', label: 'Oculto' }] },
  miedos: { nombreGuardar: 'Miedos', columnas: [{ key: 'miedo', label: 'Miedo' }, { key: 'frena', label: 'Cómo puede frenar la compra' }] },
  deseos: { nombreGuardar: 'Deseos (visibles y secretos)', columnas: [{ key: 'visible', label: 'Visible' }, { key: 'secreto', label: 'Secreto' }] },
  objeciones: { nombreGuardar: 'Objeciones', columnas: [{ key: 'tipo', label: 'Tipo' }, { key: 'objecion', label: 'Objeción' }, { key: 'porque', label: 'Por qué la tiene' }, { key: 'resuelve', label: 'Cómo podemos resolverla' }] },
  frases_reales: { nombreGuardar: 'Frases reales del cliente', columnas: [{ key: 'frase', label: 'Frase real' }, { key: 'revela', label: 'Qué revela' }, { key: 'respuesta', label: 'Respuesta estratégica' }, { key: 'tono', label: 'Tono recomendado' }] },
};

const TABLAS_PRODUCTO_366 = {
  pilar_deseo: { nombreGuardar: '🔥 Deseo', columnas: [{ key: 'pregunta', label: '¿Qué desea lograr / sentir?' }, { key: 'resolucion', label: '¿Cómo lo resolvemos con nuestra oferta?' }] },
  pilar_confianza: { nombreGuardar: '🟢 Confianza', columnas: [{ key: 'pregunta', label: '¿Qué duda / miedo tiene?' }, { key: 'resolucion', label: '¿Cómo lo resolvemos dentro de la oferta?' }] },
  pilar_facilidad: { nombreGuardar: '🔵 Facilidad', columnas: [{ key: 'pregunta', label: '¿Qué frena la compra?' }, { key: 'resolucion', label: '¿Cómo hacemos más fácil que compre hoy?' }] },
  frases_enfatizar: { nombreGuardar: 'Frases que debo enfatizar al vender', columnas: [{ key: 'frase', label: 'Frase real' }, { key: 'revela', label: 'Qué revela' }] },
  frases_evitar: { nombreGuardar: 'Frases que debo evitar al vender', columnas: [{ key: 'frase', label: 'Frase real' }, { key: 'revela', label: 'Qué revela' }] },
  sistema_productos: { nombreGuardar: 'Sistema de Productos 366', columnas: [{ key: 'tipo', label: 'Tipo' }, { key: 'producto', label: 'Producto' }, { key: 'incluye', label: 'Qué incluye' }, { key: 'precio', label: 'Precio' }, { key: 'porque_funciona', label: 'Por qué funciona' }, { key: 'dato_estrategico', label: 'Dato estratégico' }] },
};

const TABLAS_COMUNICACION_366 = {
  frases_maestras: { nombreGuardar: 'Frases maestras', columnas: [{ key: 'frase', label: 'Frase' }, { key: 'activa', label: 'Qué activa en el cliente' }, { key: 'donde', label: 'Dónde usarla' }] },
  frases_objeciones: { nombreGuardar: 'Frases para objeciones', columnas: [{ key: 'objecion', label: 'Objeción' }, { key: 'frase', label: 'Frase para responderla' }] },
  frases_conexion: { nombreGuardar: 'Frases para conectar la oferta al resultado emocional', columnas: [{ key: 'frase', label: 'Frase' }, { key: 'resultado', label: 'Resultado emocional que busca el cliente' }] },
  angulos_evergreen: { nombreGuardar: 'Ángulos 366', columnas: [{ key: 'angulo', label: 'Ángulo' }, { key: 'accion', label: 'Acción' }, { key: 'emocion', label: 'Qué emoción activa' }, { key: 'conecta', label: 'Cómo conecta con la venta' }, { key: 'ejemplo', label: 'Ejemplo de mensaje' }] },
};

const TABLAS_SISTEMA_366 = {
  plan_implementacion: { nombreGuardar: 'Plan de Implementación', columnas: [{ key: 'plazo', label: 'Plazo' }, { key: 'cuando', label: 'Semana / Mes' }, { key: 'fecha', label: 'Fecha objetivo' }, { key: 'que_se_implementa', label: 'Qué se implementa' }, { key: 'estado', label: 'Estado' }] },
  secuencia_seguimiento: { nombreGuardar: 'Secuencia de Seguimiento', columnas: [{ key: 'mes', label: 'Día' }, { key: 'titulo', label: 'Título del ciclo' }, { key: 'mensaje', label: 'Mensaje / contenido' }] },
  oportunidades_iniciales: { nombreGuardar: 'Oportunidades iniciales', columnas: [{ key: 'oportunidad', label: 'Oportunidad' }, { key: 'como', label: 'Por qué / cómo aprovecharla' }] },
};

// ---------- CONTEXTO 366: las Notas guardadas por el Jefe 366 (Producto, Sistema, Comunicación)
// ---------- Producto 366, Sistema 366 y Comunicación 366 funcionan todos con pestañas (varias
// ofertas/sistemas/comunicaciones posibles) -- cada uno con su propio leer+formatear dedicado más
// abajo, mismo patrón que formatearAudiencias para Perfil de Cliente (que vive en
// brand-book.audiencias, compartido con el ADN, no lo dupliques agregándolo aquí).

function formatearValorNota(valor) {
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
async function leerSistemas366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-sistema`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Sistema Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-sistema`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Sistema Principal' }, viejo)];
  return [];
}

function formatearSistemas366(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.contexto_general || (p.customer_journey && Object.keys(p.customer_journey).length)))
    .map((p, i) => {
      const l = [`Sistema ${i + 1}${p.nombre ? ': ' + p.nombre : ''}`];
      if (p.contexto_general) l.push(`  Contexto general: ${p.contexto_general}`);
      const cj = formatearValorNota(p.customer_journey);
      if (cj) l.push(`  Tu Sistema 366 (qué hacemos por etapa):\n${cj}`);
      Object.entries(TABLAS_SISTEMA_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = formatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar}:\n${f}`);
      });
      if (p.info_faltante) l.push(`  Información faltante: ${p.info_faltante}`);
      if (p.reglas_equipo_ia) l.push(`  Reglas para el Equipo de Marketing IA: ${p.reglas_equipo_ia}`);
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'SISTEMA 366 (puede haber varios sistemas guardados):\n' + bloques.join('\n\n');
}

async function leerComunicaciones366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-comunicacion`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Comunicación Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-comunicacion`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Comunicación Principal' }, viejo)];
  return [];
}

// Arma un link de wa.me a mano (mismo mecanismo que ADN > Redes y Canales): nunca genera un link
// corto real, eso lo hace la usuaria en crear.wa.link y lo pega en whatsapp_link_corto.
function construirLinkWa(numero, mensaje) {
  if (!numero) return '';
  const num = numero.toString().replace(/[^\d+]/g, '');
  const base = `https://wa.me/${num}`;
  return mensaje ? base + '?text=' + encodeURIComponent(mensaje) : base;
}

function formatearComunicaciones366(items, numeroWhatsappGeneral) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.posicionamiento))
    .map((p, i) => {
      const l = [`Comunicación ${i + 1}${p.nombre ? ': ' + p.nombre : ''}`];
      if (p.posicionamiento) l.push(`  Posicionamiento: ${p.posicionamiento}`);
      if (p.diferenciador) l.push(`  Diferenciador principal: ${p.diferenciador}`);
      if (p.que_no_es) l.push(`  Qué NO es la oferta: ${p.que_no_es}`);
      if (p.resultado_entender) l.push(`  Resultado que el cliente debe entender: ${p.resultado_entender}`);
      if (p.por_que_elegirnos) l.push(`  Por qué elegirnos: ${p.por_que_elegirnos}`);
      if (p.mensaje_whatsapp && p.mensaje_whatsapp.toString().trim()) {
        const numero = (p.numero_whatsapp && p.numero_whatsapp.toString().trim()) || numeroWhatsappGeneral || '';
        const link = (p.whatsapp_link_corto && p.whatsapp_link_corto.toString().trim()) || construirLinkWa(numero, p.mensaje_whatsapp.toString().trim());
        if (link) l.push(`  WhatsApp de contacto para esta comunicación: ${link}`);
      }
      Object.entries(TABLAS_COMUNICACION_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = formatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar}:\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'COMUNICACIÓN 366 (puede haber varias guardadas):\n' + bloques.join('\n\n');
}

// Resuelve el link que va en el CTA de la campaña: prioriza el mensaje/número propio de la
// Comunicación 366 del grupo de negocio de este anuncio (ej. "Torneo" con su propio número si lo
// tiene guardado); si esa comunicación no tiene mensaje propio, cae al mensaje general de
// WhatsApp de ADN > Redes y Canales. Se arma en código -- nunca se le pide al modelo que
// reproduzca un link, para que no lo trunque ni invente uno.
function resolverLinkContacto(grupoId, comunicaciones, redes) {
  const numeroGeneral = (redes && redes.whatsapp && redes.whatsapp.numero) ? redes.whatsapp.numero.toString().trim() : '';
  const lista = Array.isArray(comunicaciones) ? comunicaciones : [];
  const delGrupo = grupoId ? lista.filter((c) => c && c.grupo_id === grupoId) : [];
  const conMensaje = [...delGrupo, ...lista].find((c) => c && c.mensaje_whatsapp && c.mensaje_whatsapp.toString().trim());
  if (conMensaje) {
    const numero = (conMensaje.numero_whatsapp && conMensaje.numero_whatsapp.toString().trim()) || numeroGeneral;
    if (numero) {
      const link = (conMensaje.whatsapp_link_corto && conMensaje.whatsapp_link_corto.toString().trim())
        || construirLinkWa(numero, conMensaje.mensaje_whatsapp.toString().trim());
      if (link) return link;
    }
  }
  const wa = redes && redes.whatsapp;
  if (wa && numeroGeneral) {
    if (Array.isArray(wa.ctas) && wa.ctas.length) {
      const cta = wa.ctas[0];
      return cta.shortLink || cta.link || construirLinkWa(numeroGeneral, cta.mensaje || '');
    }
    return wa.link || construirLinkWa(numeroGeneral, '');
  }
  return '';
}

// Producto 366 también funciona con pestañas (varias ofertas) -- misma migración de 3 niveles
// que leerAudiencias: {lista:[...]} nuevo -> objeto plano 366-producto viejo -> evergreen-producto.
async function leerProductos366(clienteId) {
  const nuevo = await leerJSON(`${clienteId}:brand-book.366-producto`).catch(() => null);
  if (nuevo && Array.isArray(nuevo.lista) && nuevo.lista.length) return nuevo.lista;
  if (nuevo && Object.keys(nuevo).length) return [Object.assign({ nombre: 'Producto Principal' }, nuevo)];
  const viejo = await leerJSON(`${clienteId}:brand-book.evergreen-producto`).catch(() => null);
  if (viejo && Object.keys(viejo).length) return [Object.assign({ nombre: 'Producto Principal' }, viejo)];
  return [];
}

function formatearProductos366(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const bloques = items
    .filter((p) => p && (p.nombre || p.que_vendemos))
    .map((p, i) => {
      const l = [`Oferta ${i + 1}${p.nombre ? ': ' + p.nombre : ''}`];
      if (p.que_vendemos) l.push(`  Qué vendemos: ${p.que_vendemos}`);
      if (p.por_que_potencial) l.push(`  Por qué tiene potencial 366: ${p.por_que_potencial}`);
      if (p.oferta_irresistible) l.push(`  Oferta Irresistible 366: ${p.oferta_irresistible}`);
      if (p.insight_estrategico) l.push(`  Insight estratégico: ${p.insight_estrategico}`);
      Object.entries(TABLAS_PRODUCTO_366).forEach(([campo, { nombreGuardar, columnas }]) => {
        const f = formatearFilasConLabel(p[campo], columnas);
        if (f) l.push(`  ${nombreGuardar}:\n${f}`);
      });
      return l.join('\n');
    });
  if (bloques.length === 0) return null;
  return 'PRODUCTO 366 (puede haber varias ofertas guardadas):\n' + bloques.join('\n\n');
}

async function construirContexto366Notas(clienteId, numeroWhatsappGeneral) {
  const [productos, sistemas, comunicaciones] = await Promise.all([
    leerProductos366(clienteId).catch(() => []),
    leerSistemas366(clienteId).catch(() => []),
    leerComunicaciones366(clienteId).catch(() => []),
  ]);
  const bloques = [];
  const productosBloque = formatearProductos366(productos);
  if (productosBloque) bloques.push(productosBloque);
  const sistemasBloque = formatearSistemas366(sistemas);
  if (sistemasBloque) bloques.push(sistemasBloque);
  const comunicacionesBloque = formatearComunicaciones366(comunicaciones, numeroWhatsappGeneral);
  if (comunicacionesBloque) bloques.push(comunicacionesBloque);

  return { texto: bloques.length ? bloques.join('\n\n') : null, comunicaciones };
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

function formatearProducto(items, productoId, etiqueta) {
  if (!productoId || !Array.isArray(items)) return null;
  const p = items.find((it) => it && it.id === productoId);
  if (!p) return null;
  const partes = [p.nombre];
  if (p.tipo) partes.push(p.tipo);
  if (p.precio) partes.push(`precio: ${p.precio}`);
  if (p.notas) partes.push(`notas: ${p.notas}`);
  return `PRODUCTO ESPECÍFICO A ENFOCAR (${etiqueta}). Todo lo que generes debe servir para VENDER este producto o servicio (su precio, a quién le sirve, qué problema resuelve); no mezcles otros productos del catálogo:\n- ` + partes.join(' · ');
}

// Campaña de Jefe de Temporada del producto en foco (la más reciente): los anuncios nacen ya alineados a su oferta,
// fechas, ángulos y frases, sin volver a explicarlos. Sin campaña para ese producto, devuelve el bloque tal cual.
async function conCampanaTemporada(clienteId, productoId, bloque, campanaId) {
  // Con una campaña elegida en la pastilla: estrategia completa + guía paso a paso (modo campaña).
  if (campanaId) {
    const modo = await contextoCampanaModo(leerJSON, clienteId, campanaId, 'anuncios').catch(() => null);
    if (modo) return bloque ? bloque + '\n\n' + modo : modo;
  }
  if (!productoId) return bloque;
  const campanas = await leerJSON(`${clienteId}:temporada-campanas`).catch(() => null);
  const delProducto = (Array.isArray(campanas) ? campanas : []).filter((c) => c && c.producto_id === productoId);
  if (!delProducto.length) return bloque;
  const clave = (c) => String(c.fecha_fin_activa || c.fecha_inicio_activa || '');
  const camp = delProducto.slice().sort((a, b) => clave(b).localeCompare(clave(a)))[0];
  const texto = formatearCampanaSeleccionada(camp);
  if (!texto) return bloque;
  const extra = 'CAMPAÑA DE TEMPORADA DE ESTE PRODUCTO (úsala si el anuncio es de esa temporada; respeta su oferta, fechas, ángulos y frases):\n' + truncar(texto, 3500);
  return bloque ? bloque + '\n\n' + extra : extra;
}

// Datos del producto que se venía trabajando en Jefe 366 (llegan en modo guiado, aunque el producto
// no esté en el catálogo del ADN). Texto plano ya armado por el cliente; solo se limita el largo.
function formatearProductoTexto(body, etiqueta) {
  const t = ((body && body.producto_texto) || '').toString().trim().slice(0, 1800);
  return t ? `PRODUCTO QUE SE ESTÁ TRABAJANDO EN JEFE 366 (${etiqueta}; usa estos datos tal cual, no inventes otros):\n` + t : null;
}

// Retroalimentación que el usuario dejó escrita en tarjetas ya guardadas (campo "retroalimentacion"
// en {cliente}:agente-anuncios) -- son correcciones puntuales sobre piezas concretas (no datos de
// marca permanentes, esos van en el ADN/366), así que se inyectan como señales a corregir en
// las próximas generaciones. Se toman las más recientes primero (las tarjetas se guardan con
// unshift) y se limita la cantidad para no inflar el contexto sin control.
const MAX_RETROALIMENTACION = 12;

async function formatearRetroalimentacion(clienteId) {
  const cards = await leerJSON(`${clienteId}:agente-anuncios`).catch(() => null);
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const conNota = cards
    .filter((c) => c && c.retroalimentacion && c.retroalimentacion.toString().trim())
    .slice(0, MAX_RETROALIMENTACION);
  if (conNota.length === 0) return null;
  const lineas = conNota.map((c) => `- Sobre "${c.titulo || '(sin título)'}": ${c.retroalimentacion.toString().trim()}`);
  return 'RETROALIMENTACIÓN PREVIA DEL USUARIO (correcciones puntuales sobre campañas ya generadas -- aplícalas en esta generación, no repitas el mismo error):\n' + lineas.join('\n');
}

async function formatearConversacion366NoGuardada(clienteId) {
  const mensajes = (await leerJSON(`${clienteId}:366-builder-conversacion`).catch(() => null))
    || (await leerJSON(`${clienteId}:evergreen-builder-conversacion`).catch(() => null));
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

// Slug del nombre de una oferta de Producto 366 (igual al que arma la pastilla de foco en el navegador).
function slugOferta366(nombre) {
  return (nombre || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function construirContexto(clienteId, grupoId) {
  const [identidad, tono, audiencia, catalogo, grupos, contexto366, radarHistorial, radarEstilo, conversacionReciente, bloqueRetroalimentacion, bancoConversaciones, redes, visual, ofertas366, ecoWeb] = await Promise.all([
    leerJSON(`${clienteId}:brand-book.identidad`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.tono`).catch(() => null),
    leerAudiencias(clienteId).catch(() => []),
    leerJSON(`${clienteId}:catalogo-productos`).catch(() => null),
    leerJSON(`${clienteId}:grupos-negocio`).catch(() => null),
    construirContexto366Notas(clienteId).catch(() => ({ texto: null, comunicaciones: [] })),
    leerJSON(`${clienteId}:radar-historial`).catch(() => null),
    leerJSON(`${clienteId}:radar-estilo`).catch(() => null),
    formatearConversacion366NoGuardada(clienteId).catch(() => null),
    formatearRetroalimentacion(clienteId).catch(() => null),
    formatearBancoConversacionesWhatsApp(clienteId).catch(() => null),
    leerJSON(`${clienteId}:brand-book.redes`).catch(() => null),
    leerJSON(`${clienteId}:brand-book.visual`).catch(() => null),
    leerProductos366(clienteId).catch(() => []),
    leerJSON(`${clienteId}:brand-book.ecosistema-web`).catch(() => null),
  ]);

  const bloque366 = contexto366 ? contexto366.texto : null;
  const linkContactoWa = resolverLinkContacto(grupoId, contexto366 ? contexto366.comunicaciones : [], redes);
  const linkWeb = linkHttpsWeb(ecoWeb && (ecoWeb.landing || ecoWeb.producto));
  const linkContacto = linkContactoWa;

  const bloquesNegocio = [
    formatearIdentidad(identidad),
    formatearTono(tono),
    formatearAudiencias(audiencia),
    formatearCatalogo(catalogo, grupos, grupoId),
    formatearRedes(redes),
    formatearVisual(visual),
  ].filter(Boolean);

  const bloqueRadar = formatearRadar(radarHistorial, radarEstilo, 'anuncios');

  const partes = [];
  partes.push(bloquesNegocio.length
    ? 'CONTEXTO DEL NEGOCIO:\n\n' + bloquesNegocio.join('\n\n')
    : 'CONTEXTO DEL NEGOCIO: todavía no hay datos guardados en el ADN de esta marca.');
  partes.push(bloque366
    ? 'CONTEXTO 366 (las 4 Notas ya guardadas por el Jefe 366 — Producto, Perfil de Cliente, Comunicación y Sistema; úsalas para ángulos, frases, dolores/deseos y tono, no las repitas tal cual):\n\n' + bloque366
    : 'CONTEXTO 366: todavía no hay Notas 366 guardadas para esta marca -- usa lo que sí haya del ADN.');
  partes.push(bloqueRadar
    ? bloqueRadar
    : 'RADAR DE MERCADO: todavía no hay corridas guardadas -- ignora esta sección.');
  if (conversacionReciente) partes.push(conversacionReciente);
  if (bloqueRetroalimentacion) partes.push(bloqueRetroalimentacion);
  if (bancoConversaciones) partes.push(bancoConversaciones);

  // Para ubicar el producto elegido: catálogo del ADN + ofertas de Producto 366 que no estén en él (id '366-<slug>').
  const catalogoConOfertas = Array.isArray(catalogo) ? catalogo.slice() : [];
  (ofertas366 || []).forEach((o) => {
    const nombre = ((o && o.nombre) || '').toString().trim();
    if (!nombre || catalogoConOfertas.some((p) => p && p.nombre && p.nombre.toString().trim().toLowerCase() === nombre.toLowerCase())) return;
    const notas = [o.que_vendemos, o.oferta_irresistible && `Oferta irresistible: ${o.oferta_irresistible}`].filter(Boolean).join(' | ');
    catalogoConOfertas.push({ id: '366-' + slugOferta366(nombre), nombre, tipo: 'Oferta 366', grupo_id: o.grupo_id || '', notas: truncar(notas, 700) });
  });
  return { contexto: truncar(partes.join('\n\n---\n\n'), CONTEXT_CHAR_LIMIT), catalogo: catalogoConOfertas, linkContacto, linkWeb };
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

function extractJsonArray(text) {
  if (!text) return null;
  const limpio = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    const parsed = JSON.parse(limpio);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    // Fallback: busca el primer '[' al primer ']' que cierre balanceado.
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

async function llamarClaude(system, userMessage, maxTokens) {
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
      messages: [{ role: 'user', content: userMessage }],
    }),
  });
  const data = await anthropicRes.json();
  return { ok: anthropicRes.ok, status: anthropicRes.status, data };
}

async function llamarClaudeConHistorial(system, messages, maxTokens) {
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
      messages,
    }),
  });
  const data = await anthropicRes.json();
  return { ok: anthropicRes.ok, status: anthropicRes.status, data };
}

// ---------- modo: ideas (ligero, 9 ideas) ----------

async function manejarModoIdeas(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const anguloTexto = (body.angulo_texto || '').toString().trim();
  const cantidadPorEtapaCruda = parseInt(body.cantidad_por_etapa, 10);
  const cantidadPorEtapa = [1, 2, 3].includes(cantidadPorEtapaCruda) ? cantidadPorEtapaCruda : 3;

  const promptFijo = cargarPrompt(PROMPT_PATH_IDEAS);
  const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
  const bloqueProducto = await conCampanaTemporada(clienteId, productoId, formatearProducto(catalogo, productoId, 'las ideas deben girar en torno a este producto puntual, no al grupo completo'), body.campanaId);
  const bloqueTexto = formatearProductoTexto(body, 'las ideas deben girar en torno a este producto');

  const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN:\n' +
    (anguloTexto
      ? `Ángulo 366 elegido (enfócate SOLO en este, no mezcles con otros ángulos): ${anguloTexto}\n`
      : 'No se eligió un ángulo específico -- explora libremente los ángulos 366 disponibles, mezclando varios si aplica.\n') +
    `Genera ${cantidadPorEtapa} idea(s) por cada una de las 3 etapas (adquisicion, consideracion, conversion) = ${cantidadPorEtapa * 3} en total, en el formato JSON indicado.` +
    (bloqueProducto ? '\n\n' + bloqueProducto : '') +
    (bloqueTexto ? '\n\n' + bloqueTexto : '');

  const yaCreado = await formatearTrabajoPrevioAnuncios(clienteId, grupoId, productoId, { soloAnuncios: true }).catch(() => null);
  const system = systemConCache(promptFijo, contexto, [instruccion, yaCreado ? yaCreado + '\nLas ideas nuevas deben ser distintas a esos anuncios.' : ''].filter(Boolean).join('\n\n'));
  const { ok, status, data } = await llamarClaude(
    system,
    `Genera las ${cantidadPorEtapa * 3} ideas de anuncios pedidas, en el formato JSON indicado. Sé breve por campo -- son ideas de referencia para elegir, no el anuncio terminado.`,
    2500
  );
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJson(text);
  if (!parsed) {
    return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'La respuesta quedó incompleta (muy larga). Intenta de nuevo.' : 'No se pudo interpretar la respuesta del modelo.' });
  }

  const ideas = {};
  ETAPAS.forEach((etapa) => {
    ideas[etapa] = Array.isArray(parsed[etapa]) ? parsed[etapa].slice(0, cantidadPorEtapa) : [];
  });

  await registrarUsoTokens(clienteId, 'generar-anuncios-ideas', data.usage);
  return res.status(200).json({ ideas, usage: camposUso(data.usage) });
}

// ---------- modo: detalle (guion + copy + prompts de un lote aprobado) ----------

// Mapeo fijo etapa -> audiencia (frío/tibio/caliente), tal cual la tabla del documento maestro
// del curso -- se calcula en código, no se le pide al modelo, para que sea siempre consistente.
const AUDIENCIA_POR_ETAPA = { adquisicion: 'fría', consideracion: 'tibia', conversion: 'caliente' };

async function manejarModoDetalle(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const formato = FORMATOS_VALIDOS.includes(body.formato) ? body.formato : 'reel';
  const ideasEntrada = Array.isArray(body.ideas) ? body.ideas : [];

  if (ideasEntrada.length === 0) {
    return res.status(400).json({ error: 'Falta el lote de ideas aprobadas.' });
  }
  if (ideasEntrada.length > MAX_IDEAS_POR_LOTE) {
    return res.status(400).json({ error: `Máximo ${MAX_IDEAS_POR_LOTE} ideas por lote.` });
  }

  const ideas = ideasEntrada.map((it, i) => ({
    id: (it && it.id) ? it.id.toString() : `idea${i + 1}`,
    titulo: (it && it.titulo) ? it.titulo.toString() : '',
    hook: (it && it.hook) ? it.hook.toString() : '',
    etapa: (it && it.etapa) ? it.etapa.toString() : '',
  }));

  const promptFijo = cargarPrompt(PROMPT_PATH_DETALLE);
  const { contexto, catalogo, linkContacto, linkWeb } = await construirContexto(clienteId, grupoId);
  const bloqueProducto = await conCampanaTemporada(clienteId, productoId, formatearProducto(catalogo, productoId, 'el detalle debe girar en torno a este producto puntual'), body.campanaId);
  const bloqueTexto = formatearProductoTexto(body, 'el detalle debe girar en torno a este producto');

  const listaIdeas = ideas.map((idea, i) =>
    `${i + 1}. id="${idea.id}" (etapa: ${idea.etapa || 'sin especificar'})\n   Título: ${idea.titulo}\n   Hook: ${idea.hook}`
  ).join('\n');

  const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN:\n' +
    `FORMATO ELEGIDO PARA TODO EL LOTE: ${formato}\n\n` +
    `IDEAS YA APROBADAS A DESARROLLAR (${ideas.length}):\n${listaIdeas}` +
    (bloqueProducto ? '\n\n' + bloqueProducto : '') +
    (bloqueTexto ? '\n\n' + bloqueTexto : '');

  const system = systemConCache(promptFijo, contexto, instruccion);
  const { ok, status, data } = await llamarClaude(
    system,
    'Desarrolla el detalle completo de cada idea del lote, en el formato JSON (array) indicado, en el mismo orden y con el mismo "id" que recibiste.',
    Math.min(6000, 800 + ideas.length * 800)
  );
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJsonArray(text);
  if (!parsed || parsed.length === 0) {
    return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'La respuesta quedó incompleta (muy larga). Intenta con menos ideas por lote.' : 'No se pudo interpretar la respuesta del modelo.' });
  }

  const detalles = parsed.map((d, i) => {
    const idea = ideas[i] || {};
    const ideaId = (d && d.id) ? d.id.toString() : (idea.id || `idea${i + 1}`);
    const etapaIdea = ideas.find((it) => it.id === ideaId)?.etapa || idea.etapa || '';
    return {
      id: ideaId,
      objetivo: (d && d.objetivo) || '',
      angulo: (d && d.angulo) || '',
      audiencia: AUDIENCIA_POR_ETAPA[etapaIdea] || '',
      // El guion, la versión de 15 s, los hooks alternativos, los prompts de imagen/video y el caption de
      // WhatsApp ya no se generan aquí (ahorro de tokens): se piden uno por uno con modo "pieza".
      guion: { hook: '', problema: '', solucion: '', prueba: '', costo_inaccion: '', cta: '' },
      version_15s: '',
      hooks_alternativos: [],
      visual_sugerido: (d && d.visual_sugerido) || '',
      duracion_sugerida: (d && d.duracion_sugerida) || '',
      copy_publicacion: (d && d.copy_publicacion) || '',
      prompt_imagen: '',
      prompt_video: '',
      caption_whatsapp: '',
      titulo_anuncio: (d && d.titulo_anuncio) || '',
      descripcion_anuncio: (d && d.descripcion_anuncio) || '',
      cta_boton: validarCta(d && d.cta_boton) || 'Más información',
      link_destino: linkSegunCta(validarCta(d && d.cta_boton) || 'Más información', linkContacto, linkWeb),
    };
  });

  await registrarUsoTokens(clienteId, 'generar-anuncios-detalle', data.usage);
  return res.status(200).json({ detalles, formato, usage: camposUso(data.usage) });
}

// ---------- modo: targeting (perfil de segmentación sugerido para un Conjunto de Anuncios) ----------

async function manejarModoTargeting(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const productoId = body.producto_id ? body.producto_id.toString() : '';

  const promptFijo = cargarPrompt(PROMPT_PATH_TARGETING);
  const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
  const bloqueProducto = await conCampanaTemporada(clienteId, productoId, formatearProducto(catalogo, productoId, 'el perfil de targeting debe pensarse para este producto puntual'), body.campanaId);

  // El usuario puede partir de un perfil de cliente que ya trabajó en Jefe 366 (por su nombre). Si elige una campaña de
  // Jefe de Temporada llega como campanaId y ya la usa conCampanaTemporada; "solo IA" no agrega nada.
  let bloquePerfil = null;
  if (body.fuente === '366' && body.perfil_366) {
    const nombre = body.perfil_366.toString().trim().slice(0, 200);
    const audiencias = await leerAudiencias(clienteId).catch(() => []);
    const elegido = (Array.isArray(audiencias) ? audiencias : []).find((a) => a && String(a.nombre || '').trim() === nombre);
    const texto = elegido ? formatearAudiencias([elegido]) : null;
    if (texto) {
      bloquePerfil = 'PERFIL DE CLIENTE ELEGIDO POR EL USUARIO PARA ESTE CONJUNTO (parte de ESTE perfil para decidir ubicación, edad, género e intereses; lo que no diga, infiérelo con prudencia del resto del contexto):\n' +
        texto.replace(/^PERFILES DE CLIENTE[^\n]*\n/, '');
    }
  }

  const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN:\n' +
    'Sugiere el perfil de targeting (ubicación, edad, género, intereses) para un Conjunto de Anuncios de Meta Ads, en el formato JSON indicado.' +
    (bloqueProducto ? '\n\n' + bloqueProducto : '') +
    (bloquePerfil ? '\n\n' + bloquePerfil : '');

  const system = systemConCache(promptFijo, contexto, instruccion);
  const { ok, status, data } = await llamarClaude(
    system,
    'Sugiere el perfil de targeting pedido, en el formato JSON indicado. Sé breve y concreto en cada campo.',
    600
  );
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJson(text);
  if (!parsed) {
    return res.status(502).json({ error: 'No se pudo interpretar la respuesta del modelo.' });
  }

  const perfil = {
    ubicacion: (parsed.ubicacion || '').toString(),
    edad: (parsed.edad || '').toString(),
    genero: (parsed.genero || '').toString(),
    intereses: (parsed.intereses || '').toString(),
  };

  await registrarUsoTokens(clienteId, 'generar-anuncios-targeting', data.usage);
  return res.status(200).json({ perfil, usage: camposUso(data.usage) });
}

// ---------- modo: completar_meta (rellena Título/Descripción/CTA de anuncios ya desarrollados) ----------
// Backfill de una sola vez para tarjetas creadas antes de que existieran estos 3 campos -- los
// anuncios nuevos ya salen con esto desde el modo "detalle", este modo es solo para ponerse al día.

async function manejarModoCompletarMeta(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const cardsEntrada = Array.isArray(body.cards) ? body.cards : [];

  if (cardsEntrada.length === 0) {
    return res.status(400).json({ error: 'Falta el lote de anuncios a completar.' });
  }
  if (cardsEntrada.length > MAX_CAMPOS_META_POR_LOTE) {
    return res.status(400).json({ error: `Máximo ${MAX_CAMPOS_META_POR_LOTE} anuncios por lote.` });
  }

  const tarjetas = cardsEntrada.map((c, i) => ({
    id: (c && c.id) ? c.id.toString() : `card${i + 1}`,
    titulo: (c && c.titulo) ? c.titulo.toString() : '',
    hook: (c && c.hook) ? c.hook.toString() : '',
    objetivo: (c && c.objetivo) ? c.objetivo.toString() : '',
    cta: (c && c.guion && c.guion.cta) ? c.guion.cta.toString() : '',
    copy_publicacion: (c && c.copy_publicacion) ? c.copy_publicacion.toString() : '',
  }));

  const promptFijo = cargarPrompt(PROMPT_PATH_CAMPOS_META);
  const { contexto, linkContacto, linkWeb } = await construirContexto(clienteId, grupoId);

  const listaAnuncios = tarjetas.map((t, i) =>
    `${i + 1}. id="${t.id}"\n   Título: ${t.titulo}\n   Hook: ${t.hook}\n   Objetivo: ${t.objetivo || 'sin especificar'}\n   CTA del guion: ${t.cta || 'sin especificar'}\n   Copy: ${t.copy_publicacion || '(sin copy)'}`
  ).join('\n');

  const instruccion = 'INSTRUCCIÓN DE ESTA GENERACIÓN:\n' +
    `ANUNCIOS YA DESARROLLADOS A COMPLETAR (${tarjetas.length}):\n${listaAnuncios}`;

  const system = systemConCache(promptFijo, contexto, instruccion);
  const { ok, status, data } = await llamarClaude(
    system,
    'Completa titulo_anuncio, descripcion_anuncio y cta_boton de cada anuncio del lote, en el formato JSON (array) indicado, en el mismo orden y con el mismo "id" que recibiste.',
    Math.min(4000, 300 + tarjetas.length * 250)
  );
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const parsed = extractJsonArray(text);
  if (!parsed || parsed.length === 0) {
    return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'La respuesta quedó incompleta. Intenta con menos anuncios por lote.' : 'No se pudo interpretar la respuesta del modelo.' });
  }

  const campos = parsed.map((d, i) => ({
    id: (d && d.id) ? d.id.toString() : (tarjetas[i] ? tarjetas[i].id : `card${i + 1}`),
    titulo_anuncio: (d && d.titulo_anuncio) || '',
    descripcion_anuncio: (d && d.descripcion_anuncio) || '',
    cta_boton: validarCta(d && d.cta_boton) || 'Más información',
    link_destino: linkSegunCta(validarCta(d && d.cta_boton) || 'Más información', linkContacto, linkWeb),
  }));

  await registrarUsoTokens(clienteId, 'generar-anuncios-completar-meta', data.usage);
  return res.status(200).json({ campos, usage: camposUso(data.usage) });
}

// ---------- modo: chat (Consulta en vivo, multi-turno -- desarrolla anuncios conversando) ----------
// Mismo patrón que el modo "pregunta" de api/generar-guion-organico.js: la Messages API no
// guarda estado, así que se manda el historial completo en cada turno. construirContexto() ya
// trae TODO (ADN, las 4 Notas 366 completas, Radar, retroalimentación previa) -- por eso el
// chat "va conociendo" el 366 desde el primer mensaje, no solo lo que se escribe en el chat.

const cargarPromptChat = () => cargarPrompt(PROMPT_PATH_CHAT);

// El chat acepta adjuntar una imagen (o el fotograma de un video) en el mensaje del usuario --
// content llega como array de bloques [{type:'image',...}, {type:'text',...}] en vez de string.
// Solo se resenvía en la llamada donde se adjuntó (el cliente ya la vuelve texto en los turnos
// siguientes), pero se valida igual por si acaso.
function sanitizarContenidoChat(content) {
  if (typeof content === 'string') return content.trim() ? content : null;
  if (!Array.isArray(content) || !content.length) return null;
  const bloques = content.map((block) => {
    if (block && block.type === 'text') return { type: 'text', text: (block.text || '').toString() };
    if (block && block.type === 'image' && block.source && block.source.type === 'base64') {
      const mediaType = MEDIA_TYPES_IMAGEN_VALIDOS.includes(block.source.media_type) ? block.source.media_type : 'image/jpeg';
      const data = (block.source.data || '').toString();
      if (!data || data.length > MAX_IMAGEN_BASE64_CHARS) return null;
      return { type: 'image', source: { type: 'base64', media_type: mediaType, data } };
    }
    return null;
  }).filter(Boolean);
  return bloques.length ? bloques : null;
}

// Trabajo que el usuario ya hizo en este Jefe para el foco elegido (anuncios guardados + Estructura de Ads).
// Es lo que le da continuidad a la estrategia: el chat sabe qué ya existe, en qué estado está y cómo se agrupa
// en campañas, en lugar de partir de cero en cada conversación. Todo sale del storage del hub (nada de marca aquí).
const ETAPA_NOMBRE = { adquisicion: 'Adquisición', consideracion: 'Consideración', conversion: 'Conversión' };
async function formatearTrabajoPrevioAnuncios(clienteId, grupoId, productoId, opciones) {
  const soloAnuncios = !!(opciones && opciones.soloAnuncios);
  const [cardsRaw, estrRaw] = await Promise.all([
    leerJSON(`${clienteId}:agente-anuncios`).catch(() => null),
    soloAnuncios ? Promise.resolve(null) : leerJSON(`${clienteId}:anuncios-estructura`).catch(() => null),
  ]);
  const delFoco = (x) => (productoId ? x && x.producto_id === productoId : grupoId ? x && x.grupo_id === grupoId : !!x);
  const cards = (Array.isArray(cardsRaw) ? cardsRaw : []).filter(delFoco);
  const estructuras = (Array.isArray(estrRaw) ? estrRaw : []).filter(delFoco);
  const partes = [];

  if (cards.length) {
    const lineas = cards.slice(0, 25).map((c) => {
      const etapa = ETAPA_NOMBRE[c.etapa] || c.etapa || '';
      const estado = c.estado || 'idea';
      const hook = truncar((c.hook || '').toString().replace(/\s+/g, ' '), 140);
      return `- [${etapa} · ${estado}] ${truncar((c.titulo || '(sin título)').toString(), 120)}${hook ? ' — ' + hook : ''}`;
    });
    partes.push(`ANUNCIOS YA CREADOS POR EL USUARIO (${cards.length}${cards.length > 25 ? ', se muestran 25' : ''}; no los repitas, construye sobre ellos):\n` + lineas.join('\n'));
  }

  if (estructuras.length) {
    const porId = {};
    cards.forEach((c) => { porId[c.id] = c; });
    const bloques = estructuras.slice(0, 10).map((camp, i) => {
      const l = [`Campaña ${i + 1}${camp.guardada ? ' (guardada)' : ' (en armado)'}`];
      if (camp.objetivo) l.push(`  Objetivo: ${camp.objetivo}${camp.tipo ? ' · ' + camp.tipo : ''}`);
      if (camp.resultado_esperado) l.push(`  Resultado esperado: ${truncar(camp.resultado_esperado.toString(), 160)}`);
      if (camp.fecha_inicio) l.push(`  Inicio: ${camp.fecha_inicio}`);
      (Array.isArray(camp.conjuntos) ? camp.conjuntos : []).slice(0, 6).forEach((cj, j) => {
        const datos = [cj.ubicacion, cj.edad && `edad ${cj.edad}`, cj.genero, cj.intereses && truncar(cj.intereses.toString(), 100), cj.presupuesto_diario && `presupuesto ${cj.presupuesto_diario}`].filter(Boolean).join(' · ');
        const anuncios = (Array.isArray(cj.anuncios_ids) ? cj.anuncios_ids : []).map((id) => porId[id] && porId[id].titulo).filter(Boolean).slice(0, 8);
        l.push(`  Conjunto ${j + 1}: ${datos || 'sin público definido'}${anuncios.length ? ' | anuncios: ' + anuncios.join(' ; ') : ' | sin anuncios vinculados'}`);
      });
      return l.join('\n');
    });
    partes.push('ESTRUCTURA DE ADS YA ARMADA (campañas y conjuntos; cuando propongas algo, encájalo aquí o dilo si falta una campaña):\n' + bloques.join('\n\n'));
  }

  if (!partes.length) return null;
  return truncar('TRABAJO PREVIO DE ESTE JEFE PARA EL FOCO ACTUAL (da continuidad a la estrategia: retoma lo ya decidido, señala qué falta y propone el siguiente paso, sin repetir lo hecho):\n\n' + partes.join('\n\n'), 6000);
}

async function manejarModoChat(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const messagesRaw = Array.isArray(body.messages) ? body.messages : [];
  const validos = messagesRaw
    .map((m) => (m && (m.role === 'user' || m.role === 'assistant')) ? { role: m.role, content: sanitizarContenidoChat(m.content) } : null)
    .filter((m) => m && m.content);
  const historial = validos.slice(-CHAT_MAX_MESSAGES);

  if (!historial.length || historial[historial.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Falta el mensaje del usuario.' });
  }

  const promptFijo = cargarPromptChat();
  const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
  const bloqueProducto = await conCampanaTemporada(clienteId, productoId, formatearProducto(catalogo, productoId, 'si aplica al anuncio que se está desarrollando en esta conversación'), body.campanaId);
  const trabajoPrevio = await formatearTrabajoPrevioAnuncios(clienteId, grupoId, productoId).catch(() => null);
  const system = systemConCache(promptFijo, contexto, [bloqueProducto, trabajoPrevio].filter(Boolean).join('\n\n'));

  const { ok, status, data } = await llamarClaudeConHistorial(system, historialConCache(historial, { total: validos.length, max: CHAT_MAX_MESSAGES }), 1500);
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }

  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  if (!text) {
    return res.status(502).json({ error: 'El Agente no devolvió respuesta. Intenta de nuevo.' });
  }

  await registrarUsoTokens(clienteId, 'generar-anuncios-chat', data.usage);
  return res.status(200).json({ text, usage: camposUso(data.usage) });
}

// ---------- modo: pieza (una sola pieza bajo demanda: guion | whatsapp | imagen | video) ----------
// El detalle base ya no trae estas piezas; el usuario las pide con su botón y solo entonces se gastan
// los tokens. Recibe la tarjeta (lo ya desarrollado) y, para imagen/video, material real opcional.
const PIEZAS_VALIDAS = ['guion', 'whatsapp', 'imagen', 'video', 'copy_redes'];

// La voz de un video para Gemini no puede pasar de ~2.4 palabras por segundo: si se pasa, el generador habla atropellado y sale incoherente.
function excesosDeVoz(texto, duracionPedida) {
  const t = String(texto || '');
  const re = /^[ \t]*=== *PARTE *\d+ *DE *\d+ *\((\d+)\s*[-–]\s*(\d+)[^)]*\)[^\n]*===[ \t]*$/gm;
  const cortes = []; let m;
  while ((m = re.exec(t))) cortes.push({ ini: m.index, fin: m.index + m[0].length, dur: Math.max(1, +m[2] - +m[1]) });
  const partes = cortes.length >= 2
    ? cortes.map((c, i) => ({ dur: c.dur, txt: t.slice(c.fin, i + 1 < cortes.length ? cortes[i + 1].ini : undefined) }))
    : [{ dur: Math.min(10, duracionPedida || 10), txt: t }];
  const out = [];
  partes.forEach((p, i) => {
    let palabras = 0; const rx = /(?:exactamente|voz en off[^:\n"“«]{0,40}):\s*["“«]([^"”»]+)["”»]/gi; let v;
    while ((v = rx.exec(p.txt))) palabras += v[1].trim().split(/\s+/).filter(Boolean).length;
    const maximo = Math.max(8, Math.round(2.4 * p.dur));
    if (palabras > maximo) out.push({ parte: i + 1, palabras, maximo });
  });
  return out;
}

const PIEZA_MAX_TOKENS = { guion: 1400, whatsapp: 350, imagen: 900, video: 6000, copy_redes: 1200 };

function formatearEstiloReferencia(estilo) {
  const g = estilo && typeof estilo.guia === 'string' ? estilo.guia.trim() : '';
  if (!g) return null;
  return 'ESTILO DE REFERENCIA DEL USUARIO (destilado de sus propios diseños favoritos; es la base de la dirección de arte, con un concepto NUEVO para esta pieza, sin copiar una imagen concreta):\n' + g.slice(0, 2500);
}

// ---------- modo: estilo (guía de estilo visual a partir de 3 a 10 imágenes de referencia del usuario) ----------
// El cliente guarda la guía en <hub>:anuncios-estilo; después cada prompt de imagen/video se apoya en ella sin tener que
// volver a mandar las imágenes (una sola llamada de análisis, luego solo texto).
async function manejarModoEstilo(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const imgValida = (img) => img && MEDIA_TYPES_IMAGEN_VALIDOS.includes(img.mediaType) && typeof img.data === 'string' && img.data.length > 0 && img.data.length <= MAX_IMAGEN_BASE64_CHARS;
  const aParte = (img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } });
  const partes = [];
  let total = 0;
  if (Array.isArray(body.referencias) && body.referencias.length) {
    // Referencias nuevas: imagen, video (cuadros en orden de tiempo) o carrusel (láminas en orden). Máximo 24 cuadros en total.
    body.referencias.slice(0, 30).forEach((ref, i) => {
      const tipo = ref && ['imagen', 'video', 'carrusel'].includes(ref.tipo) ? ref.tipo : 'imagen';
      const imgs = (Array.isArray(ref && ref.imagenes) ? ref.imagenes : []).filter(imgValida).slice(0, Math.max(0, MAX_CUADROS_ESTILO - total));
      if (!imgs.length) return;
      const vid = Array.isArray(ref.videos) ? ref.videos : [];
      total += imgs.length;
      if (tipo === 'imagen') partes.push({ type: 'text', text: `Referencia ${i + 1}: imagen.` });
      else if (tipo === 'video') partes.push({ type: 'text', text: `Referencia ${i + 1}: VIDEO. Estos ${imgs.length} cuadros van en orden de tiempo (inicio, desarrollo, final):` });
      else partes.push({ type: 'text', text: `Referencia ${i + 1}: CARRUSEL de ${imgs.length} láminas. Van en este orden exacto, de la lámina 1 a la ${imgs.length}${vid.some(Boolean) ? ' (las marcadas como video muestran un cuadro representativo)' : ''}:` });
      imgs.forEach((img, k) => {
        if (tipo === 'carrusel') partes.push({ type: 'text', text: `Lámina ${k + 1}${vid[k] ? ' (video)' : ''}:` });
        partes.push(aParte(img));
      });
    });
  } else {
    const imagenes = Array.isArray(body.imagenes) ? body.imagenes.filter(imgValida).slice(0, 10) : [];
    total = imagenes.length;
    imagenes.forEach((img) => partes.push(aParte(img)));
  }
  if (total < 3) return res.status(400).json({ error: 'Agrega al menos 3 imágenes o cuadros (hasta 24) para poder ver tu estilo.' });
  partes.push({ type: 'text', text: `Son ${total} cuadros de referencia en total. Escribe la guía de estilo visual en el formato indicado${body.referencias ? ', incluyendo el orden y el ritmo de los carruseles y videos si los hay' : ''}.` });
  const system = systemConCache(cargarPrompt(PROMPT_PATH_ESTILO), null);
  const { ok, status, data } = await llamarClaudeConHistorial(system, [{ role: 'user', content: partes }], 1100);
  if (!ok) return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  const guia = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!guia) return res.status(502).json({ error: 'No se pudo analizar el estilo. Intenta de nuevo.' });
  await registrarUsoTokens(clienteId, 'generar-anuncios-estilo', data.usage);
  return res.status(200).json({ guia, usage: camposUso(data.usage) });
}

async function manejarModoPieza(body, res) {
  const clienteId = (body.cliente || DEFAULT_CLIENTE).toString();
  const grupoId = body.grupo_id ? body.grupo_id.toString() : '';
  const productoId = body.producto_id ? body.producto_id.toString() : '';
  const tipo = PIEZAS_VALIDAS.includes(body.tipo) ? body.tipo : '';
  if (!tipo) return res.status(400).json({ error: 'Falta el tipo de pieza (guion, whatsapp, imagen o video).' });
  const c = body.card && typeof body.card === 'object' ? body.card : {};
  const campo = (v, n) => (v == null ? '' : String(v)).trim().slice(0, n);

  const lineas = [`TIPO DE PIEZA A CREAR AHORA: ${tipo}`, '', 'ANUNCIO:'];
  const datos = [
    ['Título', c.titulo, 300], ['Hook de la idea', c.hook, 300], ['Etapa', c.etapa, 40], ['Formato', c.formato, 40],
    ['Objetivo', c.objetivo, 300], ['Ángulo', c.angulo, 80], ['Audiencia', c.audiencia, 40],
    ['Copy de publicación', c.copy_publicacion, 2500], ['Visual sugerido', c.visual_sugerido, 600],
    ['Duración sugerida', c.duracion_sugerida, 80], ['Botón (CTA)', c.cta_boton, 60], ['Link de destino', c.link_destino, 300],
    ['Retroalimentación del usuario', c.retroalimentacion, 1200],
  ];
  datos.forEach(([k, v, n]) => { const t = campo(v, n); if (t) lineas.push(`${k}: ${t}`); });
  if ((tipo === 'imagen' || tipo === 'video') && c.guion && typeof c.guion === 'object') {
    const g = ['hook', 'problema', 'solucion', 'prueba', 'costo_inaccion', 'cta'].map((k) => campo(c.guion[k], 400)).filter(Boolean).join(' / ');
    if (g) lineas.push(`Guion ya escrito: ${g}`);
  }
  const material = campo(body.texto, 1500);
  const promptActual = (tipo === 'imagen' || tipo === 'video') ? campo(body.prompt_actual, 3000) : '';
  if (promptActual) {
    // Actualizar: partir del prompt que ya existe y aplicar solo los cambios pedidos.
    lineas.push('', 'PROMPT ACTUAL (la persona ya lo tiene; ACTUALÍZALO y devuélvelo completo, conservando todo lo que no pidió cambiar):', promptActual);
    lineas.push('', material ? 'CAMBIOS QUE PIDE LA PERSONA (obligatorios: aplícalos todos tal cual los pidió): ' + material : 'La persona no escribió cambios: mejora el prompt manteniendo su idea.');
  } else if (material && tipo === 'video') lineas.push('', 'INSTRUCCIONES DE LA PERSONA (OBLIGATORIAS: cumple cada una al pie de la letra, también la composición que pida, por ejemplo pantalla dividida arriba y abajo; sobre esa base pon toda tu creatividad en lo que no especificó):', material);
  else if (material) lineas.push('', 'MATERIAL REAL (lo que la persona cuenta que tiene o cómo lo imagina):', material);
  const imagenes = (tipo === 'imagen' || tipo === 'video') && Array.isArray(body.imagenes)
    ? body.imagenes.filter((img) => img && img.mediaType && img.data && MEDIA_TYPES_IMAGEN_VALIDOS.includes(img.mediaType) && img.data.length <= MAX_IMAGEN_BASE64_CHARS).slice(0, 4)
    : [];
  if (imagenes.length) lineas.push('', 'Las imágenes adjuntas son el MATERIAL REAL (si vienen de un video, son cuadros de ese video).');
  // Dos cajas nuevas: formato de referencia (estilo a imitar) y material de marca (fotos a integrar).
  const esVisual = tipo === 'imagen' || tipo === 'video';
  const filtrarRefs = (arr, max) => (esVisual && Array.isArray(arr)
    ? arr.filter((img) => img && MEDIA_TYPES_IMAGEN_VALIDOS.includes(img.mediaType) && typeof img.data === 'string' && img.data.length > 0 && img.data.length <= MAX_IMAGEN_BASE64_CHARS).slice(0, max)
    : []);
  const formatoRefs = filtrarRefs(body.formato_refs, 3);
  const materialRefs = filtrarRefs(body.material_refs, 4);
  if (formatoRefs.length) lineas.push('', 'FORMATO DE REFERENCIA: las primeras imágenes adjuntas muestran el estilo visual (composición, luz, color, tratamiento) que debe tener la pieza. Imítalo; no copies su contenido.');
  if (materialRefs.length || imagenes.length) lineas.push('', 'MATERIAL DE MARCA: las imágenes marcadas como material son fotos y elementos reales de la marca; intégralos en el diseño tal cual.');
  if (tipo === 'copy_redes') {
    const NOMBRES_RED = { ig: 'Instagram', tt: 'TikTok', fb: 'Facebook' };
    const redesCard = Array.isArray(c.redes) ? c.redes.filter((k) => NOMBRES_RED[k]) : [];
    lineas.push('', 'REDES DONDE SE PUBLICA: ' + (redesCard.map((k) => NOMBRES_RED[k]).join(', ') || 'ninguna (solo WhatsApp)'));
    lineas.push('', 'Devuelve SOLO un JSON con estas claves: {"ig": "", "tt": "", "fb": "", "whatsapp": ""}.');
    lineas.push('Escribe el texto de cada red que aparece arriba; las que no aparecen, déjalas en "". Cada texto va listo para pegar, adaptado a su red:');
    lineas.push('- Instagram: gancho corto, cuerpo breve y CTA; hasta 5 hashtags al final.');
    lineas.push('- TikTok: frases cortas y directas, en tono hablado; máximo 3 hashtags.');
    lineas.push('- Facebook: un poco más explicado, con CTA claro; sin hashtags.');
    lineas.push('- WhatsApp: mensaje corto y directo, en tono de chat, sin hashtags, con el CTA en la última línea.');
  } else lineas.push('', `Crea ahora la pieza "${tipo}".`);

  const promptFijo = cargarPrompt(PROMPT_PATH_PIEZA);
  const { contexto, catalogo } = await construirContexto(clienteId, grupoId);
  const bloqueProducto = await conCampanaTemporada(clienteId, productoId, formatearProducto(catalogo, productoId, 'la pieza debe girar en torno a este producto puntual'), body.campanaId);
  const bloqueTexto = formatearProductoTexto(body, 'la pieza debe girar en torno a este producto');
  // Estilo de referencia del usuario (guía destilada de sus imágenes): solo para imagen y video, y si no lo apagó.
  const estiloRef = (tipo === 'imagen' || tipo === 'video') && body.usar_estilo !== false
    ? formatearEstiloReferencia(await leerJSON(`${clienteId}:anuncios-estilo`).catch(() => null)) : null;
  const system = systemConCache(promptFijo, contexto, bloqueProducto, bloqueTexto, estiloRef);

  const aParte = (img) => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } });
  const partes = [];
  if (formatoRefs.length) {
    partes.push({ type: 'text', text: 'FORMATO DE REFERENCIA (estilo a imitar):' }, ...formatoRefs.map(aParte));
  }
  if (materialRefs.length || imagenes.length) {
    partes.push({ type: 'text', text: 'MATERIAL DE MARCA (fotos reales a integrar):' }, ...materialRefs.map(aParte), ...imagenes.map(aParte));
  }
  partes.push({ type: 'text', text: lineas.join('\n') });
  const { ok, status, data } = await llamarClaudeConHistorial(system, [{ role: 'user', content: partes }], PIEZA_MAX_TOKENS[tipo]);
  if (!ok) {
    return res.status(status).json({ error: data?.error?.message || 'Error al llamar a la API.' });
  }
  let text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!text) return res.status(502).json({ error: 'No se pudo crear la pieza. Intenta de nuevo.' });
  // Video: si la voz de alguna parte trae demasiadas palabras, se pide recortarla una vez (sin cambiar escenas ni formato).
  if (tipo === 'video') {
    const dur = parseInt((/Duración del video:\s*(\d+)/i.exec(String(body.texto || '')) || [])[1], 10) || 0;
    const pasa = excesosDeVoz(text, dur);
    if (pasa.length) {
      const aviso = pasa.map((x) => `PARTE ${x.parte}: ${x.palabras} palabras de voz, máximo ${x.maximo}`).join('; ');
      const r2 = await llamarClaudeConHistorial(system, [
        { role: 'user', content: partes },
        { role: 'assistant', content: text },
        { role: 'user', content: `La voz es demasiado larga para el tiempo de cada clip (${aviso}). Reescribe el prompt COMPLETO con el mismo formato y las mismas escenas, pero acortando las frases de voz hasta cumplir el máximo por parte (1 o 2 frases cortas por parte; el resto de escenas solo con música y efectos; la última parte sigue cerrando con el llamado a la acción). Responde solo el prompt.` },
      ], PIEZA_MAX_TOKENS[tipo]);
      const t2 = r2.ok ? (r2.data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim() : '';
      if (t2 && !excesosDeVoz(t2, dur).length) text = t2;
      else if (t2 && excesosDeVoz(t2, dur).length < pasa.length) text = t2;
    }
  }

  let pieza;
  if (tipo === 'guion') {
    const j = extractJson(text);
    const g = j && j.guion && typeof j.guion === 'object' ? j.guion : null;
    if (!g) {
      return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'El guion quedó incompleto. Intenta de nuevo.' : 'No se pudo interpretar el guion.' });
    }
    pieza = {
      guion: {
        hook: (g.hook || '').toString(), problema: (g.problema || '').toString(), solucion: (g.solucion || '').toString(),
        prueba: (g.prueba || '').toString(), costo_inaccion: (g.costo_inaccion || '').toString(), cta: (g.cta || '').toString(),
      },
      version_15s: (j.version_15s || '').toString(),
      hooks_alternativos: Array.isArray(j.hooks_alternativos) ? j.hooks_alternativos.filter(Boolean).map((h) => h.toString()) : [],
    };
  } else if (tipo === 'copy_redes') {
    const j = extractJson(text);
    if (!j || typeof j !== 'object') {
      return res.status(502).json({ error: data.stop_reason === 'max_tokens' ? 'El copy quedó incompleto. Intenta de nuevo.' : 'No se pudo interpretar el copy.' });
    }
    const s = (v) => (v == null ? '' : String(v)).trim();
    pieza = { copy_ig: s(j.ig), copy_tt: s(j.tt), copy_fb: s(j.fb), caption_whatsapp: s(j.whatsapp) };
  } else if (tipo === 'whatsapp') {
    pieza = { caption_whatsapp: text };
  } else if (tipo === 'imagen') {
    // Logotipo o @ elegido en el bloque de la marca: queda escrito en el prompt para el Jefe de Diseño.
    const m = body.marca && typeof body.marca === 'object' ? body.marca : null;
    const donde = m && m.posicion === 'arriba' ? 'centrado arriba' : 'centrado abajo';
    let linea = '';
    if (m && m.modo === 'arroba' && typeof m.texto === 'string' && m.texto.trim().length > 1) {
      linea = `Firma de la marca en texto, ${donde}, con margen para que no se corte: «${m.texto.replace(/[^\p{L}\p{N}@._-]/gu, '').slice(0, 40)}».`;
    } else if (m && m.modo === 'logo') {
      linea = `Logotipo real de la marca, ${donde}, con margen para que no se corte (sin redibujarlo).`;
    }
    pieza = { prompt_imagen: linea ? `${text}\n\n${linea}` : text };
  } else {
    pieza = { prompt_video: text };
  }

  await registrarUsoTokens(clienteId, 'generar-anuncios-pieza-' + tipo, data.usage);
  return res.status(200).json({ tipo, pieza, usage: camposUso(data.usage) });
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
  const modo = (body.modo || '').toString();

  try {
    if (modo === 'ideas') return await manejarModoIdeas(body, res);
    if (modo === 'detalle') return await manejarModoDetalle(body, res);
    if (modo === 'targeting') return await manejarModoTargeting(body, res);
    if (modo === 'completar_meta') return await manejarModoCompletarMeta(body, res);
    if (modo === 'chat') return await manejarModoChat(body, res);
    if (modo === 'pieza') return await manejarModoPieza(body, res);
    if (modo === 'estilo') return await manejarModoEstilo(body, res);
    return res.status(400).json({ error: 'Falta o es inválido el campo "modo" (usa "ideas", "detalle", "targeting", "completar_meta" o "chat").' });
  } catch (err) {
    return res.status(500).json({ error: 'Error de conexión con el Agente.' });
  }
};
