// Referencias de estilo: imagen, video (cuadros en orden) y carrusel (láminas en orden). Sin red ni costos.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');

const USO = { input_tokens: 100, output_tokens: 40 };
const img = (n) => ({ mediaType: 'image/jpeg', data: 'AAAA' + n });

test('estilo: carrusel y video van en orden y con su etiqueta; pide orden y ritmo', async () => {
  S.reiniciar({ datos: {}, respuesta: S.respuestaJSON('Paleta: x', USO) });
  const r = await S.llamar('api/generar-anuncios.js', {
    modo: 'estilo', cliente: 'demo',
    referencias: [
      { tipo: 'imagen', imagenes: [img(1)] },
      { tipo: 'video', imagenes: [img(2), img(3), img(4)], videos: [true, true, true] },
      { tipo: 'carrusel', imagenes: [img(5), img(6)], videos: [false, true] },
    ],
  });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const partes = S.enviados[0].messages[0].content;
  const textos = partes.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
  assert.match(textos, /VIDEO/);
  assert.match(textos, /CARRUSEL de 2 láminas/);
  assert.match(textos, /Lámina 2 \(video\)/);
  assert.match(textos, /orden y el ritmo/);
  assert.equal(partes.filter((p) => p.type === 'image').length, 6);
  const orden = partes.filter((p) => p.type === 'image').map((p) => p.source.data);
  assert.deepEqual(orden, ['AAAA1', 'AAAA2', 'AAAA3', 'AAAA4', 'AAAA5', 'AAAA6']);
});

test('estilo: formato viejo (imagenes) sigue funcionando y exige 3', async () => {
  S.reiniciar({ datos: {}, respuesta: S.respuestaJSON('Paleta: x', USO) });
  const ok = await S.llamar('api/generar-anuncios.js', { modo: 'estilo', cliente: 'demo', imagenes: [img(1), img(2), img(3)] });
  assert.equal(ok.codigo, 200);
  const poco = await S.llamar('api/generar-anuncios.js', { modo: 'estilo', cliente: 'demo', imagenes: [img(1)] });
  assert.equal(poco.codigo, 400);
});
