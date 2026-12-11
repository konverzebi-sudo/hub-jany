// Director de video con imágenes: arma el prompt final y dice qué imágenes usar y cuáles faltan.
// Solo texto: no genera video ni imágenes. Sin red ni costos.
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./helpers/simulador');

const USO = { input_tokens: 100, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const DATOS = {
  'demo:brand-book.identidad': { nombre: 'Negocio Demo', giro: 'Cafetería' },
  'demo:catalogo-productos': [{ id: 'p1', nombre: 'Taller IA' }],
};
const IMG = { mediaType: 'image/jpeg', data: 'AAAA' };
const salida = (extra) => JSON.stringify(Object.assign({
  concepto: 'El café que despierta la mañana',
  prompt: 'Video vertical 9:16 de 6 segundos. Parte de la imagen 1.',
  imagenes_usar: [{ n: 1, para: 'punto de partida' }],
  imagenes_descartadas: [{ n: 2, por_que: 'borrosa' }],
  imagenes_faltantes: [{ titulo: 'Fondo de cafetería', por_que: 'escena final', prompt_imagen: 'Cafetería luminosa, vertical' }],
  nota: '',
}, extra || {}));
const pedir = (cuerpo) => S.llamar('api/consultor-financiero.js', Object.assign({ agente: 'diseno-prompt-video', cliente: 'demo', contexto: 'Anunciar el café de la casa' }, cuerpo || {}));

test('Prompt de video: devuelve prompt, imágenes a usar, descartadas y faltantes', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida(), USO) });
  const r = await pedir({ imagenes: [IMG, IMG] });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const x = r.cuerpo.resultado;
  assert.match(x.prompt, /9:16/);
  assert.deepEqual(x.imagenes_usar.map((i) => i.n), [1]);
  assert.deepEqual(x.imagenes_descartadas.map((i) => i.n), [2]);
  assert.equal(x.imagenes_faltantes.length, 1);
  assert.equal(r.cuerpo.imagenesRecibidas, 2);
});

test('Prompt de video: numera las imágenes y manda el contexto de la marca', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida(), USO) });
  await pedir({ imagenes: [IMG, IMG] });
  const enviado = JSON.stringify(S.enviados[0]);
  assert.match(enviado, /Imagen 1:/);
  assert.match(enviado, /Imagen 2:/);
  assert.match(enviado, /Anunciar el café de la casa/);
  assert.match(enviado, /Negocio Demo/);
});

test('Prompt de video: ignora números de imagen que no existen y limita los faltantes a 3', async () => {
  const cuatro = Array.from({ length: 4 }, (_, i) => ({ titulo: `Falta ${i}`, por_que: 'x', prompt_imagen: 'p' }));
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida({ imagenes_usar: [{ n: 1, para: 'a' }, { n: 9, para: 'no existe' }], imagenes_faltantes: cuatro }), USO) });
  const r = await pedir({ imagenes: [IMG] });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual(r.cuerpo.resultado.imagenes_usar.map((i) => i.n), [1]);
  assert.equal(r.cuerpo.resultado.imagenes_faltantes.length, 3);
});

test('Prompt de video: sin imágenes también funciona (solo texto)', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida({ imagenes_usar: [], imagenes_descartadas: [] }), USO) });
  const r = await pedir({});
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.imagenesRecibidas, 0);
  assert.match(JSON.stringify(S.enviados[0]), /no subió imágenes/);
});

test('Prompt de video: sin contexto responde 400 y no llama a la IA', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida(), USO) });
  const r = await pedir({ contexto: '   ' });
  assert.equal(r.codigo, 400);
  assert.equal(S.enviados.length, 0);
});

test('Prompt de video: si la IA no devuelve JSON válido responde 502', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON('esto no es json', USO) });
  const r = await pedir({});
  assert.equal(r.codigo, 502);
});

test('Prompt de video: el video de referencia llega como fotogramas en orden, con su duración', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida({ imagenes_usar: [], imagenes_descartadas: [] }), USO) });
  const cuadros = Array.from({ length: 7 }, () => ({ mediaType: 'image/jpeg', data: 'BBBB' }));
  const r = await pedir({ imagenes: [], videos: [{ segundos: 12, fotogramas: cuadros }] });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const contenido = S.enviados[0].messages[0].content;
  assert.match(JSON.stringify(contenido), /Video de referencia de IDEA 1 \(dura 12 s\)/);
  assert.match(JSON.stringify(contenido), /1 video\(s\) de referencia/);
  assert.equal(contenido.filter((c) => c.type === 'image').length, 5, 'máximo 5 fotogramas por video');
  assert.equal(r.cuerpo.imagenesRecibidas, 0, 'los fotogramas no cuentan como imágenes numeradas');
});

test('Prompt de video: un video sin fotogramas se avisa y no rompe nada', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida(), USO) });
  const r = await pedir({ videos: [{ segundos: 5, fotogramas: [] }] });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.match(JSON.stringify(S.enviados[0]), /no se pudieron sacar fotogramas/);
});

test('Prompt de video: ideas y videos que deben salir llegan etiquetados por separado', async () => {
  S.reiniciar({ datos: DATOS, respuesta: S.respuestaJSON(salida(), USO) });
  const cuadro = { mediaType: 'image/jpeg', data: 'CCCC' };
  const r = await pedir({
    imagenes: [{ mediaType: 'image/png', data: 'AAAA' }],
    ideas: [{ mediaType: 'image/jpeg', data: 'IIII' }],
    videos: [{ segundos: 6, fotogramas: [cuadro] }],
    videos_salen: [{ segundos: 9, fotogramas: [cuadro] }],
  });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const texto = JSON.stringify(S.enviados[0].messages[0].content);
  assert.match(texto, /Imagen de IDEA 1 \(solo inspiración/);
  assert.match(texto, /Video de referencia de IDEA 1 \(dura 6 s\)/);
  assert.match(texto, /Video que DEBE SALIR en el video[^"]*\(dura 9 s\)/);
  assert.match(texto, /Subió 1 video\(s\) que DEBEN SALIR/);
  assert.match(texto, /Recibes 1 imagen\(es\)/, 'la imagen que sale se cuenta como numerada, la de idea no');
});
