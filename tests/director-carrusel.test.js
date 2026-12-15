// Director de carrusel: el plan de contenido (estructura, gancho y texto de cada lámina) sale ANTES de diseñar,
// con la ficha del producto, y las láminas se diseñan con ese texto exacto. Sin red ni costos.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');
const fs = require('node:fs');
const path = require('node:path');

const USO = { input_tokens: 100, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const DATOS = {
  'demo:brand-book.identidad': { nombre: 'Negocio Demo', giro: 'Cafetería' },
  'demo:catalogo-productos': [{ id: 'p1', nombre: 'Taller IA' }],
  'demo:brand-book.366-producto': { lista: [{ nombre: 'Taller IA', que_vendemos: 'FICHA-PRODUCTO-XYZ' }] },
};
const planDe = (n) => JSON.stringify({
  estructura: 'Lista de valor', por_que: 'es una lista',
  ganchos: [{ texto: 'Gancho A', formula: 'curiosidad', elegido: true }, { texto: 'Gancho B', formula: 'número', elegido: false }],
  laminas: Array.from({ length: n }, (_, i) => ({ n: i + 1, tipo: i === 0 ? 'portada' : i === n - 1 ? 'cta' : 'texto', titular: `Titular ${i + 1}`, apoyo: `Apoyo ${i + 1}`, visual: `Visual ${i + 1}`, idea: `Idea ${i + 1}` })),
  caption: 'Caption', cambios: [],
});

test('Director: devuelve un plan con el número exacto de láminas y usa la ficha del producto', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(planDe(5), USO) });
  const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-plan', cliente: 'demo', laminas: 5, post: { titulo: 'Apps de IA', contexto: 'ChatGPT, Canva, Notion' }, producto_id: 'p1' });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.plan.laminas.length, 5);
  assert.equal(r.cuerpo.plan.laminas[0].titular, 'Titular 1');
  assert.equal(r.cuerpo.plan.ganchos.filter((g) => g.elegido).length, 1);
  const enviado = JSON.stringify(S.enviados[0]);
  assert.match(enviado, /FICHA-PRODUCTO-XYZ/);
  assert.match(enviado, /Número EXACTO de láminas: 5/);
  assert.match(enviado, /Apps de IA/);
});

test('Director: con retro manda el plan anterior y la retro', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(planDe(4), USO) });
  const anterior = JSON.parse(planDe(4));
  const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-plan', cliente: 'demo', laminas: 4, post: { titulo: 'Apps de IA' }, retro: 'RETRO-XYZ más concreto', planAnterior: anterior });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const enviado = JSON.stringify(S.enviados[0]);
  assert.match(enviado, /RETRO-XYZ/);
  assert.match(enviado, /Titular 2/);
});

test('Director: si el modelo no cumple el número de láminas o el formato, avisa y no inventa', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(planDe(3), USO) });
  const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-plan', cliente: 'demo', laminas: 5, post: { titulo: 'Apps de IA' } });
  assert.equal(r.codigo, 502);
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON('esto no es json', USO) });
  const r2 = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-plan', cliente: 'demo', laminas: 5, post: { titulo: 'Apps de IA' } });
  assert.equal(r2.codigo, 502);
});

test('Director: sin idea ni copy responde 400', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(planDe(5), USO) });
  const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno-plan', cliente: 'demo', laminas: 5, post: {} });
  assert.equal(r.codigo, 400);
});

test('Director: las instrucciones traen las 5 estructuras y las reglas de calidad', () => {
  const d = fs.readFileSync(path.join(__dirname, '..', 'prompts', 'system-prompt-director-carrusel.md'), 'utf-8');
  ['Lista de valor', 'Resultado y prueba', 'Trucos con nombre', 'Opinión sin miedo', 'Paso a paso'].forEach((e) => assert.match(d, new RegExp(e)));
  assert.match(d, /EXACTAMENTE el número de láminas/);
});
