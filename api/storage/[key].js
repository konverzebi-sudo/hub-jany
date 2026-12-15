// Reemplaza 1:1 el window.storage.get()/set() del entorno de artifacts.
// GET es público (lectura de datos internos no sensibles); POST exige el token compartido.

const crypto = require('crypto');
const { sql } = require('@vercel/postgres');
const saldo = require('../_lib/saldo');
const tallerPago = require('../_lib/taller-pago');

async function ensureTable() {
  await sql`CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
}

// Llaves de escritura pública: no piden el token compartido porque su
// dueño (una sola herramienta, sin datos de negocio) quiere que cualquiera
// con el link pueda editar sin fricción. Mantener esta lista corta.
const PUBLIC_WRITE_KEYS = ['davilada-arbol-familiar'];

// ─── Leads y citas del Diagnóstico Exprés (diagnostico-negocio.html, diagnostico.html) ───
// Vive aquí, como caso especial de la key "leads", en vez de en su propio archivo
// api/leads.js: el plan Hobby de Vercel tiene un límite de funciones serverless y este
// proyecto ya estaba justo en el límite -- agregar un archivo nuevo lo pasaba y tumbaba
// TODOS los despliegues (no solo este). Mismo patrón que ya se usa en otros endpoints de
// este proyecto (ej. api/consultor-366.js resuelve más de un agente por dentro de un
// mismo archivo) para no seguir sumando funciones nuevas.
//
// Qué es público y qué no:
// - POST sin id (registrar un lead / apartar una cita): público, como un formulario de contacto.
// - POST con id (actualizar): exige el edit_token que se le devolvió a quien creó el lead
//   (así nadie puede editar el lead de otra persona), o el token de administrador.
// - GET ?disponibilidad=1: público, solo devuelve fechas/horas libres, ningún dato personal.
// - GET (lista) y GET ?id=: solo administrador (nombre, WhatsApp y dolores de clientes reales).

// Horarios de las citas. Fuente única: la landing los lee de GET ?disponibilidad=1,
// así que para cambiar días u horas solo se edita aquí.
const HORARIOS_CITA = ['10:00', '12:00', '17:00', '19:00']; // hora del Centro de México
const DIA_CITA = 3;              // 0 = domingo ... 3 = miércoles
const SEMANAS_VISIBLES = 4;      // cuántos miércoles se ofrecen a la vez
const ANTICIPACION_HORAS = 24;   // no se puede apartar una cita que empieza en menos de esto
const HOLD_MINUTOS = 30;         // tiempo que un horario queda apartado mientras la persona paga
const OFFSET_MX_HORAS = 6;       // UTC-6 fijo: Saltillo no cambia de horario en verano

// Instante UTC (ms) de una fecha 'YYYY-MM-DD' y hora 'HH:MM' en hora de México.
function instanteCita(ymd, hhmm) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return Date.UTC(y, m - 1, d, h + OFFSET_MX_HORAS, mi);
}

// Próximos miércoles con al menos un horario que cumpla la anticipación mínima.
function fechasDisponibles(ahora = Date.now()) {
  const mx = new Date(ahora - OFFSET_MX_HORAS * 3600 * 1000); // reloj de pared de México
  const cursor = new Date(Date.UTC(mx.getUTCFullYear(), mx.getUTCMonth(), mx.getUTCDate()));
  while (cursor.getUTCDay() !== DIA_CITA) cursor.setUTCDate(cursor.getUTCDate() + 1);
  const limite = ahora + ANTICIPACION_HORAS * 3600 * 1000;
  const fechas = [];
  while (fechas.length < SEMANAS_VISIBLES) {
    const ymd = cursor.toISOString().slice(0, 10);
    const horarios = HORARIOS_CITA.filter(h => instanteCita(ymd, h) >= limite);
    if (horarios.length) fechas.push({ fecha: ymd, horarios });
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return fechas;
}

let leadsTablaLista = null;
// Corre una sola vez por instancia de la función (no en cada request).
function ensureLeadsTable() {
  if (!leadsTablaLista) {
    leadsTablaLista = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS diagnostico_leads (
        id SERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        nombre_empresario TEXT,
        whatsapp_prospecto TEXT,
        giro TEXT,
        que_vende TEXT,
        a_quien_vende TEXT,
        canales TEXT,
        link_canal1 TEXT,
        link_canal2 TEXT,
        ventas_mes TEXT,
        dolor TEXT,
        tarea_tiempo TEXT,
        competidor_url TEXT
      )`;
      // La tabla ya existía en producción antes de agregar estas columnas --
      // ADD COLUMN IF NOT EXISTS la pone al día sin perder los leads ya guardados.
      await sql`ALTER TABLE diagnostico_leads
        ADD COLUMN IF NOT EXISTS resumen_areas_criticas TEXT,
        ADD COLUMN IF NOT EXISTS resumen_top_oportunidad TEXT,
        ADD COLUMN IF NOT EXISTS resumen_top_accion TEXT,
        ADD COLUMN IF NOT EXISTS email TEXT,
        ADD COLUMN IF NOT EXISTS cita_fecha TEXT,
        ADD COLUMN IF NOT EXISTS cita_hora TEXT,
        ADD COLUMN IF NOT EXISTS cita_estado TEXT,
        ADD COLUMN IF NOT EXISTS origen TEXT,
        ADD COLUMN IF NOT EXISTS edit_token TEXT
      `;
      // Un solo horario activo por fecha+hora: la base de datos misma impide el doble apartado.
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_diagnostico_cita_activa
        ON diagnostico_leads (cita_fecha, cita_hora)
        WHERE cita_estado IN ('pendiente_pago', 'retorno_de_pago', 'confirmada')`;
    })().catch(err => { leadsTablaLista = null; throw err; });
  }
  return leadsTablaLista;
}

// Corta cualquier campo absurdamente largo antes de guardarlo (evita payloads gigantes)
function limitar(v, max) {
  if (typeof v !== 'string') return '';
  return v.slice(0, max);
}

function esEmail(s) {
  return typeof s === 'string' && s.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function iguales(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

function esAdmin(req) {
  const token = (req.headers['x-leads-token'] || '').toString().trim();
  const expected = (process.env.LEADS_ADMIN_TOKEN || '').trim();
  return !!token && !!expected && iguales(token, expected);
}

function esChoqueDeHorario(err) {
  return !!err && (err.code === '23505' || /duplicate key|unique constraint/i.test(String(err.message)));
}

// Un horario apartado que no se pagó en HOLD_MINUTOS vuelve a quedar libre.
async function expirarPendientes() {
  await sql`UPDATE diagnostico_leads SET cita_estado = 'expirada'
    WHERE cita_estado = 'pendiente_pago' AND created_at < now() - make_interval(mins => ${HOLD_MINUTOS})`;
}

async function disponibilidad() {
  await expirarPendientes();
  const fechas = fechasDisponibles();
  const { rows } = await sql`SELECT cita_fecha, cita_hora FROM diagnostico_leads
    WHERE cita_fecha >= ${fechas[0].fecha}
      AND cita_estado IN ('pendiente_pago', 'retorno_de_pago', 'confirmada')`;
  const ocupados = new Set(rows.map(r => r.cita_fecha + ' ' + r.cita_hora));
  return {
    holdMinutos: HOLD_MINUTOS,
    fechas: fechas.map(f => ({
      fecha: f.fecha,
      horarios: f.horarios.map(h => ({ hora: h, libre: !ocupados.has(f.fecha + ' ' + h) })),
    })),
  };
}

// [campo del body, columna, largo máximo] — lo que se puede editar en un lead ya creado
const CAMPOS_LEAD = [
  ['nombreEmpresario', 'nombre_empresario', 200],
  ['whatsappProspecto', 'whatsapp_prospecto', 40],
  ['email', 'email', 200],
  ['giro', 'giro', 100],
  ['queVende', 'que_vende', 500],
  ['aQuienVende', 'a_quien_vende', 500],
  ['canales', 'canales', 300],
  ['linkCanal1', 'link_canal1', 300],
  ['linkCanal2', 'link_canal2', 300],
  ['ventasMes', 'ventas_mes', 50],
  ['dolor', 'dolor', 500],
  ['tareaTiempo', 'tarea_tiempo', 500],
  ['competidorUrl', 'competidor_url', 300],
  ['resumenAreasCriticas', 'resumen_areas_criticas', 300],
  ['resumenTopOportunidad', 'resumen_top_oportunidad', 200],
  ['resumenTopAccion', 'resumen_top_accion', 200],
];

async function manejarLeads(req, res) {
  try {
    await ensureLeadsTable();
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo conectar a la base de datos.' });
  }

  if (req.method === 'POST') {
    const b = req.body || {};

    // ── Actualizar un lead existente ──
    if (b.id !== undefined) {
      const id = parseInt(b.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'id inválido.' });
      }
      const admin = esAdmin(req);
      try {
        const { rows } = await sql`SELECT * FROM diagnostico_leads WHERE id = ${id}`;
        const fila = rows[0];
        const tokenOk = fila && fila.edit_token && iguales(fila.edit_token, String(b.token || ''));
        if (!admin && !tokenOk) {
          return res.status(403).json({ error: 'No autorizado.' }); // mismo error exista o no el id
        }
        if (!fila) return res.status(404).json({ error: 'No existe ese lead.' });

        if (b.email !== undefined && b.email !== '' && !esEmail(b.email)) {
          return res.status(400).json({ error: 'email_invalido' });
        }
        const n = {};
        for (const [campo, col, max] of CAMPOS_LEAD) {
          n[col] = b[campo] !== undefined ? limitar(b[campo], max) : fila[col];
        }
        let estado = fila.cita_estado;
        if (b.retornoPago === true && (estado === 'pendiente_pago' || estado === 'expirada')) {
          estado = 'retorno_de_pago';
        }
        if (admin && (b.citaEstado === 'confirmada' || b.citaEstado === 'cancelada')) {
          estado = b.citaEstado;
        }

        // Primero se guardan los datos (sin tocar el estado de la cita) y después se intenta
        // cambiar el estado: si el horario ya lo tomó otra persona, las respuestas no se pierden.
        await sql`
          UPDATE diagnostico_leads SET
            nombre_empresario = ${n.nombre_empresario}, whatsapp_prospecto = ${n.whatsapp_prospecto},
            email = ${n.email}, giro = ${n.giro}, que_vende = ${n.que_vende},
            a_quien_vende = ${n.a_quien_vende}, canales = ${n.canales},
            link_canal1 = ${n.link_canal1}, link_canal2 = ${n.link_canal2},
            ventas_mes = ${n.ventas_mes}, dolor = ${n.dolor}, tarea_tiempo = ${n.tarea_tiempo},
            competidor_url = ${n.competidor_url},
            resumen_areas_criticas = ${n.resumen_areas_criticas},
            resumen_top_oportunidad = ${n.resumen_top_oportunidad},
            resumen_top_accion = ${n.resumen_top_accion}
          WHERE id = ${id}
        `;
        if (estado !== fila.cita_estado) {
          try {
            await sql`UPDATE diagnostico_leads SET cita_estado = ${estado} WHERE id = ${id}`;
          } catch (err) {
            if (esChoqueDeHorario(err)) {
              return res.status(409).json({ error: 'horario_ocupado', guardado: true });
            }
            throw err;
          }
        }
        return res.status(200).json({ ok: true, estado });
      } catch (err) {
        if (esChoqueDeHorario(err)) {
          return res.status(409).json({ error: 'horario_ocupado' });
        }
        return res.status(500).json({ error: 'Error actualizando el lead.' });
      }
    }

    // ── Registrar un lead nuevo (con o sin cita) ──
    if (!b.nombreEmpresario || typeof b.nombreEmpresario !== 'string' || !b.nombreEmpresario.trim()) {
      return res.status(400).json({ error: 'Falta nombreEmpresario.' });
    }
    const quiereCita = b.citaFecha !== undefined || b.citaHora !== undefined;
    let citaFecha = null;
    let citaHora = null;
    let citaEstado = null;
    if (quiereCita) {
      if (!esEmail(b.email)) return res.status(400).json({ error: 'email_invalido' });
      const digitos = String(b.whatsappProspecto || '').replace(/\D/g, '');
      if (digitos.length < 10 || digitos.length > 15) {
        return res.status(400).json({ error: 'whatsapp_invalido' });
      }
      const f = fechasDisponibles().find(x => x.fecha === b.citaFecha);
      if (!f || !f.horarios.includes(b.citaHora)) {
        return res.status(400).json({ error: 'horario_no_valido' });
      }
      citaFecha = b.citaFecha;
      citaHora = b.citaHora;
      citaEstado = 'pendiente_pago';
    }
    const origen = quiereCita ? 'landing' : (b.origen === 'pre_formulario' ? 'pre_formulario' : 'herramienta');
    const token = crypto.randomBytes(16).toString('hex');

    try {
      if (quiereCita) await expirarPendientes();
      const { rows } = await sql`
        INSERT INTO diagnostico_leads (
          nombre_empresario, whatsapp_prospecto, email, giro, que_vende, a_quien_vende,
          canales, link_canal1, link_canal2, ventas_mes, dolor, tarea_tiempo, competidor_url,
          cita_fecha, cita_hora, cita_estado, origen, edit_token
        ) VALUES (
          ${limitar(b.nombreEmpresario, 200)}, ${limitar(b.whatsappProspecto, 40)}, ${limitar(b.email, 200)},
          ${limitar(b.giro, 100)}, ${limitar(b.queVende, 500)}, ${limitar(b.aQuienVende, 500)},
          ${limitar(b.canales, 300)}, ${limitar(b.linkCanal1, 300)}, ${limitar(b.linkCanal2, 300)},
          ${limitar(b.ventasMes, 50)}, ${limitar(b.dolor, 500)}, ${limitar(b.tareaTiempo, 500)},
          ${limitar(b.competidorUrl, 300)}, ${citaFecha}, ${citaHora}, ${citaEstado}, ${origen}, ${token}
        )
        RETURNING id
      `;
      return res.status(200).json({ ok: true, id: rows[0].id, token });
    } catch (err) {
      if (esChoqueDeHorario(err)) {
        return res.status(409).json({ error: 'horario_ocupado' });
      }
      return res.status(500).json({ error: 'Error guardando el lead.' });
    }
  }

  if (req.method === 'GET') {
    // Público: solo fechas y horas libres, ningún dato personal.
    if (req.query && req.query.disponibilidad) {
      try {
        return res.status(200).json(await disponibilidad());
      } catch (err) {
        return res.status(500).json({ error: 'Error leyendo la disponibilidad.' });
      }
    }

    if (!esAdmin(req)) {
      return res.status(401).json({ error: 'No autorizado.' });
    }
    try {
      await expirarPendientes();
      if (req.query && req.query.id !== undefined) {
        const id = parseInt(req.query.id, 10);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id inválido.' });
        const { rows } = await sql`
          SELECT id, created_at, nombre_empresario, whatsapp_prospecto, email, giro, que_vende,
                 a_quien_vende, canales, link_canal1, link_canal2, ventas_mes, dolor, tarea_tiempo,
                 competidor_url, cita_fecha, cita_hora, cita_estado, origen
          FROM diagnostico_leads WHERE id = ${id}`;
        if (!rows[0]) return res.status(404).json({ error: 'No existe ese lead.' });
        return res.status(200).json({ lead: rows[0] });
      }
      // Sin edit_token: ese solo lo tiene quien creó el lead.
      const { rows } = await sql`
        SELECT id, created_at, nombre_empresario, whatsapp_prospecto, email, giro, que_vende,
               a_quien_vende, canales, link_canal1, link_canal2, ventas_mes, dolor, tarea_tiempo,
               competidor_url, resumen_areas_criticas, resumen_top_oportunidad, resumen_top_accion,
               cita_fecha, cita_hora, cita_estado, origen
        FROM diagnostico_leads ORDER BY created_at DESC LIMIT 500`;
      return res.status(200).json({ leads: rows });
    } catch (err) {
      return res.status(500).json({ error: 'Error leyendo los leads.' });
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method not allowed' });
}

// ─── ADN previo (adn-previo.html) ───
// Formulario que la persona llena ANTES de su primera sesión y que escribe directo en el ADN de su
// espacio (brand-book.*). Vive aquí, como caso especial de la key "adn-previo", por el mismo límite
// de funciones serverless del plan Hobby que explica el caso de "leads".
// Seguridad: nunca se comparte el token maestro. Cada cliente tiene un código derivado (HMAC del
// slug con el token maestro) que solo se puede generar con el token (GET + X-Storage-Token). Con
// ese código solo se pueden escribir las secciones de ADN de ESE cliente, con campos permitidos,
// y solo si la sección está vacía o sigue tal cual la dejó este formulario (firma en
// "{cliente}:adn-previo-firmas") -- nunca pisa lo que ya se editó en el ADN.
// Llave de acceso de un hub: va dentro del link que se le manda al cliente (?k=...), se queda
// guardada en su dispositivo y le deja guardar SOLO las llaves de su hub ("<hub>:...") sin
// escribir ninguna clave. Se deriva del token maestro (HMAC), así que no hay que guardarla en
// ningún lado y cambia sola si algún día se cambia STORAGE_WRITE_TOKEN.
function codigoAccesoHub(slug) {
  const secreto = (process.env.STORAGE_WRITE_TOKEN || '').trim();
  if (!secreto) return '';
  return crypto.createHmac('sha256', secreto).update('acceso-hub:' + slug).digest('hex').slice(0, 24);
}

function iguales24(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ¿La llave del hub que manda el navegador le permite escribir esta key?
// Clave que guarda el estado de "Taller en Vivo" (la orden de "Mandar a todos a")
const CLASE_VIVO_KEY = 'jefeshub:taller-en-vivo';

// ¿Quien manda la sesión (Bearer) es ponente o soporte de algún taller? Se confirma con Supabase.
async function sesionEquipoValida(req) {
  try {
    const m = /^Bearer\s+(\S+)$/i.exec((req.headers.authorization || '').toString().trim());
    const url = (process.env.TALLER_SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const svc = (process.env.TALLER_SUPABASE_SERVICE_KEY || '').trim();
    if (!m || !url || !svc) return false;
    const u = await fetch(url + '/auth/v1/user', { headers: { apikey: svc, Authorization: 'Bearer ' + m[1] } });
    if (!u.ok) return false;
    const usuario = await u.json();
    if (!usuario || !usuario.id) return false;
    const r = await fetch(url + '/rest/v1/miembros?select=rol&user_id=eq.' + encodeURIComponent(usuario.id) + '&rol=in.(ponente,soporte)&limit=1',
      { headers: { apikey: svc } });
    if (!r.ok) return false;
    const filas = await r.json();
    return Array.isArray(filas) && filas.length > 0;
  } catch (e) {
    return false;
  }
}

function accesoHubValido(req, key) {
  const codigo = (req.headers['x-hub-codigo'] || '').toString().trim();
  const i = key.indexOf(':');
  if (!codigo || i < 1) return false;
  const slug = key.slice(0, i);
  if (!SLUG_HUB.test(slug) || slug === 'hubs') return false;
  const esperado = codigoAccesoHub(slug);
  return !!esperado && iguales24(codigo, esperado);
}

// GET acceso-hub?cliente=<hub> (solo con el token maestro): devuelve la llave de acceso de ese
// hub para armar su link (/hubs la usa en el botón "Acceso").
async function manejarAccesoHub(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const token = (req.headers['x-storage-token'] || '').toString().trim();
  const expected = (process.env.STORAGE_WRITE_TOKEN || '').trim();
  if (!token || !expected || token !== expected) return res.status(401).json({ error: 'No autorizado.' });
  const slug = (req.query.cliente || '').toString();
  if (!SLUG_HUB.test(slug) || !(await hubExiste(slug))) return res.status(400).json({ error: 'Hub inválido.' });
  return res.status(200).json({ codigo: codigoAccesoHub(slug) });
}

// GET respaldo-hub?cliente=<hub> (solo con el token maestro): todos los datos guardados de ese hub,
// para bajarlos a un archivo de respaldo. Las llaves de acceso no se guardan en la base, así que no salen.
async function manejarRespaldoHub(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const token = (req.headers['x-storage-token'] || '').toString().trim();
  const expected = (process.env.STORAGE_WRITE_TOKEN || '').trim();
  if (!token || !expected || token !== expected) return res.status(401).json({ error: 'No autorizado.' });
  const slug = (req.query.cliente || '').toString();
  if (!SLUG_HUB.test(slug) || !(await hubExiste(slug))) return res.status(400).json({ error: 'Hub inválido.' });
  const { rows } = await sql`SELECT key, value, updated_at FROM kv_store WHERE starts_with(key, ${slug + ':'}) ORDER BY key`;
  return res.status(200).json({
    hub: slug,
    fecha: new Date().toISOString(),
    total: rows.length,
    datos: rows.map((r) => ({ key: r.key, actualizado: r.updated_at, valor: r.value })),
  });
}

function codigoAdnPrevio(cliente) {
  const secreto = (process.env.STORAGE_WRITE_TOKEN || '').trim();
  if (!secreto) return '';
  return crypto.createHmac('sha256', secreto).update('adn-previo:' + cliente).digest('hex').slice(0, 12);
}

function canonico(v) {
  if (Array.isArray(v)) return '[' + v.map(canonico).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function firmaDe(v) { return crypto.createHash('sha1').update(canonico(v)).digest('hex'); }

function estaVacio(v) {
  if (v == null) return true;
  if (typeof v === 'string') return !v.trim();
  if (Array.isArray(v)) return v.every(estaVacio);
  if (typeof v === 'object') return Object.values(v).every(estaVacio);
  return false;
}

async function kvLeer(key) {
  const { rows } = await sql`SELECT value FROM kv_store WHERE key = ${key}`;
  if (!rows[0]) return null;
  let v = rows[0].value;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { /* queda como texto */ } }
  return v;
}
// Mismo formato que escribe el cliente (storage-client.js): el value es un STRING con el JSON.
async function kvEscribir(key, data) {
  const json = JSON.stringify(JSON.stringify(data));
  await sql`
    INSERT INTO kv_store (key, value, updated_at) VALUES (${key}, ${json}::jsonb, now())
    ON CONFLICT (key) DO UPDATE SET value = ${json}::jsonb, updated_at = now()
  `;
}

const txt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max || 1000) : '');
const lista = (v, maxItems, maxLen) => (Array.isArray(v) ? v.map((x) => txt(x, maxLen || 80)).filter(Boolean).slice(0, maxItems || 20) : []);

function handleLimpio(h) { return txt(h, 120).replace(/^@/, '').replace(/\s+/g, ''); }
const CANALES_PREVIO = {
  facebook: (h) => `https://facebook.com/${h}`,
  instagram: (h) => `https://instagram.com/${h}`,
  tiktok: (h) => `https://tiktok.com/@${h}`,
  youtube: (h) => `https://youtube.com/@${h}`,
  linkedin: (h) => `https://linkedin.com/in/${h}`,
};

// Cada limpiador devuelve el valor ya en el formato exacto que lee/escribe ADN.html.
const LIMPIADORES_PREVIO = {
  identidad: (d) => ({
    nombre: txt(d.nombre, 200), giro_categoria: txt(d.giro_categoria, 100), giro_texto: txt(d.giro_texto, 200),
    telefono: txt(d.telefono, 40), producto_estrella: txt(d.producto_estrella, 300),
    objetivos: lista(d.objetivos, 8, 60), obj_otro_texto: txt(d.obj_otro_texto, 300),
    anio_inicio: txt(d.anio_inicio, 10), meta_ventas_mensual: txt(d.meta_ventas_mensual, 40),
    historia: txt(d.historia, 2000), objetivo_principal: txt(d.objetivo_principal, 1000), mejora_deseada: txt(d.mejora_deseada, 1000),
  }),
  tono: (d) => ({
    tonos: lista(d.tonos, 8, 40), palabras_si: lista(d.palabras_si, 40, 60), palabras_no: lista(d.palabras_no, 40, 60),
    persona: txt(d.persona, 1500), ejemplo_si: txt(d.ejemplo_si, 1500), ejemplo_no: txt(d.ejemplo_no, 1500),
  }),
  redes: (d) => {
    const out = {};
    const web = txt(d.website, 200).replace(/\s+/g, '');
    if (web && !/^(javascript|data):/i.test(web)) out.website = { handle: web, link: /^https?:\/\//i.test(web) ? web : 'https://' + web };
    Object.keys(CANALES_PREVIO).forEach((k) => {
      const h = handleLimpio(d[k]);
      if (h) out[k] = { handle: h, link: CANALES_PREVIO[k](h) };
    });
    const numero = txt(d.whatsapp_numero, 40).replace(/[^\d+]/g, '');
    if (numero) {
      const mensaje = txt(d.whatsapp_mensaje, 500);
      out.whatsapp = { numero, ctas: [{ id: 'cta-previo', label: 'General', mensaje, link: 'https://wa.me/' + numero + (mensaje ? '?text=' + encodeURIComponent(mensaje) : '') }] };
    }
    const dir = txt(d.direccion, 300);
    if (dir) out.ubicacion = { direccion: dir };
    out._frecuencia = txt(d.frecuencia, 60);
    out._temas = txt(d.temas, 1000);
    out._tipos_contenido = lista(d.tipos_contenido, 12, 40);
    return out;
  },
  catalogo: (d) => (Array.isArray(d) ? d : []).slice(0, 30).map((r, i) => {
    r = r || {};
    const tipo = ['Producto', 'Servicio', 'Paquete'].includes(r.tipo) ? r.tipo : 'Producto';
    const vende = ['Mucho', 'Regular', 'Poco', 'No sé aún'].includes(r.que_tanto_se_vende) ? r.que_tanto_se_vende : '';
    return {
      id: 'previo' + (i + 1) + Date.now().toString(36), nombre: txt(r.nombre, 200), tipo, grupo_id: '',
      precio: txt(String(r.precio == null ? '' : r.precio), 20), costo: '', margen_pct: '', que_tanto_se_vende: vende, inventario: '', notas: txt(r.notas, 400),
    };
  }).filter((r) => r.nombre),
  audiencias: (d) => {
    d = d || {};
    return { lista: [{
      nombre: txt(d.nombre, 120) || 'Cliente ideal', grupo_id: '',
      descripcion_breve: txt(d.descripcion_breve, 1500), edad: txt(d.edad, 80), ubicacion: txt(d.ubicacion, 200), ocupacion: txt(d.ocupacion, 200),
      problema_resuelve: txt(d.problema_resuelve, 1500), que_convenceria: txt(d.que_convenceria, 1500),
      objecion_comun: txt(d.objecion_comun, 1000), frases: txt(d.frases, 1500),
    }] };
  },
};
// Llave real en kv_store de cada sección (sin el prefijo "{cliente}:").
const LLAVES_PREVIO = {
  identidad: 'brand-book.identidad', tono: 'brand-book.tono', redes: 'brand-book.redes',
  catalogo: 'catalogo-productos', audiencias: 'brand-book.audiencias',
};

async function manejarAdnPrevio(req, res) {
  const SLUG = /^[a-z0-9-]{2,40}$/;
  try { await ensureTable(); }
  catch (err) { return res.status(500).json({ error: 'No se pudo conectar a la base de datos.' }); }

  if (req.method === 'GET') {
    const token = (req.headers['x-storage-token'] || '').toString().trim();
    const expected = (process.env.STORAGE_WRITE_TOKEN || '').trim();
    if (!token || !expected || token !== expected) return res.status(401).json({ error: 'No autorizado.' });
    const cliente = (req.query.cliente || '').toString().trim().toLowerCase();
    if (!SLUG.test(cliente)) return res.status(400).json({ error: 'Cliente inválido (solo letras minúsculas, números y guiones).' });
    const codigo = codigoAdnPrevio(cliente);
    return res.status(200).json({ cliente, codigo, ruta: `/adn-previo?c=${cliente}&k=${codigo}` });
  }

  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Method not allowed' }); }

  const b = req.body || {};
  const cliente = (typeof b.cliente === 'string' ? b.cliente : '').trim().toLowerCase();
  const codigo = (typeof b.codigo === 'string' ? b.codigo : '').trim();
  const esperado = SLUG.test(cliente) ? codigoAdnPrevio(cliente) : '';
  const okCodigo = esperado && codigo.length === esperado.length && crypto.timingSafeEqual(Buffer.from(codigo), Buffer.from(esperado));
  if (!okCodigo) return res.status(401).json({ error: 'Enlace no válido. Pide uno nuevo.' });
  if (JSON.stringify(b).length > 120000) return res.status(413).json({ error: 'Demasiado texto.' });
  const secciones = b.secciones && typeof b.secciones === 'object' ? b.secciones : {};

  try {
    const firmasKey = `${cliente}:adn-previo-firmas`;
    const firmas = (await kvLeer(firmasKey)) || {};
    const guardadas = [];
    const omitidas = [];
    for (const nombre of Object.keys(LIMPIADORES_PREVIO)) {
      if (secciones[nombre] === undefined) continue;
      const limpio = LIMPIADORES_PREVIO[nombre](secciones[nombre]);
      if (estaVacio(limpio)) continue;
      const key = `${cliente}:${LLAVES_PREVIO[nombre]}`;
      const actual = await kvLeer(key);
      const intacta = estaVacio(actual) || (firmas[nombre] && firmaDe(actual) === firmas[nombre]);
      if (!intacta) { omitidas.push(nombre); continue; }
      await kvEscribir(key, limpio);
      firmas[nombre] = firmaDe(await kvLeer(key));
      guardadas.push(nombre);
    }
    await kvEscribir(firmasKey, firmas);
    return res.status(200).json({ ok: true, guardadas, omitidas });
  } catch (err) {
    return res.status(500).json({ error: 'Error guardando tu ADN.' });
  }
}

// ─── Registros de eventos (REDIMPULSOMUJER-BRIGADA/) ───
// Caso especial de la key "registros-evento", por el mismo límite de funciones serverless
// del plan Hobby que explica el caso de "leads".
// - POST: público (formulario de la landing). Una persona = un teléfono por evento; si se
//   vuelve a registrar se actualizan sus opciones y horarios en vez de duplicarla.
// - GET ?evento=&disponibilidad=1: público, solo qué horarios están libres (sin datos personales).
// - GET ?evento=: solo con el código del evento (header X-Evento-Codigo, env BRIGADA_CODIGO)
//   o el LEADS_ADMIN_TOKEN, porque devuelve nombres y teléfonos. El código es corto (lo
//   pidió la organizadora), así que tras INTENTOS_MAX fallos en BLOQUEO_MIN minutos se
//   bloquea la lectura para todos hasta que pase la ventana.
const INTENTOS_MAX = 10;
const BLOQUEO_MIN = 15;

// Horarios cada `min` minutos entre `desde` (incluido) y `hasta` (excluido), formato 'HH:MM'.
function horariosCada(desde, hasta, min) {
  const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
  const out = [];
  for (let t = aMin(desde); t < aMin(hasta); t += min) {
    out.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
  }
  return out;
}

// opciones: lo que se puede marcar. servicios: opciones en las que la persona elige un horario
// (evento_citas); `cupo` = cuántas personas caben en cada horario.
const EVENTOS = {
  'brigada-salud-rim-2026': {
    // talleres + a cuáles pláticas/talleres va (platica-*, taller-*), y los servicios con horario
    opciones: ['talleres', 'platica-mental', 'taller-respira', 'platica-mama', 'taller-autoexploracion',
      'vista', 'mastografia', 'terapia'],
    servicios: {
      vista: { horarios: horariosCada('09:00', '13:00', 15), cupo: 1 },
      mastografia: { horarios: horariosCada('09:00', '13:00', 15), cupo: 1 },
      terapia: { horarios: horariosCada('09:00', '13:00', 30), cupo: 10 },
    },
  },
};

// Mismo número con o sin lada de país ("52", "521") = misma persona.
const telefonoMx = (v) => String(v || '').replace(/\D/g, '').replace(/^521?(?=\d{10}$)/, '');

let registrosTablaLista = null;
function ensureRegistrosTable() {
  if (!registrosTablaLista) {
    registrosTablaLista = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS evento_registros (
        id SERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        evento TEXT NOT NULL,
        nombre TEXT NOT NULL,
        telefono TEXT NOT NULL,
        opciones TEXT NOT NULL DEFAULT '',
        UNIQUE (evento, telefono)
      )`;
      // Un turno por persona y servicio. Cada horario tiene `cupo` lugares numerados (1..cupo):
      // la base de datos misma impide que dos personas tomen el mismo lugar.
      await sql`CREATE TABLE IF NOT EXISTS evento_citas (
        id SERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        evento TEXT NOT NULL,
        servicio TEXT NOT NULL,
        telefono TEXT NOT NULL,
        horario TEXT,
        lugar INT NOT NULL DEFAULT 1,
        UNIQUE (evento, servicio, telefono)
      )`;
      // La primera versión (un lugar por horario) creó UNIQUE (evento, servicio, horario);
      // se cambia por (evento, servicio, horario, lugar) para permitir cupo > 1.
      await sql`ALTER TABLE evento_citas ADD COLUMN IF NOT EXISTS lugar INT NOT NULL DEFAULT 1`;
      await sql`ALTER TABLE evento_citas DROP CONSTRAINT IF EXISTS evento_citas_evento_servicio_horario_key`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_evento_citas_lugar
        ON evento_citas (evento, servicio, horario, lugar)`;
    })().catch(err => { registrosTablaLista = null; throw err; });
  }
  return registrosTablaLista;
}

async function codigoEventoValido(req) {
  if (esAdmin(req)) return { ok: true };
  const codigo = (req.headers['x-evento-codigo'] || '').toString().trim();
  const esperado = (process.env.BRIGADA_CODIGO || '').trim();
  if (!esperado) return { ok: false };
  await ensureTable();
  const llave = 'registros-evento:intentos-fallidos';
  const ahora = Date.now();
  const guardados = await kvLeer(llave);
  const previos = (Array.isArray(guardados) ? guardados : []).filter(t => ahora - t < BLOQUEO_MIN * 60000);
  if (previos.length >= INTENTOS_MAX) return { ok: false, bloqueado: true };
  if (codigo && iguales(codigo, esperado)) return { ok: true };
  await kvEscribir(llave, previos.concat(ahora));
  return { ok: false };
}

async function disponibilidadEvento(evento, ev) {
  const { rows } = await sql`SELECT servicio, horario FROM evento_citas
    WHERE evento = ${evento} AND horario IS NOT NULL`;
  const usados = {};
  rows.forEach(r => { const k = r.servicio + ' ' + r.horario; usados[k] = (usados[k] || 0) + 1; });
  const servicios = {};
  for (const [s, conf] of Object.entries(ev.servicios)) {
    servicios[s] = conf.horarios.map(h => {
      const quedan = Math.max(0, conf.cupo - (usados[s + ' ' + h] || 0));
      return { hora: h, libre: quedan > 0, quedan, cupo: conf.cupo };
    });
  }
  return { servicios };
}

async function manejarRegistrosEvento(req, res) {
  try {
    await ensureRegistrosTable();
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo conectar a la base de datos.' });
  }

  if (req.method === 'POST') {
    const b = req.body || {};
    if (b.sitio) return res.status(200).json({ ok: true }); // campo trampa: solo lo llenan bots
    const evento = typeof b.evento === 'string' ? b.evento : '';
    const ev = EVENTOS[evento];
    if (!ev) return res.status(400).json({ error: 'evento_invalido' });
    const nombre = limitar(typeof b.nombre === 'string' ? b.nombre.trim() : '', 200);
    if (!nombre) return res.status(400).json({ error: 'falta_nombre' });
    const telefono = telefonoMx(b.telefono);
    if (telefono.length < 10 || telefono.length > 15) return res.status(400).json({ error: 'telefono_invalido' });
    const opciones = [...new Set(Array.isArray(b.opciones) ? b.opciones : [])].filter(o => ev.opciones.includes(o));
    if (!opciones.length) return res.status(400).json({ error: 'faltan_opciones' });
    const pedidos = b.horarios && typeof b.horarios === 'object' ? b.horarios : {};
    for (const [s, conf] of Object.entries(ev.servicios)) {
      if (opciones.includes(s) && !conf.horarios.includes(pedidos[s])) {
        return res.status(400).json({ error: 'falta_horario', servicio: s });
      }
    }

    try {
      // Primero los turnos (pueden chocar con otra persona); el registro se guarda al final
      // para que nadie quede inscrito a un servicio sin su horario.
      const ocupados = [];
      for (const [s, conf] of Object.entries(ev.servicios)) {
        const { rows } = await sql`SELECT horario FROM evento_citas
          WHERE evento = ${evento} AND servicio = ${s} AND telefono = ${telefono}`;
        const actual = rows[0];
        if (!opciones.includes(s)) {
          if (actual) await sql`DELETE FROM evento_citas WHERE evento = ${evento} AND servicio = ${s} AND telefono = ${telefono}`;
          continue;
        }
        const horario = pedidos[s];
        if (actual && actual.horario === horario) continue;
        // Se prueba cada lugar del horario hasta encontrar uno libre; si todos chocan, está lleno.
        let tomado = false;
        for (let lugar = 1; lugar <= conf.cupo && !tomado; lugar++) {
          try {
            if (actual) {
              await sql`UPDATE evento_citas SET horario = ${horario}, lugar = ${lugar}
                WHERE evento = ${evento} AND servicio = ${s} AND telefono = ${telefono}`;
            } else {
              await sql`INSERT INTO evento_citas (evento, servicio, telefono, horario, lugar)
                VALUES (${evento}, ${s}, ${telefono}, ${horario}, ${lugar})`;
            }
            tomado = true;
          } catch (err) {
            if (!esChoqueDeHorario(err)) throw err;
          }
        }
        if (!tomado) ocupados.push(s);
      }
      if (ocupados.length) {
        return res.status(409).json({ error: 'horario_ocupado', ocupados, ...(await disponibilidadEvento(evento, ev)) });
      }

      const { rows } = await sql`
        INSERT INTO evento_registros (evento, nombre, telefono, opciones)
        VALUES (${evento}, ${nombre}, ${telefono}, ${opciones.join(',')})
        ON CONFLICT (evento, telefono) DO UPDATE
          SET nombre = EXCLUDED.nombre, opciones = EXCLUDED.opciones, updated_at = now()
        RETURNING (xmax = 0) AS nuevo
      `;
      return res.status(200).json({ ok: true, nuevo: rows[0].nuevo });
    } catch (err) {
      return res.status(500).json({ error: 'Error guardando el registro.' });
    }
  }

  if (req.method === 'GET') {
    const evento = (req.query.evento || '').toString();
    const ev = EVENTOS[evento];
    if (!ev) return res.status(400).json({ error: 'evento_invalido' });

    if (req.query.disponibilidad) {
      try {
        return res.status(200).json(await disponibilidadEvento(evento, ev));
      } catch (err) {
        return res.status(500).json({ error: 'Error leyendo la disponibilidad.' });
      }
    }

    let acceso;
    try { acceso = await codigoEventoValido(req); }
    catch (err) { return res.status(500).json({ error: 'No se pudo conectar a la base de datos.' }); }
    if (acceso.bloqueado) return res.status(429).json({ error: 'demasiados_intentos' });
    if (!acceso.ok) return res.status(401).json({ error: 'No autorizado.' });
    try {
      const registros = await sql`
        SELECT id, created_at, updated_at, nombre, telefono, opciones
        FROM evento_registros WHERE evento = ${evento} ORDER BY created_at ASC`;
      const citas = await sql`
        SELECT created_at, servicio, telefono, horario
        FROM evento_citas WHERE evento = ${evento} ORDER BY created_at ASC`;
      return res.status(200).json({ registros: registros.rows, citas: citas.rows });
    } catch (err) {
      return res.status(500).json({ error: 'Error leyendo los registros.' });
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method not allowed' });
}

// ─── Tope de tokens por hub y paquetes extra (api/_lib/saldo.js) ───
// Vive aquí por el mismo límite de funciones del plan Hobby.
// - GET saldo?cliente=<hub>: estado para la barra de consumo (porcentaje, tokens, renovación, link de compra).
// - POST stripe-webhook: aviso de pago de Stripe. No se confía en el contenido del aviso: se vuelve a
//   consultar la sesión de pago directo a Stripe con STRIPE_SECRET_KEY y solo se acredita si está
//   pagada, en MXN, por el precio del paquete y con un hub válido en client_reference_id.
// - Las llaves <hub>:saldo y los registros de uso solo los escribe el servidor (ver más abajo).
const SLUG_HUB = /^[a-z0-9][a-z0-9-]{1,39}$/;
const HUBS_FIJOS = ['jefeshub', 'rancho-seco', 'rim', 'optica-one'];
const LLAVES_SOLO_SERVIDOR = /:(saldo|uso-tokens-log|uso-tokens-mensual|uso-medios-mensual)$/;

async function hubExiste(slug) {
  if (HUBS_FIJOS.includes(slug)) return true;
  const reg = await kvLeer('hubs:registro').catch(() => null);
  return !!(reg && Array.isArray(reg.hubs) && reg.hubs.some((h) => h && h.slug === slug));
}

async function manejarSaldo(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const slug = (req.query.cliente || '').toString();
  if (!SLUG_HUB.test(slug)) return res.status(400).json({ error: 'Hub inválido.' });
  try {
    const ahora = new Date().toISOString();
    const reg = await kvLeer('hubs:registro').catch(() => null);
    const e = saldo.estado(await saldo.cargar(slug, kvLeer, ahora, reg), slug, ahora, saldo.opcionesDe(slug, reg));
    const link = (process.env.STRIPE_LINK_PAQUETE || '').trim();
    e.linkCompra = link ? link + (link.includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(slug) : null;
    return res.status(200).json(e);
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo leer el saldo.' });
  }
}

async function manejarStripeWebhook(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Method not allowed' }); }
  const evento = req.body || {};
  const tipos = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
  const idSesion = evento && evento.data && evento.data.object && evento.data.object.id;
  // Otros avisos de Stripe se ignoran con 200 para que no los reintente.
  if (!tipos.includes(evento.type) || typeof idSesion !== 'string' || !/^cs_[A-Za-z0-9_]+$/.test(idSesion)) {
    return res.status(200).json({ ok: true, ignorado: true });
  }
  const clave = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!clave) return res.status(500).json({ error: 'Falta configurar STRIPE_SECRET_KEY.' });
  let sesion;
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(idSesion), {
      headers: { Authorization: 'Bearer ' + clave },
    });
    if (r.status === 404) return res.status(200).json({ ok: true, ignorado: true });
    if (!r.ok) return res.status(502).json({ error: 'No se pudo confirmar el pago con Stripe.' }); // Stripe reintenta
    sesion = await r.json();
  } catch (err) {
    return res.status(502).json({ error: 'No se pudo confirmar el pago con Stripe.' });
  }
  const slug = (sesion.client_reference_id || '').toString();
  const pagado = sesion.payment_status === 'paid';
  const monto = sesion.currency === 'mxn' && sesion.amount_total === saldo.PRECIO_MXN * 100;
  if (!pagado) return res.status(200).json({ ok: true, pendiente: true }); // OXXO: llega después como async_payment_succeeded
  if (!monto || !SLUG_HUB.test(slug) || !(await hubExiste(slug))) {
    return res.status(200).json({ ok: true, ignorado: true, motivo: 'pago que no corresponde a un paquete de un hub' });
  }
  try {
    const ahora = new Date().toISOString();
    const doc = await saldo.cargar(slug, kvLeer, ahora);
    const nuevo = saldo.agregarPaquete(doc, sesion.id, ahora, 'stripe');
    if (nuevo) await kvEscribir(`${slug}:saldo`, doc);
    return res.status(200).json({ ok: true, acreditado: nuevo, hub: slug });
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo acreditar el paquete.' }); // Stripe reintenta
  }
}

// ─── Zoom (Meeting SDK) para la clase del taller: GET zoom-firma?mn=<número de reunión> ───
// Firma (JWT HS256) que el navegador necesita para entrar a la reunión dentro de la plataforma.
// La clave secreta (ZOOM_SDK_SECRET) vive solo en Vercel: nunca sale de aquí.
// La firma no da acceso por sí sola: entrar a la reunión sigue pidiendo el número y la contraseña.
function firmaZoom(mn) {
  const key = process.env.ZOOM_SDK_KEY, secret = process.env.ZOOM_SDK_SECRET;
  if (!key || !secret) throw new Error('Zoom no está configurado (faltan ZOOM_SDK_KEY o ZOOM_SDK_SECRET).');
  const iat = Math.floor(Date.now() / 1000) - 30, exp = iat + 2 * 60 * 60; // válida 2 horas
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cuerpo = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ appKey: key, sdkKey: key, mn: String(mn), role: 0, iat, exp, tokenExp: exp });
  return cuerpo + '.' + crypto.createHmac('sha256', secret).update(cuerpo).digest('base64url');
}

function manejarZoomFirma(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Method not allowed' }); }
  const mn = String(req.query.mn || '').replace(/\D/g, '');
  if (!mn || mn.length < 9 || mn.length > 11) return res.status(400).json({ error: 'Número de reunión inválido.' });
  try {
    return res.status(200).json({ signature: firmaZoom(mn), sdkKey: process.env.ZOOM_SDK_KEY });
  } catch (e) {
    return res.status(500).json({ error: 'Zoom no está configurado todavía.' });
  }
}

module.exports = async function handler(req, res) {
  // Los datos cambian por dispositivo en cualquier momento: nunca cachear
  // esta respuesta (ni en el browser ni en el edge de Vercel), o un refresh
  // puede mostrar una copia vieja y dar la impresión de que se perdió lo guardado.
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  // jefeshub.com (GitHub Pages) vive en otro origen que agentes.jefeshub.com
  // (Vercel) — sin esto el navegador bloquea el fetch desde /davilada o el diagnóstico.
  const origenPermitido = ['https://jefeshub.com', 'https://clase.jefeshub.com'].includes(req.headers.origin) ? req.headers.origin : 'https://jefeshub.com';
  res.setHeader('Access-Control-Allow-Origin', origenPermitido);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Storage-Token, X-Hub-Codigo, X-Leads-Token, X-Evento-Codigo, Authorization');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const { key } = req.query;
  // Permite letras, numeros, "_", "-", ":" (prefijo multi-tenant "cliente:key")
  // y "." (subclaves tipo "brand-book.identidad"). Sigue rechazando espacios,
  // barras y comillas — cualquier caracter fuera de esta lista tumba el match.
  if (!key || Array.isArray(key) || !/^[a-zA-Z0-9_.:-]+$/.test(key)) {
    return res.status(400).json({ error: 'Key inválida.' });
  }

  if (key === 'zoom-firma') {
    return manejarZoomFirma(req, res);
  }

  if (key === 'leads') {
    return manejarLeads(req, res);
  }

  if (key === 'adn-previo') {
    return manejarAdnPrevio(req, res);
  }

  if (key === 'registros-evento') {
    return manejarRegistrosEvento(req, res);
  }

  if (key === 'saldo') {
    return manejarSaldo(req, res);
  }

  if (key === 'stripe-webhook') {
    return manejarStripeWebhook(req, res);
  }

  // Pago en la landing de GoHighLevel → acceso al taller (api/_lib/taller-pago.js).
  if (key === 'ghl-pago') {
    return tallerPago.manejarPagoGhl(req, res);
  }
  // La página de gracias de GHL revisa que el correo ya haya pagado antes de crear la contraseña.
  if (key === 'verificar-pago') {
    return tallerPago.manejarVerificarPago(req, res);
  }

  if (key === 'acceso-hub') {
    return manejarAccesoHub(req, res);
  }

  if (key === 'respaldo-hub') {
    return manejarRespaldoHub(req, res);
  }

  // El saldo y los registros de uso de cada hub solo los escribe el servidor: el token
  // compartido también lo usan los clientes para guardar su ADN, así que no basta.
  if (req.method === 'POST' && LLAVES_SOLO_SERVIDOR.test(key)) {
    return res.status(403).json({ error: 'Esta información solo la actualiza el sistema.' });
  }

  try {
    await ensureTable();
  } catch (err) {
    return res.status(500).json({ error: 'No se pudo conectar a la base de datos.' });
  }

  if (req.method === 'GET') {
    try {
      const { rows } = await sql`SELECT value, updated_at FROM kv_store WHERE key = ${key}`;
      return res.status(200).json({
        value: rows[0] ? rows[0].value : null,
        updatedAt: rows[0] ? rows[0].updated_at : null,
      });
    } catch (err) {
      return res.status(500).json({ error: 'Error leyendo storage.' });
    }
  }

  if (req.method === 'POST') {
    if (!PUBLIC_WRITE_KEYS.includes(key)) {
      // trim: un espacio o salto de linea de mas al copiar/pegar el token (ya sea
      // al escribirlo en el prompt o al pegarlo en las env vars de Vercel) rompe
      // la comparacion exacta y hace que el cliente borre el token guardado y
      // vuelva a pedirlo en cada guardado.
      const token = (req.headers['x-storage-token'] || '').toString().trim();
      const expected = (process.env.STORAGE_WRITE_TOKEN || '').trim();
      // Token maestro (dueña / equipo) o la llave de acceso del hub dueño de esta key (clientes).
      if (!(token && expected && token === expected) && !accesoHubValido(req, key)) {
        // Estado de la clase en vivo: también lo puede guardar ponente o soporte con su sesión (entra con correo y contraseña)
        if (!(key === CLASE_VIVO_KEY && (await sesionEquipoValida(req)))) {
          return res.status(401).json({ error: 'No autorizado.' });
        }
      }
    }
    const body = req.body || {};
    if (body.value === undefined) {
      return res.status(400).json({ error: 'Falta value.' });
    }
    const json = JSON.stringify(body.value);
    // 6MB: deja margen para el logo (base64, ya redimensionado a ~400px en el
    // cliente antes de guardarse) conviviendo con el resto del value en la misma key.
    if (json.length > 6000000) {
      return res.status(413).json({ error: 'Valor demasiado grande.' });
    }
    try {
      await sql`
        INSERT INTO kv_store (key, value, updated_at)
        VALUES (${key}, ${json}::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = ${json}::jsonb, updated_at = now()
      `;
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(500).json({ error: 'Error guardando en storage.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
};
