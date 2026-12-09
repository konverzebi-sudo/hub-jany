const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/mapa-campana.js');

test('Mapa de campaña: arranca con el producto como raíz', () => {
  const m = M.mapaVacio('Curso X');
  assert.strictEqual(m.nodos.length, 1);
  assert.strictEqual(m.nodos[0].id, 'raiz');
  assert.strictEqual(m.nodos[0].titulo, 'Curso X');
});

test('Mapa de campaña: una Landing agrega sola pago, gracias y acceso en cadena', () => {
  const m = M.mapaVacio('X');
  const an = M.agregarHijo(m, 'raiz', 'anuncios', { fase: 'adquisicion' });
  const ob = M.agregarHijo(m, an.id, 'objetivo', { objetivo: 'ventas' });
  const la = M.agregarHijo(m, ob.id, 'landing');
  const tipos = m.nodos.map(n => n.tipo);
  assert.deepStrictEqual(tipos, ['producto', 'anuncios', 'objetivo', 'landing', 'pago', 'gracias', 'acceso']);
  const pago = m.nodos.find(n => n.tipo === 'pago');
  const gracias = m.nodos.find(n => n.tipo === 'gracias');
  const acceso = m.nodos.find(n => n.tipo === 'acceso');
  assert.strictEqual(pago.de, la.id);
  assert.strictEqual(gracias.de, pago.id);
  assert.strictEqual(acceso.de, gracias.id);
  assert.strictEqual(M.conexiones(m).length, 6);
});

test('Mapa de campaña: solo se agrega lo que sigue en el ecosistema', () => {
  const m = M.mapaVacio('X');
  assert.strictEqual(M.agregarHijo(m, 'raiz', 'pago'), null);
  assert.strictEqual(M.agregarHijo(m, 'no-existe', 'anuncios'), null);
  const c = M.agregarHijo(m, 'raiz', 'contenido');
  assert.ok(M.agregarHijo(m, c.id, 'anuncios'));
});

test('Mapa de campaña: quitar una tarjeta quita lo que cuelga de ella, nunca la raíz', () => {
  const m = M.mapaVacio('X');
  const an = M.agregarHijo(m, 'raiz', 'anuncios');
  const ob = M.agregarHijo(m, an.id, 'objetivo');
  M.agregarHijo(m, ob.id, 'whatsapp');
  M.quitarNodo(m, an.id);
  assert.deepStrictEqual(m.nodos.map(n => n.id), ['raiz']);
  M.quitarNodo(m, 'raiz');
  assert.strictEqual(m.nodos.length, 1);
});

test('Mapa de campaña: las tarjetas nuevas no se enciman', () => {
  const m = M.mapaVacio('X');
  const a1 = M.agregarHijo(m, 'raiz', 'anuncios');
  const a2 = M.agregarHijo(m, 'raiz', 'anuncios');
  const o1 = M.agregarHijo(m, a1.id, 'objetivo');
  const o2 = M.agregarHijo(m, a2.id, 'objetivo');
  M.agregarHijo(m, o1.id, 'landing');
  M.agregarHijo(m, o1.id, 'whatsapp');
  M.agregarHijo(m, o2.id, 'landing');
  const g = m.nodos.filter(n => n.tipo === 'gracias')[0];
  M.agregarHijo(m, g.id, 'seg_correo');
  for (let i = 0; i < m.nodos.length; i++) for (let j = i + 1; j < m.nodos.length; j++) {
    const a = m.nodos[i], b = m.nodos[j];
    const encima = Math.abs(a.x - b.x) < M.ANCHO && Math.abs(a.y - b.y) < M.ALTO;
    assert.ok(!encima, `${a.tipo} y ${b.tipo} se enciman`);
  }
});
