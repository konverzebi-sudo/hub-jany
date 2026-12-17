// Resumen mensual permanente del uso de IA de cada hub (<hub>:uso-tokens-mensual).
// El registro detallado (<hub>:uso-tokens-log) solo guarda los últimos 500 usos; este resumen
// nunca se recorta, así que /hubs puede mostrar el gasto real por mes aunque el hub sea muy activo.
// Forma: { desde: <fecha del primer uso sumado aquí>, meses: { '2026-10': { llamadas, inputTokens,
// outputTokens, cacheReadTokens, cacheWriteTokens } } }. Los meses son de la hora de México.

const ZONA = 'America/Mexico_City';

function mesDe(fecha) {
  const d = new Date(fecha);
  if (isNaN(d)) return null;
  // sv-SE da el formato AAAA-MM-DD, del que se toma AAAA-MM.
  return d.toLocaleDateString('sv-SE', { timeZone: ZONA }).slice(0, 7);
}

// Suma un registro de uso (el mismo objeto que se guarda en uso-tokens-log) a su mes.
function sumarAlMes(resumen, item) {
  const r = resumen && typeof resumen === 'object' && !Array.isArray(resumen) ? resumen : {};
  const fecha = (item && item.date) || new Date().toISOString();
  const mes = mesDe(fecha);
  if (!mes) return r;
  if (!r.desde) r.desde = fecha;
  if (!r.meses || typeof r.meses !== 'object') r.meses = {};
  const m = r.meses[mes] || (r.meses[mes] = { llamadas: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
  m.llamadas += 1;
  m.inputTokens += item.inputTokens || 0;
  m.outputTokens += item.outputTokens || 0;
  m.cacheReadTokens += item.cacheReadTokens || 0;
  m.cacheWriteTokens += item.cacheWriteTokens || 0;
  return r;
}

// Créditos de imágenes, video y voz por herramienta (<hub>:uso-medios-mensual).
// Forma: { desde, meses: { '2026-12': { openai: { usos, imagenes, segundos, caracteres, usd, usdMin, usdMax,
// detalle: { 'imagen-medium': { usos, usd } } }, gemini: {...} } } }.
// "usd" es el costo estimado para nosotros con las tarifas de abajo (se confirman en la cuenta de cada
// proveedor). Solo mide: no bloquea ni descuenta del tope del hub.
const PROVEEDORES = ['openai', 'gemini', 'higgsfield', 'elevenlabs'];

// Tarifas aproximadas (US$) de dic 2026. Revisar en la página oficial de cada proveedor y ajustar aquí.
const USD_IMAGEN = { low: 0.005, medium: 0.04, high: 0.165 }; // gpt-image-2, vertical ~1024x1536, por imagen
const USD_VIDEO_SEG = { lite: 0.05, fast: 0.10, standard: 0.40 }; // Veo 3.1 por segundo (720p)
const USD_VIDEO_SEG_DEFECTO = 0.10;

function usdImagen(calidad) {
  return USD_IMAGEN[calidad] != null ? USD_IMAGEN[calidad] : USD_IMAGEN.medium;
}

// El nombre del modelo de Veo dice su nivel: ...lite..., ...fast..., si no, se toma como estándar.
function usdVideoSegundo(modelo) {
  const m = String(modelo || '').toLowerCase();
  if (m.includes('lite')) return USD_VIDEO_SEG.lite;
  if (m.includes('fast') || m.includes('flash')) return USD_VIDEO_SEG.fast;
  if (m.includes('veo')) return USD_VIDEO_SEG.standard;
  return USD_VIDEO_SEG_DEFECTO;
}

function sumarMedio(resumen, item) {
  const r = resumen && typeof resumen === 'object' && !Array.isArray(resumen) ? resumen : {};
  const prov = item && PROVEEDORES.includes(item.proveedor) ? item.proveedor : null;
  if (!prov) return r;
  const fecha = item.date || new Date().toISOString();
  const mes = mesDe(fecha);
  if (!mes) return r;
  if (!r.desde) r.desde = fecha;
  if (!r.meses || typeof r.meses !== 'object') r.meses = {};
  const m = r.meses[mes] || (r.meses[mes] = {});
  const x = m[prov] || (m[prov] = { usos: 0, imagenes: 0, segundos: 0, caracteres: 0 });
  x.usos += 1;
  x.imagenes += Math.max(0, Number(item.imagenes) || 0);
  x.segundos += Math.max(0, Number(item.segundos) || 0);
  x.caracteres += Math.max(0, Number(item.caracteres) || 0);
  const usd = item.usd == null || item.usd === '' ? NaN : Number(item.usd); // sin costo conocido no se suma
  if (Number.isFinite(usd) && usd >= 0) {
    x.usd = Math.round(((x.usd || 0) + usd) * 1e6) / 1e6;
    x.usdMin = x.usdMin == null ? usd : Math.min(x.usdMin, usd);
    x.usdMax = x.usdMax == null ? usd : Math.max(x.usdMax, usd);
    const tipo = String(item.tipo || '').replace(/[^\w.-]/g, '').slice(0, 40);
    if (tipo) {
      if (!x.detalle || typeof x.detalle !== 'object') x.detalle = {};
      const d = x.detalle[tipo] || (x.detalle[tipo] = { usos: 0, usd: 0 });
      d.usos += 1;
      d.usd = Math.round((d.usd + usd) * 1e6) / 1e6;
    }
  }
  return r;
}

module.exports = { sumarAlMes, sumarMedio, usdImagen, usdVideoSegundo, PROVEEDORES, mesDe, ZONA };
