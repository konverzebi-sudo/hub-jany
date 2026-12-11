// Higgsfield (imágenes + prompt -> video): llave, confirmación de costo, tope diario y flujo de subida/pedido/estado.
// Sin red ni costos: Higgsfield va simulado y se revisa lo que se le habría mandado.
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.HF_API_KEY = 'idprueba:secretoprueba';
delete process.env.HF_API_KEY_ID; delete process.env.HF_API_KEY_SECRET;
const S = require('./helpers/simulador');

const IMG = { mediaType: 'image/jpeg', data: 'AAAA' };
const base = { agente: 'diseno-higgsfield', cliente: 'demo', prompt: 'Video vertical del café', imagenes: [IMG] };
const pedir = (cuerpo) => S.llamar('api/consultor-financiero.js', Object.assign({}, base, cuerpo || {}));

// Higgsfield y su almacenamiento, simulados. `opciones.estado` es lo que responde la consulta de estado.
function conHiggsfield(opciones) {
  const o = opciones || {};
  const llamadas = [];
  const fetchBase = global.fetch;
  global.fetch = async (url, op) => {
    const u = String(url);
    const json = (cuerpo, status) => ({ ok: (status || 200) < 400, status: status || 200, json: async () => cuerpo });
    if (u.startsWith('https://s3.fake/')) { llamadas.push({ url: u, op }); return json({}); }
    if (!u.startsWith('https://api.higgsfield.ai/')) return fetchBase(url, op);
    llamadas.push({ url: u, op, cuerpo: op && op.body ? JSON.parse(op.body) : null });
    if (u.endsWith('/models/usage')) return json({}, o.usoStatus || 200);
    if (u.endsWith('/files/generate-upload-url')) return json({ upload_url: 'https://s3.fake/subir', public_url: 'https://cdn.fake/img.jpg', upload_headers: { 'Content-Type': 'image/jpeg' } });
    if (u.includes('/estimate/')) return json({ usd: '0.094' });
    if (u.endsWith('/reference-to-video')) return json({ request_id: 'req-12345678', status: 'queued' });
    if (u.includes('/requests/')) return json(o.estado || { status: 'in_progress' });
    return json({}, 404);
  };
  return { llamadas, restaurar: () => { global.fetch = fetchBase; } };
}

test('Higgsfield: sin llave en el servidor responde 503', async () => {
  const guardada = process.env.HF_API_KEY;
  delete process.env.HF_API_KEY;
  S.reiniciar({ datos: {} });
  const r = await pedir({ accion: 'probar' });
  process.env.HF_API_KEY = guardada;
  assert.equal(r.codigo, 503);
});

test('Higgsfield: probar la conexión es gratis y distingue llave mala', async () => {
  S.reiniciar({ datos: {} });
  let h = conHiggsfield();
  let r = await pedir({ accion: 'probar' });
  assert.equal(r.cuerpo.conectado, true);
  assert.equal(h.llamadas[0].op.headers.Authorization, 'Key idprueba:secretoprueba');
  h.restaurar();
  h = conHiggsfield({ usoStatus: 401 });
  r = await pedir({ accion: 'probar' });
  h.restaurar();
  assert.equal(r.cuerpo.conectado, false);
  assert.equal(h.llamadas.some((l) => l.url.endsWith('/reference-to-video')), false);
});

test('Higgsfield: HF_API_KEY_ID + HF_API_KEY_SECRET arman la llave ID:SECRETO', async () => {
  process.env.HF_API_KEY_ID = 'miid'; process.env.HF_API_KEY_SECRET = 'misecreto';
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  await pedir({ accion: 'probar' });
  h.restaurar();
  delete process.env.HF_API_KEY_ID; delete process.env.HF_API_KEY_SECRET;
  assert.equal(h.llamadas[0].op.headers.Authorization, 'Key miid:misecreto');
});

test('Higgsfield: HF_API_KEY_ID + HF_API_KEY como secreto también arman ID:SECRETO', async () => {
  process.env.HF_API_KEY_ID = 'soloid';
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  await pedir({ accion: 'probar' });
  h.restaurar();
  delete process.env.HF_API_KEY_ID;
  assert.equal(h.llamadas[0].op.headers.Authorization, 'Key soloid:idprueba:secretoprueba');
});

test('Higgsfield: estimar devuelve el costo sin enviar ni contar nada', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const r = await pedir({ accion: 'estimar' });
  h.restaurar();
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.usd, 0.094);
  assert.equal(r.cuerpo.usadasHoy, 0);
  assert.equal(h.llamadas.some((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/')), false);
});

test('Higgsfield: enviar exige confirmar el costo, prompt e imágenes', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  assert.equal((await pedir({ accion: 'enviar' })).codigo, 400);
  assert.equal((await pedir({ accion: 'enviar', confirmar: true, imagenes: [] })).codigo, 400);
  assert.equal((await pedir({ accion: 'enviar', confirmar: true, prompt: '  ' })).codigo, 400);
  h.restaurar();
  assert.equal(h.llamadas.some((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/')), false);
});

test('Higgsfield: enviar sube la imagen sin credenciales y pide 9:16 a 720p con audio', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const r = await pedir({ accion: 'enviar', confirmar: true, segundos: 6 });
  h.restaurar();
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.id, 'req-12345678');
  assert.equal(r.cuerpo.usadasHoy, 1);
  const subida = h.llamadas.find((l) => l.url === 'https://s3.fake/subir');
  assert.ok(subida && !(subida.op.headers || {}).Authorization, 'la subida no debe llevar la llave');
  const pedido = h.llamadas.find((l) => l.url.endsWith('/reference-to-video') && l.op.method === 'POST' && !l.url.includes('/estimate/'));
  assert.deepEqual(pedido.cuerpo.image_urls, ['https://cdn.fake/img.jpg']);
  assert.equal(pedido.cuerpo.aspect_ratio, '9:16');
  assert.equal(pedido.cuerpo.resolution, '720p');
  assert.equal(pedido.cuerpo.duration, 6);
  assert.equal(pedido.cuerpo.generate_audio, true);
  assert.ok(pedido.op.headers['Idempotency-Key']);
  assert.ok(!JSON.stringify(r.cuerpo).includes('secretoprueba'), 'la llave no sale del servidor');
});

test('Higgsfield: nunca pide 1080p y limita la duración a 4–30 s', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  await pedir({ accion: 'enviar', confirmar: true, segundos: 90, resolucion: '1080p' });
  await pedir({ accion: 'enviar', confirmar: true, segundos: 1 });
  await pedir({ accion: 'enviar', confirmar: true, segundos: 20 });
  h.restaurar();
  const pedidos = h.llamadas.filter((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/'));
  assert.deepEqual(pedidos.map((p) => p.cuerpo.duration), [30, 4, 20]);
  assert.equal(pedidos[0].cuerpo.resolution, '720p');
});

test('Higgsfield: el formato elegido va al pedido y al texto; uno no válido cae a 9:16', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  await pedir({ accion: 'enviar', confirmar: true, formato: '16:9', segundos: 8 });
  await pedir({ accion: 'enviar', confirmar: true, formato: '1:1' });
  await pedir({ accion: 'enviar', confirmar: true, formato: '21:9' });
  h.restaurar();
  const pedidos = h.llamadas.filter((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/'));
  assert.deepEqual(pedidos.map((p) => p.cuerpo.aspect_ratio), ['16:9', '1:1', '9:16']);
  assert.match(pedidos[0].cuerpo.prompt, /Formato del video: 16:9\. Duración: 8 segundos\./);
});

test('Higgsfield: el tope diario (3) frena el cuarto video', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  for (let i = 0; i < 3; i++) assert.equal((await pedir({ accion: 'enviar', confirmar: true })).codigo, 200);
  const cuarto = await pedir({ accion: 'enviar', confirmar: true });
  h.restaurar();
  assert.equal(cuarto.codigo, 429);
  assert.equal(h.llamadas.filter((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/')).length, 3);
});

test('Higgsfield: estado devuelve la URL del video al terminar y avisa si falló', async () => {
  S.reiniciar({ datos: {} });
  let h = conHiggsfield({ estado: { status: 'completed', video: { url: 'https://cdn.fake/video.mp4' } } });
  let r = await pedir({ accion: 'estado', id: 'req-12345678' });
  h.restaurar();
  assert.equal(r.cuerpo.estado, 'completed');
  assert.equal(r.cuerpo.video, 'https://cdn.fake/video.mp4');
  h = conHiggsfield({ estado: { status: 'failed' } });
  r = await pedir({ accion: 'estado', id: 'req-12345678' });
  h.restaurar();
  assert.match(r.cuerpo.error, /No se cobr/);
  assert.equal((await pedir({ accion: 'estado', id: '../x' })).codigo, 400);
});

test('Higgsfield: subir-video pide una URL prefirmada MP4 y no sube nada por el Hub', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const r = await pedir({ accion: 'subir-video', imagenes: [] });
  h.restaurar();
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.upload_url, 'https://s3.fake/subir');
  assert.equal(r.cuerpo.public_url, 'https://cdn.fake/img.jpg');
  const g = h.llamadas.find((l) => l.url.endsWith('/files/generate-upload-url'));
  assert.equal(g.cuerpo.content_type, 'video/mp4');
  assert.equal(h.llamadas.some((l) => l.url === 'https://s3.fake/subir'), false, 'el archivo lo sube el navegador, no el Hub');
});

test('Higgsfield: con video de referencia manda video_urls (solo https, máximo 3) y estima con él', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const videos = ['https://cdn.fake/v1.mp4', 'http://inseguro.fake/v.mp4', 'no es url', 'https://cdn.fake/v2.mp4', 'https://cdn.fake/v3.mp4', 'https://cdn.fake/v4.mp4'];
  const est = await pedir({ accion: 'estimar', videos });
  assert.equal(est.codigo, 200, JSON.stringify(est.cuerpo));
  const r = await pedir({ accion: 'enviar', confirmar: true, videos });
  h.restaurar();
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const pedido = h.llamadas.find((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/'));
  assert.deepEqual(pedido.cuerpo.video_urls, ['https://cdn.fake/v1.mp4', 'https://cdn.fake/v2.mp4', 'https://cdn.fake/v3.mp4']);
  assert.deepEqual(pedido.cuerpo.image_urls, ['https://cdn.fake/img.jpg']);
  const estimado = h.llamadas.find((l) => l.url.includes('/estimate/'));
  assert.equal(estimado.cuerpo.video_urls.length, 3);
});

test('Higgsfield: solo con video (sin imágenes) también se envía, sin image_urls', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const r = await pedir({ accion: 'enviar', confirmar: true, imagenes: [], videos: ['https://cdn.fake/v1.mp4'] });
  h.restaurar();
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  const pedido = h.llamadas.find((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/'));
  assert.equal('image_urls' in pedido.cuerpo, false);
  assert.deepEqual(pedido.cuerpo.video_urls, ['https://cdn.fake/v1.mp4']);
});

test('Higgsfield: sin imágenes ni videos válidos no envía nada', async () => {
  S.reiniciar({ datos: {} });
  const h = conHiggsfield();
  const r = await pedir({ accion: 'enviar', confirmar: true, imagenes: [], videos: ['http://inseguro.fake/v.mp4'] });
  h.restaurar();
  assert.equal(r.codigo, 400);
  assert.equal(h.llamadas.some((l) => l.url.endsWith('/reference-to-video') && !l.url.includes('/estimate/')), false);
});
