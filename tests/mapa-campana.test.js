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
    const encima = a.x < b.x + M.anchoDe(b) && b.x < a.x + M.anchoDe(a) && a.y < b.y + M.altoDe(b) && b.y < a.y + M.altoDe(a);
    assert.ok(!encima, `${a.tipo} y ${b.tipo} se enciman`);
  }
});

test('Mapa: trae todos los anuncios a UNA tarjeta (las etapas van dentro) y el contenido sin repetir', () => {
  const MC = require('../js/mapa-campana.js');
  const mapa = MC.mapaVacio('Producto X');
  const piezas = {
    anuncios: [{ id: 'a1', fase: 'adquisicion' }, { id: 'a2', fase: 'conversion' }, { id: 'a3', fase: 'adquisicion' }],
    contenido: [{ id: 'c-1' }, { id: 'c-2' }]
  };
  assert.strictEqual(MC.traerPiezas(mapa, piezas), 5);
  const anuncios = mapa.nodos.filter(n => n.tipo === 'anuncios');
  assert.strictEqual(anuncios.length, 1);
  assert.deepStrictEqual(anuncios[0].piezas, ['a1', 'a2', 'a3']);
  assert.deepStrictEqual(mapa.nodos.find(n => n.tipo === 'contenido').piezas, ['c-1', 'c-2']);
  assert.strictEqual(MC.traerPiezas(mapa, piezas), 0);
  assert.strictEqual(mapa.nodos.length, 3);
});

test('Mapa: un mapa viejo con 3 tarjetas de anuncios se junta en una sola', () => {
  const m = MC_mapaViejo();
  assert.strictEqual(M.migrar(m), true);
  const an = m.nodos.filter(n => n.tipo === 'anuncios');
  assert.strictEqual(an.length, 1);
  assert.deepStrictEqual(an[0].piezas, ['a1', 'a2', 'a3']);
  assert.strictEqual(m.nodos.find(n => n.tipo === 'objetivo').de, an[0].id);
  assert.strictEqual(M.migrar(m), false);
});
function MC_mapaViejo() {
  const m = { nodos: [{ id: 'raiz', tipo: 'producto', de: '', x: 0, y: 0, titulo: 'P' }] };
  ['a1', 'a2', 'a3'].forEach((id, i) => m.nodos.push({ id: 'n' + i, tipo: 'anuncios', de: 'raiz', x: 300, y: i * 100, titulo: 'Anuncios · X', piezas: [id] }));
  m.nodos.push({ id: 'ob', tipo: 'objetivo', de: 'n2', x: 600, y: 200, titulo: 'Objetivo' });
  return m;
}

test('Mapa: acomodar no encima tarjetas y lineaEstado junta estado y fecha', () => {
  const m = MC_mapaViejo(); M.migrar(m);
  M.crearNodo(m, 'raiz', 'contenido', { });
  M.acomodar(m);
  for (let i = 0; i < m.nodos.length; i++) for (let j = i + 1; j < m.nodos.length; j++) {
    const a = m.nodos[i], b = m.nodos[j];
    const encima = a.x < b.x + M.anchoDe(b) && b.x < a.x + M.anchoDe(a) && a.y < b.y + M.altoDe(b) && b.y < a.y + M.altoDe(a);
    assert.ok(!encima, `${a.tipo} y ${b.tipo} se enciman`);
  }
  assert.strictEqual(M.lineaEstado({ estado: 'proceso', fecha: '2026-12-11' }).startsWith('En proceso · '), true);
  assert.strictEqual(M.lineaEstado({ estado: 'idea', extra: 'Post' }), 'Idea');
});

test('Mapa: el catálogo de objetivos de Meta trae los 6 con subobjetivos y coincide con los de la página', () => {
  assert.deepStrictEqual(M.META_OBJ.map(o => o.k), ['reconocimiento', 'trafico', 'interaccion', 'leads', 'promocion_app', 'ventas']);
  M.META_OBJ.forEach(o => assert.ok(o.s.length >= 2, o.k));
});

test('Tu ecosistema completo: cada producto tiene su propio ecosistema y lo revuelto se reparte', () => {
  const m = M.mapaVacio('Tu ecosistema completo');
  // de antes: todo revuelto pegado a la raíz
  const an = M.agregarHijo(m, 'raiz', 'anuncios'); an.piezas = ['a1', 'a2'];
  const co = M.agregarHijo(m, 'raiz', 'contenido'); co.piezas = ['c-1'];
  assert.strictEqual(M.hayRevueltas(m), true);
  const piezas = {
    anuncios: [{ id: 'a1', producto: 'p1' }, { id: 'a2', producto: 'p2' }],
    contenido: [{ id: 'c-1', producto: 'p1' }, { id: 'c-2', producto: '' }]
  };
  const n = M.traerPiezasPorProducto(m, piezas, [{ id: 'p1', label: 'Curso' }, { id: 'p2', label: 'Asesoría' }]);
  assert.strictEqual(n, 4);
  const prods = m.nodos.filter(n => n.tipo === 'producto' && n.id !== 'raiz');
  assert.deepStrictEqual(prods.map(p => p.titulo), ['Curso', 'Asesoría', 'Sin producto']);
  const de = (pid, tipo) => m.nodos.find(x => x.tipo === tipo && x.de === prods.find(p => p.producto === pid).id).piezas;
  assert.deepStrictEqual(de('p1', 'anuncios'), ['a1']);
  assert.deepStrictEqual(de('p2', 'anuncios'), ['a2']);
  assert.deepStrictEqual(de('p1', 'contenido'), ['c-1']);
  assert.deepStrictEqual(de('', 'contenido'), ['c-2']);
  // ya no hay tarjetas revueltas pegadas a la raíz, y no se repite nada al volver a traer
  assert.strictEqual(m.nodos.some(x => x.de === 'raiz' && (x.tipo === 'anuncios' || x.tipo === 'contenido')), false);
  assert.strictEqual(M.traerPiezasPorProducto(m, piezas, []), 0);
});

test('Mapa: las historias tienen su propia tarjeta y salen de la de contenido', () => {
  const M = require('../js/mapa-campana.js');
  const m = M.mapaVacio('Producto');
  const cont = M.agregarHijo(m, 'raiz', 'contenido', {});
  cont.piezas = ['c-a1', 'c-h9']; // c-h9 era una historia conectada antes de separarlas
  M.traerPiezas(m, {
    contenido: [{ id: 'c-a1' }],
    historias: [{ id: 'h-h9' }, { id: 'h-h10' }]
  });
  const hist = m.nodos.find((n) => n.tipo === 'historias');
  assert.ok(hist, 'se crea la tarjeta de historias');
  assert.deepEqual(hist.piezas.sort(), ['h-h10', 'h-h9']);
  assert.deepEqual(cont.piezas, ['c-a1']);
});

test('alinear: respeta quién cuelga de quién y el orden, y quita encimados', () => {
  const m = M.mapaVacio('P');
  const a = M.agregarHijo(m, 'raiz', 'contenido', {});
  const b = M.agregarHijo(m, 'raiz', 'anuncios', {});
  const obj = M.agregarHijo(m, b.id, 'objetivo', {});
  a.x = 330; a.y = 500; b.x = 345; b.y = 505; // encimados, b queda debajo de a
  const antes = m.nodos.map(n => n.id + '>' + n.de).join('|');
  M.alinear(m, {});
  assert.equal(m.nodos.map(n => n.id + '>' + n.de).join('|'), antes);
  assert.equal(a.x, b.x);
  assert.ok(b.y >= a.y + M.altoDe(a));
  assert.ok(obj.x > b.x);
});

test('Ecosistema 366: junta links y secuencias, deja lo que falta como próximamente y no se repite', () => {
  const m = M.mapaVacio('Mi negocio');
  const eco = { web: { landing: 'sitio.com/lp', pago: 'https://pago.com', gracias: '' }, secuencias: [
    { titulo: 'Seguimiento del demo', activa: 'inicia la demo', mensajes: ['💬 A', '➕ B'] },
    { titulo: 'Seguimiento de la compra', activa: 'compra', mensajes: ['💬 C'] },
    { titulo: 'Prospectos del CRM', activa: 'responden', mensajes: ['💬 D'] }] };
  assert.strictEqual(M.armarEcosistema(m, eco), true);
  assert.strictEqual(M.armarEcosistema(m, eco), false, 'la segunda vez no cambia nada');
  const por = (t) => m.nodos.find((n) => n.tipo === t);
  ['contenido', 'historias', 'anuncios'].forEach((t) => assert.ok(por(t).prox, t + ' queda como próximamente'));
  assert.strictEqual(por('landing').link, 'https://sitio.com/lp');
  assert.strictEqual(por('landing').prox, false);
  assert.strictEqual(por('pago').link, 'https://pago.com');
  assert.ok(por('gracias').prox && por('acceso').prox, 'sin link = próximamente');
  const seq = (t) => m.nodos.find((n) => n.titulo === t);
  const tipoPadre = (n) => m.nodos.find((x) => x.id === n.de).tipo;
  assert.strictEqual(tipoPadre(seq('Seguimiento del demo')), 'landing');
  assert.strictEqual(tipoPadre(seq('Seguimiento de la compra')), 'acceso');
  assert.strictEqual(tipoPadre(seq('Prospectos del CRM')), 'objetivo');
  eco.secuencias.pop();
  assert.strictEqual(M.armarEcosistema(m, eco), true);
  assert.strictEqual(m.nodos.filter((n) => n.tipo === 'seg_wa').length, 2, 'la secuencia quitada sale del mapa');
});

test('conexiones: una tarjeta puede llevar a varias (tambien) y quitarNodo limpia esos enlaces', () => {
  const M = require('../js/mapa-campana.js');
  const mapa = M.mapaVacio('X');
  const land = M.crearNodo(mapa, 'raiz', 'landing', {});
  const wa = M.crearNodo(mapa, 'raiz', 'whatsapp', {});
  const pago = mapa.nodos.find((n) => n.tipo === 'pago');
  wa.tambien = [land.id];
  const lineas = M.conexiones(mapa);
  assert.ok(lineas.some((l) => l.hijo === wa.id && l.padre === land.id && l.extra));
  M.quitarNodo(mapa, land.id);
  assert.equal(wa.tambien, undefined);
  assert.ok(pago);
});

test('alinear: no junta todo, solo iguala lo que casi está alineado', () => {
  const m = M.mapaVacio('P');
  const a = { id: 'a', tipo: 'landing', titulo: 'L', de: 'raiz', x: 0, y: 0 };
  const b = { id: 'b', tipo: 'pago', titulo: 'P', de: 'a', x: 0, y: 0 };
  m.nodos.push(a, b);
  a.x = 500; a.y = 270; b.x = 900; b.y = 258; // b está un poco arriba y muy lejos a la derecha
  M.alinear(m, {});
  assert.ok(b.x - a.x >= 300, 'no se juntan');
  assert.equal(M.altoDe(a) / 2 + a.y, M.altoDe(b) / 2 + b.y, 'quedan alineadas por el centro');
});

test('descendientes: trae todo lo que cuelga de una tarjeta', () => {
  const m = M.mapaVacio('P');
  const a = { id: 'a', tipo: 'landing', titulo: 'L', de: 'raiz', x: 0, y: 0 };
  const b = { id: 'b', tipo: 'pago', titulo: 'P', de: 'a', x: 0, y: 0 };
  const c = { id: 'c', tipo: 'gracias', titulo: 'G', de: 'b', x: 0, y: 0 };
  m.nodos.push(a, b, c);
  assert.deepEqual(M.descendientes(m, a.id).sort(), [b.id, c.id].sort());
  assert.deepEqual(M.descendientes(m, c.id), []);
});

test('Mapa de campaña: un anuncio nuevo del producto se conecta solo a la tarjeta de anuncios de ese producto', () => {
  const m = M.mapaVacio('Todo');
  const prod = M.crearNodo(m, 'raiz', 'producto', { titulo: 'Visionaria' });
  const an = M.crearNodo(m, prod.id, 'anuncios', {});
  an.piezas = ['a1'];
  const piezas = { anuncios: [{ id: 'a1', producto: 'v' }, { id: 'a2', producto: 'v' }, { id: 'a3', producto: 'otro' }, { id: 'a4', producto: '' }] };
  const n = M.conectarFaltantes(m, piezas, [{ id: 'v', label: 'Visionaria' }]);
  assert.strictEqual(n, 1);
  assert.deepStrictEqual(an.piezas, ['a1', 'a2']);
  assert.strictEqual(M.conectarFaltantes(m, piezas, [{ id: 'v', label: 'Visionaria' }]), 0);
});
