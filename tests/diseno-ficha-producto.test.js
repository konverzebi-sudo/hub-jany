// Jefe de Diseño con IA: con un producto o campaña elegidos (pastilla de foco o @), el chat recibe su ficha del
// Jefe 366 y del Jefe de Temporada. Sin elección, el contexto es el de siempre (solo ADN). Sin red ni costos.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');

const USO = { input_tokens: 100, output_tokens: 40, cache_creation_input_tokens: 200, cache_read_input_tokens: 5000 };
const DATOS = {
  'demo:brand-book.identidad': { nombre: 'Negocio Demo', giro: 'Cafetería' },
  'demo:catalogo-productos': [{ id: 'p1', uid: 'u1', nombre: 'Taller IA', tipo: 'servicio' }],
  'demo:brand-book.366-producto': { lista: [{ uid: 'u1', nombre: 'Taller IA', que_vendemos: 'FICHA-PRODUCTO-XYZ' }] },
  'demo:brand-book.366-comunicacion': { lista: [{ producto_uid: 'u1', nombre: 'Taller IA', posicionamiento: 'POSICIONAMIENTO-XYZ' }] },
  'demo:brand-book.366-perfil-cliente': { lista: [
    { nombre: 'Dueña de negocio', producto_relacionado: 'Taller IA', miedo_deseo: 'MIEDO-XYZ' },
    { nombre: 'Otro perfil', producto_relacionado: 'Otro producto', miedo_deseo: 'PERFIL-AJENO-XYZ' },
  ] },
  'demo:temporada-campanas': [{ id: 'c1', nombre: 'Campaña NAVIDAD-XYZ', temporada: 'Navidad', producto_nombre: 'Taller IA', producto_origen: 'catalogo' }],
  'otro:brand-book.366-producto': { lista: [{ nombre: 'Taller IA', que_vendemos: 'FICHA-DE-OTRO-CLIENTE-XYZ' }] },
};

async function chat(extra) {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON('ok', USO) });
  const r = await S.llamar('api/consultor-financiero.js', Object.assign({ agente: 'diseno', cliente: 'demo', messages: [{ role: 'user', content: 'hola' }] }, extra || {}));
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  return JSON.stringify(S.enviados[0].system);
}

test('Diseño: con un producto elegido recibe su ficha 366 (producto, comunicación y perfil del cliente)', async () => {
  const system = await chat({ producto_id: 'p1' });
  assert.match(system, /es la base de todo lo que diseñes/);
  assert.match(system, /FICHA-PRODUCTO-XYZ/);
  assert.match(system, /POSICIONAMIENTO-XYZ/);
  assert.match(system, /MIEDO-XYZ/);
});

test('Diseño: del perfil de cliente solo entra el que es de ese producto', async () => {
  const system = await chat({ producto_id: 'p1' });
  assert.doesNotMatch(system, /PERFIL-AJENO-XYZ/);
});

test('Diseño: con una campaña elegida recibe la ficha de la campaña', async () => {
  const system = await chat({ campana_id: 'c1' });
  assert.match(system, /CAMPAÑA DE TEMPORADA ELEGIDA/);
  assert.match(system, /NAVIDAD-XYZ/);
});

test('Diseño: sin producto ni campaña el contexto es el de siempre (solo ADN)', async () => {
  const system = await chat();
  assert.match(system, /Negocio Demo/);
  assert.doesNotMatch(system, /es la base de todo lo que diseñes/);
  assert.doesNotMatch(system, /FICHA-PRODUCTO-XYZ/);
});

test('Diseño: un producto que no existe no rompe el chat y sigue con el ADN', async () => {
  const system = await chat({ producto_id: 'no-existe', campana_id: 'tampoco' });
  assert.match(system, /Negocio Demo/);
  assert.doesNotMatch(system, /es la base de todo lo que diseñes/);
});

test('Diseño: la ficha de otro cliente nunca entra', async () => {
  const system = await chat({ producto_id: 'p1' });
  assert.doesNotMatch(system, /FICHA-DE-OTRO-CLIENTE-XYZ/);
});

test('Diseño: @Jefe de Finanzas pasa lo que ese Jefe tiene guardado', async () => {
  S.reiniciar({ datos: { ...DATOS, 'demo:financiero-calculadora': { margen: 'MARGEN-XYZ' } }, respuesta: S.respuestaJSON('ok', USO) });
  const r = await S.llamar('api/consultor-financiero.js', { agente: 'diseno', cliente: 'demo', messages: [{ role: 'user', content: 'hola' }], menciones: [{ tipo: 'jefe', id: 'jefe-financiero', nombre: 'Jefe de Finanzas' }] });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.match(JSON.stringify(S.enviados[0].system), /MARGEN-XYZ/);
});

test('Diseño: @producto manda sobre la pastilla', async () => {
  const system = await chat({ campana_id: 'c1', menciones: [{ tipo: 'producto', id: 'p1', nombre: 'Taller IA' }] });
  assert.match(system, /FICHA-PRODUCTO-XYZ/);
  assert.doesNotMatch(system, /NAVIDAD-XYZ/);
});

test('Finanzas: con un producto en el foco recibe su ficha 366 y con @Jefe lo que ese Jefe guardó', async () => {
  S.reiniciar({ datos: { ...DATOS, 'demo:radar-mis-numeros': { dato: 'NUMERO-FARO-XYZ' } }, respuesta: S.respuestaJSON('ok', USO) });
  const r = await S.llamar('api/consultor-financiero.js', {
    cliente: 'demo', messages: [{ role: 'user', content: 'hola' }],
    datosCalculadora: { foco: { tipo: 'producto', id: 'p1', nombre: 'Taller IA' } },
    menciones: [{ tipo: 'jefe', id: 'jefe-radar', nombre: 'Jefe del Faro' }],
  });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const system = JSON.stringify(S.enviados[0].system);
  assert.match(system, /FICHA-PRODUCTO-XYZ/);
  assert.match(system, /NUMERO-FARO-XYZ/);
});

test('Finanzas: sin foco ni @ no agrega ficha', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON('ok', USO) });
  await S.llamar('api/consultor-financiero.js', { cliente: 'demo', messages: [{ role: 'user', content: 'hola' }], datosCalculadora: { foco: { tipo: 'producto', id: 'all' } } });
  assert.doesNotMatch(JSON.stringify(S.enviados[0].system), /FICHA-PRODUCTO-XYZ/);
});

test('Optimización (Meta Ads): @Jefe de Anuncios pasa lo que ese Jefe guardó', async () => {
  S.reiniciar({ datos: { ...DATOS, 'demo:agente-anuncios': { nota: 'ANUNCIO-XYZ' } }, respuesta: S.respuestaJSON('<html></html>', USO) });
  const r = await S.llamar('api/consultor-financiero.js', {
    agente: 'metaads', cliente: 'demo', reporteCsv: 'a,b\n1,2', messages: [{ role: 'user', content: 'analiza' }],
    menciones: [{ tipo: 'jefe', id: 'jefe-anuncios', nombre: 'Jefe de Anuncios' }],
  });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.match(JSON.stringify(S.enviados[0].system), /ANUNCIO-XYZ/);
});
