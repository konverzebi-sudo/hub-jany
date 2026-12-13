// Menú del "+" de cada tarjeta del Mapa de campaña.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/mapa-campana.js');

test('el producto ofrece el menú completo, en este orden (Pixel e Inversión van en Objetivo y Landing)', () => {
  assert.deepStrictEqual(M.TIPOS.producto.hijos, [
    'anuncios', 'contenido', 'historias', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'
  ]);
});

test('Objetivo y Landing ofrecen Pixel e Inversión', () => {
  assert.ok(M.TIPOS.objetivo.hijos.includes('pixel') && M.TIPOS.objetivo.hijos.includes('inversion'));
  assert.ok(M.TIPOS.landing.hijos.includes('pixel') && M.TIPOS.landing.hijos.includes('inversion'));
});

test('Landing page agrega su secuencia: landing → pago → gracias → acceso', () => {
  const m = M.mapaVacio('Producto');
  assert.ok(M.agregarHijo(m, 'raiz', 'landing'));
  assert.deepStrictEqual(m.nodos.map(n => n.tipo), ['producto', 'landing', 'pago', 'gracias', 'acceso']);
});

test('desde el producto se pueden agregar WhatsApp, correo y método de pago', () => {
  const m = M.mapaVacio('Producto');
  ['camp_wa', 'camp_correo', 'metodo_pago'].forEach(t => {
    assert.ok(M.agregarHijo(m, 'raiz', t), 'debe agregar ' + t);
  });
  assert.deepStrictEqual(m.nodos.map(n => n.tipo), ['producto', 'camp_wa', 'camp_correo', 'metodo_pago']);
});

test('Pixel e Inversión cuelgan del Objetivo, no del producto', () => {
  const m = M.mapaVacio('Producto');
  const ob = M.agregarHijo(m, 'raiz', 'anuncios');
  const obj = M.agregarHijo(m, ob.id, 'objetivo', {});
  assert.ok(M.agregarHijo(m, obj.id, 'pixel', {}));
  assert.ok(M.agregarHijo(m, obj.id, 'inversion', {}));
  assert.equal(M.agregarHijo(m, 'raiz', 'pixel'), null);
});

test('los nuevos tipos no aceptan hijos que no les toca', () => {
  const m = M.mapaVacio('Producto');
  const px = M.agregarHijo(m, 'raiz', 'metodo_pago');
  assert.equal(M.agregarHijo(m, px.id, 'anuncios'), null);
});

test('el menú puede agregar cualquier tarjeta debajo de otra (crearNodo no revisa la regla)', () => {
  const m = M.mapaVacio('Producto');
  const px = M.crearNodo(m, 'raiz', 'pixel', {});
  assert.ok(px && px.de === 'raiz');
  const ob = M.crearNodo(m, px.id, 'objetivo', {});
  assert.ok(ob && ob.de === px.id);
});

test('unir tarjetas libremente sin crear ciclos', () => {
  const m = M.mapaVacio('Producto');
  const a = M.crearNodo(m, 'raiz', 'anuncios', {});
  const o = M.crearNodo(m, a.id, 'objetivo', {});
  const b = M.crearNodo(m, 'raiz', 'anuncios', {});
  assert.ok(M.puedeUnir(m, o.id, b.id), 'el objetivo puede pasar a otra campaña');
  assert.equal(M.puedeUnir(m, a.id, o.id), false, 'la campaña no puede colgar de su propio objetivo');
  assert.equal(M.puedeUnir(m, a.id, a.id), false, 'nada se une a sí mismo');
});

test('SUGERIDOS: Pixel primero en Landing y WhatsApp ofrece seguimiento', () => {
  assert.equal(M.SUGERIDOS.landing[0], 'pixel');
  assert.deepStrictEqual(M.SUGERIDOS.whatsapp, ['seg_wa']);
  assert.deepStrictEqual(M.SUGERIDOS.objetivo.slice(0, 1), ['pixel']);
});
