// Tarjeta raíz del Mapa de campaña: todos los "+" que debe ofrecer el producto.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/mapa-campana.js');

test('la tarjeta del producto ofrece todas las piezas, en este orden', () => {
  assert.deepStrictEqual(M.TIPOS.producto.hijos, [
    'contenido', 'anuncios', 'landing', 'camp_wa', 'camp_correo', 'pixel', 'metodo_pago'
  ]);
});

test('Landing page agrega su secuencia: landing → pago → gracias → acceso', () => {
  const m = M.mapaVacio('Producto');
  const la = M.agregarHijo(m, 'raiz', 'landing');
  assert.ok(la);
  const tipos = m.nodos.map(n => n.tipo);
  assert.deepStrictEqual(tipos, ['producto', 'landing', 'pago', 'gracias', 'acceso']);
});

test('se pueden agregar WhatsApp, correo, pixel y método de pago desde el producto', () => {
  const m = M.mapaVacio('Producto');
  ['camp_wa', 'camp_correo', 'pixel', 'metodo_pago'].forEach(t => {
    assert.ok(M.agregarHijo(m, 'raiz', t), 'debe agregar ' + t);
  });
  assert.deepStrictEqual(m.nodos.map(n => n.tipo), ['producto', 'camp_wa', 'camp_correo', 'pixel', 'metodo_pago']);
});

test('los nuevos tipos no aceptan hijos que no les toca', () => {
  const m = M.mapaVacio('Producto');
  const px = M.agregarHijo(m, 'raiz', 'pixel');
  assert.equal(M.agregarHijo(m, px.id, 'anuncios'), null);
});
