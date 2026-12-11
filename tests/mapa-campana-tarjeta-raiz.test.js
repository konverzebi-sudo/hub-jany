// Menú del "+" de cada tarjeta del Mapa de campaña.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/mapa-campana.js');

test('el producto ofrece el menú completo, en este orden (Pixel e Inversión van en Objetivo y Landing)', () => {
  assert.deepStrictEqual(M.TIPOS.producto.hijos, [
    'anuncios', 'contenido', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'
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
