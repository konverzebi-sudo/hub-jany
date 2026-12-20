// Formatos de imagen (Producir en Contenido y Diseño con IA): tamaños exactos y lo que se le pide al generador.
// Sin red ni costos: OpenAI va simulado y se revisa lo que se le habría mandado.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');
const F = require('../js/formatos-imagen.js');

test('Formatos: tamaños de cada red', () => {
  assert.deepEqual([F.FORMATOS.cuadrada.w, F.FORMATOS.cuadrada.h], [1080, 1080]);
  assert.deepEqual([F.FORMATOS.portada.w, F.FORMATOS.portada.h], [1080, 1920]);
  assert.deepEqual([F.FORMATOS.historia.w, F.FORMATOS.historia.h], [1080, 1920]);
  assert.deepEqual([F.FORMATOS.carrusel.w, F.FORMATOS.carrusel.h], [1080, 1350]);
  assert.deepEqual(F.ORDEN, ['cuadrada', 'portada', 'historia', 'carrusel']);
});

test('Formatos: el formato del post propone el de la imagen', () => {
  assert.equal(F.formatoDePost('carrusel'), 'carrusel');
  assert.equal(F.formatoDePost('reel'), 'portada');
  assert.equal(F.formatoDePost('historia'), 'historia');
  assert.equal(F.formatoDePost('imagen'), 'cuadrada');
  assert.equal(F.formatoDePost(''), 'cuadrada');
});

test('Formatos: recorte centrado sin deformar (1024×1536 → 9:16 y 4:5)', () => {
  const r = F.recorte(1024, 1536, 1080, 1920);
  assert.ok(Math.abs(r.sw / r.sh - 1080 / 1920) < 1e-9);
  assert.equal(r.sh, 1536); assert.ok(r.sx > 0);
  const c = F.recorte(1024, 1536, 1080, 1350);
  assert.ok(Math.abs(c.sw / c.sh - 0.8) < 1e-9);
  assert.equal(c.sw, 1024); assert.ok(c.sy > 0);
});

// OpenAI simulado: guarda lo que se habría mandado y responde una imagen falsa.
// Con sinMedidaLibre, rechaza las medidas que no sean las fijas (como el modelo viejo).
function conOpenAI({ sinMedidaLibre } = {}) {
  const pedidos = [];
  const fetchBase = global.fetch;
  global.fetch = async (url, op) => {
    if (String(url).startsWith('https://api.openai.com/')) {
      let cuerpo;
      if (op.body instanceof FormData) { cuerpo = {}; for (const [k, v] of op.body.entries()) cuerpo[k] = typeof v === 'string' ? v : (cuerpo[k] ? cuerpo[k] + ',' : '') + v.name; }
      else cuerpo = JSON.parse(op.body);
      pedidos.push({ url: String(url), cuerpo });
      if (sinMedidaLibre && !['1024x1024', '1024x1536', '1536x1024'].includes(cuerpo.size)) {
        return { ok: false, status: 400, json: async () => ({ error: { message: `Invalid value: '${cuerpo.size}'. Supported values are: '1024x1024', '1024x1536', '1536x1024', and 'auto'.`, param: 'size' } }) };
      }
      return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: 'QUJD' }] }) };
    }
    return fetchBase(url, op);
  };
  return { pedidos, fin: () => { global.fetch = fetchBase; } };
}

test('Generador: historia y portada salen verticales con su zona segura', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  const o = conOpenAI();
  try {
    let r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café en la mañana', tamano: 'historia' });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    assert.equal(o.pedidos[0].cuerpo.size, '1088x1920'); // proporción casi exacta 9:16 (múltiplos de 16)
    assert.match(o.pedidos[0].cuerpo.prompt, /Historia \(9:16/);
    assert.match(o.pedidos[0].cuerpo.prompt, /10% desde cada orilla/);
    r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'portada' });
    assert.equal(r.codigo, 200);
    assert.match(o.pedidos[1].cuerpo.prompt, /Portada de Reel/);
    r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'cuadrado' });
    assert.equal(o.pedidos[2].cuerpo.size, '1024x1024');
  } finally { o.fin(); }
});

test('Generador: carrusel por láminas; desde la 2 manda la portada como guía y no repite el titular', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  const o = conOpenAI();
  try {
    const post = { titulo: '3 errores al vender', contexto: 'Error 1, error 2, error 3' };
    let r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', tamano: 'carrusel', lamina: { n: 1, total: 4 }, post });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    assert.match(o.pedidos[0].cuerpo.prompt, /lámina 1 de 4/);
    assert.match(o.pedidos[0].cuerpo.prompt, /«3 errores al vender»/);
    r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', tamano: 'carrusel', lamina: { n: 2, total: 4 }, post, estilo: { mediaType: 'image/jpeg', data: 'QUJD' } });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    const p = o.pedidos[1];
    assert.ok(p.url.endsWith('/images/edits'));
    assert.match(p.cuerpo['image[]'], /lamina-1/);
    assert.match(p.cuerpo.prompt, /lámina 2 de 4/);
    assert.match(p.cuerpo.prompt, /NO copies su composición/);
    assert.doesNotMatch(p.cuerpo.prompt, /exactamente este texto: «3 errores/);
    assert.equal(p.cuerpo.size, '1088x1360'); // 4:5 exacto
  } finally { o.fin(); }
});

test('Generador: la medida exacta va con el modelo nuevo; si no se puede, el de siempre con la medida fija', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  let o = conOpenAI();
  try {
    await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'carrusel' });
    assert.equal(o.pedidos[0].cuerpo.model, 'gpt-image-2');
    await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'cuadrado' });
    assert.equal(o.pedidos[1].cuerpo.model, 'gpt-image-2.6-sunburst'); // el cuadrado no necesita medida libre
  } finally { o.fin(); }
  S.reiniciar({ datos: {} });
  o = conOpenAI({ sinMedidaLibre: true }); // el error de OpenAI ni siquiera dice "size" en el mensaje
  try {
    const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'carrusel' });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    assert.deepEqual(o.pedidos.map((p) => [p.cuerpo.model, p.cuerpo.size]), [['gpt-image-2', '1088x1360'], ['gpt-image-2.6-sunburst', '1024x1536']]);
    assert.equal(r.cuerpo.tamanoPedido, '1024x1536');
  } finally { o.fin(); }
});

test('Formatos: con medida fija la imagen entra completa (no se corta el texto)', () => {
  // 1024×1536 (2:3) en 4:5: entra completa a lo alto y se completan los lados.
  const a = F.encaje(1024, 1536, 1080, 1350);
  assert.equal(a.modo, 'completa');
  assert.equal(a.dh, 1350); assert.equal(a.dy, 0); assert.ok(a.dx > 0);
  // 1024×1536 en 9:16: entra completa a lo ancho y se completa arriba y abajo.
  const b = F.encaje(1024, 1536, 1080, 1920);
  assert.equal(b.modo, 'completa');
  assert.equal(b.dw, 1080); assert.equal(b.dx, 0); assert.ok(b.dy > 0);
  // La medida exacta (1088×1360) solo se recorta unos pixeles.
  assert.equal(F.encaje(1088, 1360, 1080, 1350).modo, 'recorte');
  assert.equal(F.encaje(1088, 1920, 1080, 1920).modo, 'recorte');
});

test('Generador: las láminas del carrusel son de tipos distintos y terminan en cierre', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  const o = conOpenAI();
  try {
    const post = { titulo: 'Cómo vender más', contexto: 'Punto 1, punto 2, punto 3, punto 4' };
    const tipos = [];
    for (let n = 1; n <= 6; n++) {
      const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', tamano: 'carrusel', lamina: { n, total: 6 }, post,
        imagen: { mediaType: 'image/jpeg', data: 'QUJD' }, ...(n > 1 ? { estilo: { mediaType: 'image/jpeg', data: 'QUJD' } } : {}) });
      assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
      tipos.push(r.cuerpo.laminaTipo);
    }
    assert.deepEqual(tipos, ['Portada', 'Solo texto', 'Dato o lista', 'Persona', 'Producto recortado', 'Cierre']);
    // La lámina de solo texto no lleva la foto de referencia ni personas.
    const texto = o.pedidos[1].cuerpo;
    assert.doesNotMatch(texto['image[]'], /referencia/);
    assert.match(texto.prompt, /no aparece ninguna persona/);
    // La de persona sí usa la foto.
    assert.match(o.pedidos[3].cuerpo['image[]'], /referencia/);
    assert.match(o.pedidos[5].cuerpo.prompt, /UNA sola llamada a la acción/);
  } finally { o.fin(); }
});

test('Generador: la muestra de letras del ADN va adjunta con los nombres de las fuentes', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: { 'demo:brand-book.visual': { tipografia_combo: 'modern-clean', paleta: ['#111111'] } } });
  const o = conOpenAI();
  try {
    const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'cuadrado', letras: { mediaType: 'image/jpeg', data: 'QUJD' } });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    const p = o.pedidos[0].cuerpo;
    assert.match(p['image[]'], /letras/);
    assert.match(p.prompt, /letras REALES de la marca \(Montserrat para títulos y Lato para texto\)/);
    assert.equal(p.size, '1024x1024');
  } finally { o.fin(); }
});

test('Formatos: las letras del ADN coinciden con las del generador', () => {
  const { COMBOS } = require('../api/_lib/marca-estilo');
  for (const [id, [t, x]] of Object.entries(F.LETRAS)) {
    assert.ok(COMBOS[id], id);
    assert.equal(COMBOS[id].fuente, t[0], id);
    assert.equal(COMBOS[id].texto, x[0], id);
  }
  for (const id of Object.keys(COMBOS)) assert.ok(F.LETRAS[id], 'falta en formatos-imagen: ' + id);
});

test('Carrusel en tres tamaños: cuadrado 1:1, oficial 4:5 (por defecto) e historias 9:16', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  const o = conOpenAI();
  try {
    const pedir = (forma) => S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', prompt: 'Café', tamano: 'carrusel', forma, lamina: { n: 1, total: 3 } });
    await pedir('cuadrado'); await pedir(undefined); await pedir('historia');
    const [c, of, h] = o.pedidos;
    assert.equal(c.cuerpo.size, '1024x1024'); assert.match(c.cuerpo.prompt, /carrusel cuadrado/);
    assert.equal(of.cuerpo.size, '1088x1360'); assert.match(of.cuerpo.prompt, /4:5/);
    assert.equal(h.cuerpo.size, '1088x1920'); assert.match(h.cuerpo.prompt, /carrusel de historias/);
    assert.match(h.cuerpo.prompt, /lámina 1 de 3/);
  } finally { o.fin(); }
});

test('Generador: con un plan aprobado cada lámina lleva su texto exacto y el resumen de las demás', async () => {
  process.env.OPENAI_API_KEY = 'prueba-sin-uso';
  S.reiniciar({ datos: {} });
  const o = conOpenAI();
  try {
    const post = { titulo: 'Gancho A', contexto: 'Copy del post' };
    const plan = { laminas: [
      { n: 1, tipo: 'portada', titular: 'Gancho A', apoyo: 'Apoyo uno', visual: 'Visual uno' },
      { n: 2, tipo: 'dato', titular: 'Titular DOS', apoyo: 'Apoyo dos', visual: 'Visual dos' },
      { n: 3, tipo: 'cta', titular: 'Titular TRES', apoyo: '', visual: '' },
    ] };
    const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-imagen', cliente: 'demo', tamano: 'carrusel', lamina: { n: 2, total: 3 }, post, plan });
    assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
    const p = o.pedidos[0].cuerpo.prompt;
    assert.match(p, /titular «Titular DOS»; línea de apoyo «Apoyo dos»/);
    assert.match(p, /Idea visual de esta lámina: Visual dos/);
    assert.match(p, /1: «Gancho A» \| 3: «Titular TRES»/);
    assert.match(p, /Tipo DATO O LISTA/);
    assert.doesNotMatch(p, /Desarrolla el punto/);
  } finally { o.fin(); }
});
