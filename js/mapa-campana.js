// Mapa de campaña (lienzo tipo N8N) para Estructura de Ads del Jefe de Anuncios.
// Cada tarjeta es una pieza del ecosistema: campaña de contenido, campaña de anuncios, objetivo de
// Meta Ads, WhatsApp, landing, pixel e inversión, correo, método de pago.
// - Contenido y Anuncios son tarjetas grandes "tipo Jefe": encabezado, lista de piezas con miniatura
//   (anuncios: las tres etapas en la misma tarjeta, separadas) y botón para trabajar con ese Jefe.
// - El "+" de cada tarjeta abre un menú con TODAS las opciones (las sugeridas van primero) y cada
//   tarjeta se puede unir libremente a otra con "Se conecta a".
// - Una Landing agrega sola Página de pago, Página de gracias y Acceso de compra.
// La parte lógica (sin pantalla) va aparte para poder probarla con node:test.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MapaCampana = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {

  var TIPOS = {
    contenido: { t: 'Campaña de contenido', hijos: ['anuncios'] },
    historias: { t: 'Campaña de historias', hijos: ['anuncios'] },
    anuncios:  { t: 'Campaña de anuncios', hijos: ['objetivo'] },
    objetivo:  { t: 'Objetivo de Meta Ads', hijos: ['whatsapp', 'landing', 'pixel', 'inversion'] },
    whatsapp:  { t: 'WhatsApp', hijos: ['seg_wa'] },
    landing:   { t: 'Landing page', hijos: ['seg_correo', 'seg_wa', 'pixel', 'inversion'] },
    pago:      { t: 'Página de pago', hijos: ['seg_correo', 'seg_wa'] },
    gracias:   { t: 'Página de gracias', hijos: ['seg_correo', 'seg_wa'] },
    acceso:    { t: 'Acceso de compra', hijos: ['seg_correo', 'seg_wa'] },
    seg_correo:{ t: 'Correo de seguimiento', hijos: [] },
    seg_wa:    { t: 'WhatsApp de seguimiento', hijos: [] },
    camp_wa:   { t: 'Campaña de WhatsApp', hijos: ['seg_wa'] },
    camp_correo:{ t: 'Campaña de correo', hijos: ['seg_correo'] },
    pixel:     { t: 'Pixel', hijos: [] },
    metodo_pago:{ t: 'Método de pago', hijos: [] },
    inversion: { t: 'Inversión', hijos: [] },
    producto:  { t: 'Producto', hijos: ['anuncios', 'contenido', 'historias', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'] }
  };
  // Lo que el menú del "+" sugiere primero, en cada tarjeta. Lo demás sale después.
  var SUGERIDOS = {
    producto: ['anuncios', 'contenido', 'historias', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'],
    anuncios: ['objetivo'],
    contenido: ['objetivo', 'anuncios'],
    historias: ['objetivo', 'anuncios'],
    objetivo: ['pixel', 'whatsapp', 'landing'],
    landing: ['pixel', 'landing'],
    whatsapp: ['seg_wa'],
    camp_wa: ['seg_wa'],
    camp_correo: ['seg_correo']
  };
  // Estos no aparecen en el menú: las páginas de la landing van solas y la Inversión va siempre con el Pixel.
  var NO_EN_MENU = { producto: 1, pago: 1, gracias: 1, acceso: 1, inversion: 1 };
  // Mismas 3 etapas del Jefe de Anuncios (ETAPA_AYUDA en jefe-anuncios.html): frío, tibio, caliente.
  var FASES = [
    { k: 'adquisicion', t: 'Apenas nos conocen · frío' },
    { k: 'consideracion', t: 'Ya nos conocen · consideración' },
    { k: 'conversion', t: 'Tomar acción · caliente' }
  ];
  var ANCHO = 230, ALTO = 96, SEPX = 290, SEPY = 118, ANCHO_RICO = 480, HUECO = 60;
  var PAGINAS = { landing: 1, pago: 1, gracias: 1, acceso: 1 };
  // Nodos donde el Jefe de WhatsApp y Ventas puede dar una sugerencia (según dónde estén en la cadena)
  var WA_NODOS = { whatsapp: 1, seg_wa: 1, camp_wa: 1 };
  var MINI = { pixel: 1, inversion: 1 };
  var RICOS = { contenido: 1, historias: 1, anuncios: 1 }; // tarjetas grandes tipo Jefe
  // Nodos redondos / cuadrados con icono (como el diseño del mapa): objetivo, WhatsApp, landing y sus páginas, seguimientos.
  var DISCOS = { objetivo: 1, whatsapp: 1, landing: 1, pago: 1, gracias: 1, acceso: 1, seg_correo: 1, seg_wa: 1 };
  var CON_PILDORA = { objetivo: 1, seg_correo: 1, seg_wa: 1 };
  var PASO_DISCO = 160; // separación de la landing y sus 3 páginas, en una fila
  var TAM_DISCO = function (t) { return (t === 'seg_correo' || t === 'seg_wa') ? 58 : 88; };

  // Tamaño (estimado) de una tarjeta. En pantalla se usa el tamaño real medido; esto sirve para acomodar sin pantalla.
  function anchoDe(n) { return RICOS[n.tipo] ? ANCHO_RICO : (MINI[n.tipo] ? 64 : (DISCOS[n.tipo] ? Math.max(TAM_DISCO(n.tipo), CON_PILDORA[n.tipo] ? 150 : 0) : ANCHO)); }
  function altoDe(n) {
    if (RICOS[n.tipo]) {
      var c = (n.piezas || []).length;
      return 170 + (c ? Math.min(c * 58 + (n.tipo === 'anuncios' ? 84 : 0), 260) : 44);
    }
    return MINI[n.tipo] ? 64 : (DISCOS[n.tipo] ? TAM_DISCO(n.tipo) + (CON_PILDORA[n.tipo] ? 34 : 0) : ALTO);
  }

  function nuevoId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // Crea un mapa vacío con la raíz del producto. v:2 = ya con la tarjeta única de anuncios.
  function mapaVacio(titulo) {
    return { v: 2, nodos: [{ id: 'raiz', tipo: 'producto', de: '', x: 40, y: 40, titulo: titulo || 'Producto o servicio', nota: '' }] };
  }

  // Baja la tarjeta nueva hasta un lugar donde no se encime con otra (w y h = tamaño de la nueva).
  function yLibre(mapa, x, y, w, h) {
    w = w || ANCHO; h = h || ALTO;
    var choca = function (yy) {
      return mapa.nodos.some(function (n) {
        return x < n.x + anchoDe(n) + 20 && n.x < x + w + 20 && yy < n.y + altoDe(n) + 16 && n.y < yy + h + 16;
      });
    };
    while (choca(y)) y += SEPY;
    return y;
  }

  // ¿`id` cuelga (directa o indirectamente) de `ancestroId`? Sirve para no unir una tarjeta con algo que ella misma contiene.
  function desciende(mapa, id, ancestroId) {
    var cur = id, pasos = 0;
    while (cur && pasos++ < 500) {
      if (cur === ancestroId) return true;
      var n = mapa.nodos.find(function (x) { return x.id === cur; });
      cur = n ? n.de : '';
    }
    return false;
  }
  // ¿Se puede unir `id` a `nuevoPadreId` sin hacer un ciclo?
  function descendientes(mapa, id) {
    var out = [], vistos = {}; vistos[id] = true;
    (function rec(x) { mapa.nodos.forEach(function (n) { if (n.de === x && !vistos[n.id]) { vistos[n.id] = true; out.push(n.id); rec(n.id); } }); })(id);
    return out;
  }
  function puedeUnir(mapa, id, nuevoPadreId) {
    return id !== nuevoPadreId && !!mapa.nodos.find(function (x) { return x.id === nuevoPadreId; }) && !desciende(mapa, nuevoPadreId, id);
  }

  // Agrega un nodo hijo de `padreId` respetando la regla general (la que usan las pruebas y las piezas traídas).
  function agregarHijo(mapa, padreId, tipo, datos) {
    var padre = mapa.nodos.find(function (n) { return n.id === padreId; });
    if (!padre) return null;
    var permitidos = (TIPOS[padre.tipo] || {}).hijos || [];
    if (permitidos.indexOf(tipo) < 0) return null;
    return crearNodo(mapa, padreId, tipo, datos);
  }

  // Crea la tarjeta a la derecha de `padreId` sin revisar la regla: el menú del "+" permite cualquier opción.
  function crearNodo(mapa, padreId, tipo, datos) {
    var padre = mapa.nodos.find(function (n) { return n.id === padreId; });
    if (!padre || !TIPOS[tipo]) return null;
    var molde = { tipo: tipo, piezas: [] };
    var x = padre.x + anchoDe(padre) + HUECO, y = yLibre(mapa, x, padre.y, anchoDe(molde), altoDe(molde));
    // Pixel e Inversión son círculos chiquitos justo arriba de su tarjeta; Pixel a la izquierda e Inversión a la derecha.
    if (MINI[tipo]) { x = padre.x + Math.round((anchoDe(padre) - 64) / 2) + (tipo === 'pixel' ? -40 : 40); y = padre.y - 92; }
    if (tipo === 'landing') {
      // La landing y sus 3 páginas van en una sola fila: se busca una fila libre para las 4.
      var filaLibre = function (yy) { for (var i = 0; i < 4; i++) { if (yLibre(mapa, x + i * PASO_DISCO, yy, 88, 88) !== yy) return false; } return true; };
      while (!filaLibre(y)) y += SEPY;
    }
    var nodo = { id: nuevoId(), tipo: tipo, de: padreId, x: x, y: y,
      titulo: (datos && datos.titulo) || TIPOS[tipo].t, nota: (datos && datos.nota) || '' };
    if (datos && datos.fase) nodo.fase = datos.fase;
    if (datos && datos.objetivo) nodo.objetivo = datos.objetivo;
    if (datos && datos.campana) nodo.campana = datos.campana;
    mapa.nodos.push(nodo);
    if (tipo === 'landing') {
      ['pago', 'gracias', 'acceso'].forEach(function (t, i) {
        var prev = i === 0 ? nodo : mapa.nodos[mapa.nodos.length - 1];
        mapa.nodos.push({ id: nuevoId(), tipo: t, de: prev.id, x: prev.x + PASO_DISCO, y: nodo.y, titulo: TIPOS[t].t, nota: '' });
      });
    }
    return nodo;
  }

  // Mapas viejos tenían una tarjeta de anuncios por etapa: se juntan en una sola (las etapas se separan dentro de la tarjeta).
  function fusionarAnuncios(mapa) {
    var ans = mapa.nodos.filter(function (n) { return n.tipo === 'anuncios'; });
    if (ans.length < 2) return mapa;
    var base = ans[0], fuera = {};
    ans.slice(1).forEach(function (o) {
      fuera[o.id] = true;
      base.piezas = base.piezas || [];
      (o.piezas || []).forEach(function (id) { if (base.piezas.indexOf(id) < 0) base.piezas.push(id); });
      mapa.nodos.forEach(function (n) { if (n.de === o.id) n.de = base.id; });
    });
    mapa.nodos = mapa.nodos.filter(function (n) { return !fuera[n.id]; });
    if (/^Anuncios ·/.test(base.titulo || '')) base.titulo = 'Anuncios';
    return mapa;
  }
  // Pasa un mapa guardado a la versión actual. Regresa true si cambió algo (para volver a acomodarlo y guardarlo).
  function migrar(mapa) {
    if (!mapa || mapa.v === 2) return false;
    fusionarAnuncios(mapa);
    mapa.v = 2;
    return true;
  }

  // Quita un nodo y todo lo que cuelga de él. La raíz no se quita.
  function quitarNodo(mapa, id) {
    if (id === 'raiz') return mapa;
    var fuera = {};
    (function marcar(x) {
      fuera[x] = true;
      mapa.nodos.forEach(function (n) { if (n.de === x && !fuera[n.id]) marcar(n.id); });
    })(id);
    mapa.nodos = mapa.nodos.filter(function (n) { return !fuera[n.id]; });
    mapa.nodos.forEach(function (n) { if (n.tambien) { n.tambien = n.tambien.filter(function (x) { return !fuera[x]; }); if (!n.tambien.length) delete n.tambien; } });
    return mapa;
  }

  // Conecta al mapa los anuncios y el contenido que ya se hicieron para este producto.
  // piezas: { anuncios:[{id,titulo,fase}], contenido:[{id,titulo}] }. Lo que ya está conectado en alguna
  // tarjeta no se repite: todos los anuncios van a UNA "Campaña de anuncios" (se reusa si ya existe; las
  // etapas se separan dentro de la tarjeta) y el contenido a una "Campaña de contenido".
  // Regresa cuántas piezas se conectaron.
  // Antes las historias iban dentro de la tarjeta de contenido (ids "c-..."). Ahora tienen su propia tarjeta (ids "h-..."):
  // si alguna quedó conectada en una tarjeta de contenido, se suelta de ahí para que pase a la de historias.
  function soltarHistoriasEnContenido(mapa, piezas) {
    var hist = {}; (piezas.historias || []).forEach(function (p) { if (p && p.id) hist['c-' + String(p.id).replace(/^h-/, '')] = 1; });
    mapa.nodos.forEach(function (n) { if (n.tipo === 'contenido' && n.piezas) n.piezas = n.piezas.filter(function (id) { return !hist[id]; }); });
  }
  function traerPiezas(mapa, piezas) {
    piezas = piezas || {};
    soltarHistoriasEnContenido(mapa, piezas);
    var usadas = {};
    mapa.nodos.forEach(function (n) { (n.piezas || []).forEach(function (id) { usadas[id] = true; }); });
    var total = 0;
    function destino(tipo) {
      var ya = mapa.nodos.find(function (n) { return n.tipo === tipo && n.de === 'raiz'; });
      if (ya) return ya;
      return agregarHijo(mapa, 'raiz', tipo, { titulo: tipo === 'anuncios' ? 'Anuncios' : tipo === 'historias' ? 'Historias del producto' : 'Contenido del producto' });
    }
    function conectar(nodo, id) { if (!nodo) return; nodo.piezas = (nodo.piezas || []).concat([id]); usadas[id] = true; total++; }
    (piezas.anuncios || []).forEach(function (p) {
      if (!p || !p.id || usadas[p.id]) return;
      conectar(destino('anuncios'), p.id);
    });
    (piezas.contenido || []).forEach(function (p) {
      if (!p || !p.id || usadas[p.id]) return;
      conectar(destino('contenido'), p.id);
    });
    (piezas.historias || []).forEach(function (p) {
      if (!p || !p.id || usadas[p.id]) return;
      conectar(destino('historias'), p.id);
    });
    return total;
  }

  // "Tu ecosistema completo": cada producto tiene SU PROPIO ecosistema. Se arma una tarjeta de producto por cada uno
  // (colgada de la raíz) y sus anuncios y su contenido van en las tarjetas de ESE producto, nunca revueltos.
  // piezas[i].producto = id del producto ('' = sin producto). productos: [{id,label}]. Regresa cuántas piezas se conectaron.
  // Si antes quedaron piezas revueltas en tarjetas pegadas a la raíz, se sueltan y se reparten por producto.
  function traerPiezasPorProducto(mapa, piezas, productos) {
    piezas = piezas || {}; productos = productos || [];
    soltarHistoriasEnContenido(mapa, piezas);
    var raiz = mapa.nodos.find(function (n) { return n.id === 'raiz'; });
    if (!raiz) return 0;
    // 1) soltar lo revuelto: tarjetas de anuncios/contenido pegadas a la raíz
    var sueltos = mapa.nodos.filter(function (n) { return n.de === 'raiz' && RICOS[n.tipo]; });
    sueltos.forEach(function (n) { n.piezas = []; });
    var nombre = function (id) { var p = productos.find(function (x) { return x.id === id; }); return p ? p.label : (id ? 'Producto' : 'Sin producto'); };
    var usadas = {};
    mapa.nodos.forEach(function (n) { (n.piezas || []).forEach(function (id) { usadas[id] = true; }); });
    var total = 0;
    function nodoProducto(id) {
      var ya = mapa.nodos.find(function (n) { return n.tipo === 'producto' && n.id !== 'raiz' && (n.producto || '') === id; });
      if (ya) return ya;
      var nuevo = crearNodo(mapa, 'raiz', 'producto', { titulo: nombre(id) });
      if (nuevo) nuevo.producto = id;
      return nuevo;
    }
    function destino(prod, tipo) {
      var ya = mapa.nodos.find(function (n) { return n.tipo === tipo && n.de === prod.id; });
      return ya || crearNodo(mapa, prod.id, tipo, { titulo: tipo === 'anuncios' ? 'Anuncios' : tipo === 'historias' ? 'Historias' : 'Contenido' });
    }
    ['anuncios', 'contenido', 'historias'].forEach(function (tipo) {
      (piezas[tipo] || []).forEach(function (p) {
        if (!p || !p.id || usadas[p.id]) return;
        var prod = nodoProducto(p.producto || ''); if (!prod) return;
        var d = destino(prod, tipo); if (!d) return;
        d.piezas = (d.piezas || []).concat([p.id]); usadas[p.id] = true; total++;
      });
    });
    // 2) las tarjetas sueltas que quedaron vacías y sin nada colgado se quitan
    sueltos.forEach(function (n) {
      var tieneHijos = mapa.nodos.some(function (x) { return x.de === n.id; });
      if (!(n.piezas || []).length && !tieneHijos) mapa.nodos = mapa.nodos.filter(function (x) { return x.id !== n.id; });
    });
    return total;
  }
  // Piezas nuevas (anuncios, contenido, historias) cuyo producto ya tiene su tarjeta en el mapa: se conectan solas a esa
  // tarjeta, sin tocar lo que ya estaba. Así lo que se hace después aparece en el mapa sin tener que "Elegir piezas".
  function conectarFaltantes(mapa, piezas, productos) {
    piezas = piezas || {}; productos = productos || [];
    var usadas = {}, total = 0;
    mapa.nodos.forEach(function (n) { (n.piezas || []).forEach(function (id) { usadas[id] = true; }); });
    var norm = function (t) { return String(t || '').trim().toLowerCase(); };
    function nodoProducto(id) {
      var pr = productos.find(function (x) { return x.id === id; });
      return mapa.nodos.find(function (n) {
        return n.tipo === 'producto' && n.id !== 'raiz' && ((n.producto || '') === id || (pr && norm(n.titulo) === norm(pr.label)));
      });
    }
    ['anuncios', 'contenido', 'historias'].forEach(function (tipo) {
      (piezas[tipo] || []).forEach(function (p) {
        if (!p || !p.id || !p.producto || usadas[p.id]) return;
        var prod = nodoProducto(p.producto); if (!prod) return;
        var d = mapa.nodos.find(function (n) { return n.tipo === tipo && n.de === prod.id; });
        if (!d) return;
        d.piezas = (d.piezas || []).concat([p.id]); usadas[p.id] = true; total++;
      });
    });
    return total;
  }
  // ¿Hay piezas revueltas pegadas a la raíz (de antes) que deban repartirse por producto?
  function hayRevueltas(mapa) {
    return mapa.nodos.some(function (n) { return n.de === 'raiz' && RICOS[n.tipo] && (n.piezas || []).length; });
  }

  // ── Ecosistema armado desde el Jefe 366 ──────────────────────────────────────────────────────
  // eco: { nombre?, web:{landing,pago,gracias}, secuencias:[{titulo,activa,mensajes:[...]}] }
  // Junta en el mapa los links del sitio y las secuencias de WhatsApp, y deja las campañas de contenido, historias y anuncios.
  // Lo que todavía no existe (campañas sin piezas, páginas sin link) se marca prox:true y se dibuja claro con "Próximamente".
  // Es idempotente: cada tarjeta que pone el Jefe 366 lleva eco (true o 'seq:<nombre>') y se reutiliza la próxima vez.
  function textoNorm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
  function linkHttps(v) { v = String(v || '').trim(); return v ? (/^https?:\/\//i.test(v) ? v : 'https://' + v) : ''; }
  function armarEcosistema(mapa, eco) {
    if (!mapa || !eco) return false;
    var antes = JSON.stringify(mapa.nodos);
    var web = eco.web || {};
    var raiz = mapa.nodos.find(function (n) { return n.id === 'raiz'; });
    // El producto es la tarjeta de producto que ya cuelga de la raíz ("Tu ecosistema completo") o, si no hay, la raíz.
    var P = mapa.nodos.find(function (n) { return n.tipo === 'producto' && n.id !== 'raiz'; }) || raiz;
    if (!P) return false;
    if (P === raiz && eco.nombre) P.titulo = eco.nombre;
    function hijo(padre, tipo) { return padre ? mapa.nodos.find(function (n) { return n.de === padre.id && n.tipo === tipo; }) : null; }
    function asegurar(padre, tipo, titulo) {
      var h = hijo(padre, tipo);
      if (h) return h;
      h = crearNodo(mapa, padre.id, tipo, { titulo: titulo });
      if (h) { h.eco = true; h.prox = true; }
      return h;
    }
    asegurar(P, 'contenido', 'Campaña de contenido');
    asegurar(P, 'historias', 'Campaña de historias');
    var anu = asegurar(P, 'anuncios', 'Campaña de anuncios');
    var obj = asegurar(anu, 'objetivo', 'Objetivo de Meta Ads');
    // La landing y sus páginas: si ya hay una landing en este producto se usa; si no, se crea una (con las 3 páginas) colgada del objetivo.
    var L = mapa.nodos.find(function (n) { return n.tipo === 'landing' && desciende(mapa, n.id, P.id); });
    if (!L && obj) {
      L = crearNodo(mapa, obj.id, 'landing', { titulo: 'Landing page' });
      if (L) {
        var c0 = L;
        L.eco = true; L.prox = true;
        ['pago', 'gracias', 'acceso'].forEach(function (t) { c0 = hijo(c0, t); if (c0) { c0.eco = true; c0.prox = true; } });
      }
    }
    var cadena = [], acceso = null, gracias = null;
    if (L) {
      cadena.push(L);
      ['pago', 'gracias', 'acceso'].forEach(function (t) { var h = hijo(cadena[cadena.length - 1], t); if (h) cadena.push(h); });
      acceso = cadena.find(function (n) { return n.tipo === 'acceso'; }) || null;
      gracias = cadena.find(function (n) { return n.tipo === 'gracias'; }) || null;
      var links = { landing: linkHttps(web.landing), pago: linkHttps(web.pago), gracias: linkHttps(web.gracias), acceso: '' };
      cadena.forEach(function (n) {
        var v = links[n.tipo];
        if (v && (!n.link || n.eco)) n.link = v;
        if (n.eco) n.prox = !n.link;
      });
    }
    // Las secuencias de WhatsApp van donde mejor encajan: la del demo cuelga de la landing, las de compra y clientes del acceso
    // (o de la página de gracias) y las demás (prospectos fríos, campañas) del objetivo de los anuncios.
    var vivas = {};
    (eco.secuencias || []).forEach(function (s) {
      if (!s || !s.titulo) return;
      var k = 'seq:' + textoNorm(s.titulo);
      vivas[k] = 1;
      var t = textoNorm(s.titulo + ' ' + (s.activa || ''));
      var padre = /demo|prueba/.test(t) ? L : /compra|cliente|recompra|fideliz|postventa/.test(t) ? (acceso || gracias || L) : obj;
      padre = padre || obj || P;
      var n = mapa.nodos.find(function (x) { return x.eco === k; });
      if (!n) { n = crearNodo(mapa, padre.id, 'seg_wa', { titulo: s.titulo }); if (!n) return; n.eco = k; }
      n.titulo = s.titulo; n.activa = s.activa || ''; n.mensajes = (s.mensajes || []).slice();
    });
    // Una secuencia que ya no está en el Jefe 366 se quita del mapa.
    mapa.nodos.filter(function (n) { return typeof n.eco === 'string' && n.eco.indexOf('seq:') === 0 && !vivas[n.eco]; })
      .forEach(function (n) { quitarNodo(mapa, n.id); });
    return JSON.stringify(mapa.nodos) !== antes;
  }

  // Líneas entre padre e hijo. `med` (opcional) = tamaños reales medidos en pantalla { id:{w,h} }.
  function conexiones(mapa, med) {
    var pos = {};
    mapa.nodos.forEach(function (n) { pos[n.id] = n; });
    var tam = function (n) { return (med && med[n.id]) || { w: anchoDe(n), h: altoDe(n) }; };
    // Los nodos redondos se conectan por el centro del círculo (no del conjunto círculo + etiqueta).
    var cy = function (n, t) { return t.cy != null ? t.cy : (DISCOS[n.tipo] ? TAM_DISCO(n.tipo) / 2 : t.h / 2); };
    var linea = function (n, pid, extra) {
      var p = pos[pid], tp = tam(p), tn = tam(n), l;
      // Los círculos chicos (Pixel / Inversión) se conectan por arriba de su tarjeta.
      if (MINI[n.tipo]) l = { x1: n.x + tn.w / 2, y1: n.y + tn.h, x2: p.x + tp.w / 2, y2: p.y };
      else l = { x1: p.x + tp.w, y1: p.y + cy(p, tp), x2: n.x, y2: n.y + cy(n, tn) };
      l.hijo = n.id; l.padre = pid; l.extra = !!extra;
      return l;
    };
    var out = mapa.nodos.filter(function (n) { return n.de && pos[n.de]; }).map(function (n) { return linea(n, n.de, false); });
    // Conexiones extra ("tambien"): una tarjeta puede recibir líneas de varias tarjetas.
    mapa.nodos.forEach(function (n) {
      (n.tambien || []).forEach(function (pid) { if (pos[pid] && pid !== n.id && pid !== n.de) out.push(linea(n, pid, true)); });
    });
    return out;
  }

  // Acomoda todo el mapa en columnas sin encimar tarjetas: cada hijo a la derecha de su padre.
  function acomodar(mapa, med) {
    var tam = function (n) { var m = med && med[n.id]; return m ? { w: m.w, h: m.h } : { w: anchoDe(n), h: altoDe(n) }; };
    var hijos = {}, vistos = {}, cursor = 40;
    mapa.nodos.forEach(function (n) { if (n.de && !MINI[n.tipo]) (hijos[n.de] = hijos[n.de] || []).push(n); });
    function colocar(n, x) {
      vistos[n.id] = true; n.x = x;
      var t = tam(n), kids = (hijos[n.id] || []).filter(function (k) { return !vistos[k.id]; });
      if (!kids.length) { n.y = cursor; cursor += t.h + 30; return; }
      kids.forEach(function (k) { colocar(k, x + t.w + HUECO); });
      var a = kids[0], b = kids[kids.length - 1];
      n.y = Math.max(40, Math.round((a.y + b.y + tam(b).h - t.h) / 2));
      cursor = Math.max(cursor, n.y + t.h + 30);
    }
    var raiz = mapa.nodos.find(function (n) { return n.id === 'raiz'; });
    if (raiz) colocar(raiz, 40);
    // Los círculos chicos van arriba de su tarjeta.
    mapa.nodos.forEach(function (n) {
      if (!MINI[n.tipo]) return;
      var p = mapa.nodos.find(function (x) { return x.id === n.de; });
      if (!p) return;
      n.x = p.x + Math.round((tam(p).w - 64) / 2) + (n.tipo === 'pixel' ? -40 : 40);
      n.y = p.y - 92;
    });
    return mapa;
  }

  // Alinea SIN juntar: cada tarjeta se queda donde está y solo se acomoda un poco con las vecinas.
  // 1) las que casi están en la misma columna se igualan; 2) las que casi están en la misma fila se igualan
  // (por el centro); 3) si algo queda encimado se baja lo mínimo. No cambia quién cuelga de quién.
  function alinear(mapa, med) {
    var tam = function (n) { var m = med && med[n.id]; return m ? { w: m.w, h: m.h } : { w: anchoDe(n), h: altoDe(n) }; };
    var por = {}; mapa.nodos.forEach(function (n) { por[n.id] = n; });
    var snap = function (v) { return Math.round(v / 10) * 10; };
    var libres = mapa.nodos.filter(function (n) { return !MINI[n.tipo]; });
    var TOL_X = 60, TOL_Y = 70, AIRE = 30;
    libres.forEach(function (n) { n.x = n.x || 0; n.y = n.y || 0; });
    // Agrupa valores cercanos: recorre en orden y corta cuando el salto es mayor que la tolerancia.
    function grupos(lista, valor, tol) {
      var orden = lista.slice().sort(function (p, q) { return valor(p) - valor(q); }), out = [], cur = [];
      orden.forEach(function (n) {
        if (cur.length && valor(n) - valor(cur[cur.length - 1]) > tol) { out.push(cur); cur = []; }
        cur.push(n);
      });
      if (cur.length) out.push(cur);
      return out;
    }
    // Columnas: mismo borde izquierdo.
    grupos(libres, function (n) { return n.x; }, TOL_X).forEach(function (g) {
      if (g.length < 2) return;
      var x = snap(g.reduce(function (t, n) { return t + n.x; }, 0) / g.length);
      g.forEach(function (n) { n.x = x; });
    });
    // Filas: mismo centro vertical, solo entre tarjetas que no quedan una sobre otra.
    var centro = function (n) { return n.y + tam(n).h / 2; };
    var encima = function (p, q) { var a = tam(p), b = tam(q); return p.x < q.x + b.w && q.x < p.x + a.w; };
    grupos(libres, centro, TOL_Y).forEach(function (g) {
      var fila = g.filter(function (n) { return !g.some(function (o) { return o !== n && encima(n, o); }); });
      if (fila.length < 2) return;
      var c = snap(fila.reduce(function (t, n) { return t + centro(n); }, 0) / fila.length);
      fila.forEach(function (n) { n.y = Math.max(40, snap(c - tam(n).h / 2)); });
    });
    // Encimados: la que está más abajo se baja lo justo.
    var orden = libres.slice().sort(function (p, q) { return p.y - q.y || p.x - q.x; });
    for (var i = 0; i < orden.length; i++) {
      for (var j = 0; j < i; j++) {
        var p = orden[j], q = orden[i], tp = tam(p), tq = tam(q);
        if (p.x < q.x + tq.w + 20 && q.x < p.x + tp.w + 20 && q.y < p.y + tp.h + AIRE && p.y < q.y + tq.h) q.y = snap(p.y + tp.h + AIRE);
      }
    }
    mapa.nodos.forEach(function (n) {
      if (!MINI[n.tipo]) return;
      var q = por[n.de]; if (!q) return;
      n.x = q.x + Math.round((tam(q).w - 64) / 2) + (n.tipo === 'pixel' ? -40 : 40); n.y = q.y - 92;
    });
    return mapa;
  }

  // ─── Textos de las piezas: "En proceso · vie 11 dic" ───────────────────────
  var ESTADOS = { idea: 'Idea', proceso: 'En proceso', programado: 'Programado', publicado: 'Publicado' };
  function fechaCorta(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    var d = new Date(iso + 'T12:00:00');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/[.,]/g, '');
  }
  function lineaEstado(p) {
    var linea = [ESTADOS[p.estado] || '', fechaCorta(p.fecha)].filter(Boolean).join(' · ');
    return linea || p.extra || '';
  }

  // ─── Pantalla: lienzo con zoom, arrastre y tarjetas ───────────────────────
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = '.mc{font-family:Barlow,sans-serif;color:#0F0E0C}' +
    '.mc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:6px 0 10px}' +
    '.mc-grupo{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '.mc-btn{font:700 13px Barlow,sans-serif;min-height:36px;padding:6px 14px;border-radius:10px;border:1.5px solid #0F0E0C;background:#fff;color:#0F0E0C;cursor:pointer}' +
    '.mc-btn.lima{background:#C9F507;border-color:#C9F507}' +
    '.mc-lienzo{position:relative;height:min(80vh,820px);min-height:460px;overflow:hidden;background:#F6F7F1;border:1px solid #E4E6DB;border-radius:16px;cursor:grab;touch-action:none;' +
      'background-image:radial-gradient(#E4E6DB 1px,transparent 1px);background-size:22px 22px}' +
    '.mc-lienzo.arrastrando{cursor:grabbing}' +
    '.mc-mundo{position:absolute;left:0;top:0;transform-origin:0 0}' +
    '.mc-svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}' +
    '.mc-card{position:absolute;width:' + ANCHO + 'px;min-height:' + ALTO + 'px;box-sizing:border-box;background:#fff;border:1.5px solid #0F0E0C;border-radius:14px;padding:10px 12px;cursor:move;box-shadow:0 2px 8px rgba(0,0,0,.06);user-select:none}' +
    '.mc-card.sel{box-shadow:0 0 0 3px #C9F507}' +
    '.mc-nombre{font:800 17px "Inter Tight",sans-serif !important}' +
    '.mc-rel{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:560px){.mc-rel{grid-template-columns:1fr}}' +
    '.mc-caja{display:grid;gap:6px;align-content:start;border:1.5px solid #E4E6DB;border-radius:12px;padding:8px 10px}' +
    '.mc-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '.mc-chip{display:inline-flex;align-items:center;gap:6px;background:#EEEFEA;border-radius:999px;padding:4px 6px 4px 10px;font:600 13px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#0F0E0C}' +
    '.mc-chip button{border:none;background:#0F0E0C;color:#C9F507;width:18px;height:18px;border-radius:50%;cursor:pointer;font:800 12px/1 Barlow,sans-serif;padding:0}' +
    '.mc-chip-mas{border:none;background:#0F0E0C;color:#C9F507;width:26px;height:26px;border-radius:50%;cursor:pointer;font:800 18px/1 Barlow,sans-serif;padding:0}' +
    '.mc-ctx{position:fixed;z-index:99999;background:#fff;border:1.5px solid #0F0E0C;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.25);padding:6px;display:grid;gap:2px;min-width:210px}' +
    '.mc-ctx button{border:none;background:none;text-align:left;font:600 14px Barlow,sans-serif;padding:9px 12px;border-radius:8px;cursor:pointer;color:#0F0E0C}' +
    '.mc-ctx button:hover{background:#C9F507}' +
    '.mc-marco{position:absolute;border:2px dashed #7BA800;background:rgba(201,245,7,.15);pointer-events:none;z-index:5}' +
    '.mc-lleva{display:grid;gap:4px;max-height:170px;overflow:auto;border:1.5px solid #E4E6DB;border-radius:10px;padding:8px 10px}' +
    '.mc-lleva-t{font:700 11.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055}' +
    '.mc-panel label.mc-lleva-op{display:flex;align-items:center;gap:8px;font:500 14px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#0F0E0C}' +
    '.mc-lleva-op input{width:auto;padding:0}' +
    '.mc-lin .mc-quitar{opacity:0;transition:opacity .12s}' +
    '.mc-lin:hover .mc-quitar{opacity:1}' +
    '.mc-quitar:hover circle{fill:#C9F507}' +
    '.mc-card.multi{box-shadow:0 0 0 3px #C9F507,0 0 0 6px rgba(15,14,12,.35)}' +
    '.mc-conectar{position:absolute;right:-10px;width:20px;height:20px;margin-top:-10px;border-radius:50%;background:#C9F507;border:2px solid #0F0E0C;box-sizing:border-box;cursor:crosshair;opacity:0;transition:opacity .12s;z-index:3}' +
    '.mc-card:hover .mc-conectar,.mc-card.sel .mc-conectar,.mc-card.multi .mc-conectar,.mc-mundo.uniendo .mc-conectar{opacity:1}' +
    '.mc-mundo.uniendo .mc-card.destino{box-shadow:0 0 0 3px #C9F507}' +
    '.mc-card.raiz{background:#C9F507;border-color:#C9F507}' +
    '.mc-card.pagina{background:#F6F7F1}' +
    '.mc-cab{display:flex;align-items:center;gap:8px}.mc-ico{flex:0 0 auto;color:#0F0E0C;display:flex}' +
    '.mc-tipo{font:700 10.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055}' +
    '.mc-tit{font:800 15px "Inter Tight",sans-serif;margin:2px 0 4px;word-break:break-word}' +
    '.mc-sub{font-size:12.5px;color:#5D6055}' +
    // Tarjetas grandes tipo Jefe (Contenido y Anuncios)
    '.mc-card.rico{width:' + ANCHO_RICO + 'px;min-height:0;padding:0;border:1.5px solid #E4E6DB;border-radius:18px;box-shadow:0 4px 18px rgba(15,14,12,.09)}' +
    '.mc-card.rico.sel{box-shadow:0 0 0 3px #C9F507,0 4px 18px rgba(15,14,12,.09)}' +
    '.mc-rc-in{padding:14px 16px 16px}' +
    '.mc-rc-cab{display:flex;align-items:center;gap:10px;margin-right:34px}' +
    '.mc-rc-logo{flex:0 0 auto;width:36px;height:36px;border-radius:10px;background:#C9F507;display:flex;align-items:center;justify-content:center;color:#0F0E0C}' +
    '.mc-rc-t{font:400 22px/1 "Bebas Neue","Inter Tight",sans-serif;letter-spacing:.02em;color:#0F0E0C}' +
    '.mc-rc-s{font:500 11.5px Barlow,sans-serif;color:#5D6055;margin-top:2px}' +
    '.mc-rc-n{display:flex;align-items:baseline;gap:8px;margin:10px 0 8px}' +
    '.mc-rc-num{font:400 32px/1 "Bebas Neue","Inter Tight",sans-serif;color:#0F0E0C}' +
    '.mc-rc-lbl{flex:1;font:500 12px Barlow,sans-serif;color:#5D6055}' +
    '.mc-rc-link{border:none;background:none;padding:0;font:700 12px Barlow,sans-serif;color:#0F0E0C;text-decoration:underline;cursor:pointer}' +
    '.mc-rc-lista{display:grid;gap:6px;max-height:260px;overflow:auto;padding-right:2px;cursor:default}' +
    '.mc-rc-sec{display:flex;justify-content:space-between;font:700 10.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055;padding:10px 2px 2px;border-top:1.5px solid #E4E6DB;margin-top:6px}' +
    '.mc-rc-sec:first-child{border-top:none;margin-top:0;padding-top:2px}' +
    '.mc-fila{display:flex;gap:10px;align-items:center;background:#F6F7F1;border-radius:12px;padding:8px 10px;cursor:pointer}.mc-fila:hover{box-shadow:0 0 0 2px #C9F507}' +
    '.mc-th{position:relative;flex:0 0 auto;width:38px;height:50px;border-radius:9px;background:#0F0E0C;overflow:hidden;display:flex;align-items:center;justify-content:center}' +
    '.mc-th img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}' +
    '.mc-th-tag{position:relative;font:800 9px "Inter Tight",sans-serif;letter-spacing:.04em;color:#C9F507}' +
    '.mc-th.con-img .mc-th-tag{position:absolute;left:3px;bottom:3px;background:#0F0E0C;border-radius:5px;padding:1px 4px}' +
    '.mc-fila-txt{display:grid;min-width:0}' +
    '.mc-fila-txt b{font:800 13px "Inter Tight",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#0F0E0C}' +
    '.mc-fila-txt small{font:500 11.5px Barlow,sans-serif;color:#5D6055}' +
    '.mc-rc-vacio{font:500 12.5px Barlow,sans-serif;color:#5D6055;background:#F6F7F1;border-radius:12px;padding:12px}' +
    '.mc-card.rico.fijo .mc-rc-in{display:flex;flex-direction:column;height:100%;box-sizing:border-box;overflow:hidden}' +
    '.mc-card.rico.fijo .mc-rc-lista{flex:1;min-height:0;max-height:none}' +
    '.mc-card.rico.todo .mc-rc-lista{max-height:none;overflow:visible}' +
    '.mc-rs{position:absolute;right:6px;bottom:6px;width:26px;height:26px;border:none;border-radius:8px;background:#EEEFEA;color:#0F0E0C;cursor:nwse-resize;display:flex;align-items:center;justify-content:center;padding:0;touch-action:none}' +
    '.mc-rs:hover{background:#C9F507}' +
    '.mc-rc-ir{display:block;width:100%;margin-top:12px;border:none;border-radius:99px;background:#C9F507;color:#0F0E0C;font:800 12.5px Barlow,sans-serif;padding:10px 12px;cursor:pointer}' +
    '.mc-panel{margin-top:12px;background:#fff;border:1px solid #E4E6DB;border-radius:14px;padding:14px 16px;display:grid;gap:10px}' +
    '.mc-panel-t{font:800 17px "Inter Tight",sans-serif}' +
    '.mc-panel label{font:700 11.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055;display:grid;gap:4px}' +
    '.mc-panel input,.mc-panel select,.mc-panel textarea{font:500 14px Barlow,sans-serif;padding:8px 10px;border:1.5px solid #E4E6DB;border-radius:10px;color:#0F0E0C;text-transform:none;letter-spacing:0;background:#fff}' +
    '.mc-ayuda{font-size:12.5px;color:#5D6055}' +
    '.mc-cuenta{display:inline-block;margin-top:4px;font:700 11.5px Barlow,sans-serif;background:#0F0E0C;color:#C9F507;border-radius:99px;padding:2px 8px}' +
    '.mc-pop-box .mc-pz-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font:700 11.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055;margin-bottom:6px}' +
    '.mc-pop-box .mc-pz-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;max-height:60vh;overflow:auto;padding:2px}' +
    '.mc-pop-box .mc-pz{display:flex;gap:10px;align-items:center;background:#EEEFEA;border:2px solid transparent;border-radius:14px;padding:10px 12px;cursor:pointer;font:500 13.5px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#0F0E0C}' +
    '.mc-pop-box .mc-pz.on{border-color:#0F0E0C;background:#fff}' +
    '.mc-pop-box .mc-pz input{display:none}' +
    '.mc-pop-box .mc-pz-tag{flex:0 0 auto;width:44px;height:44px;border-radius:10px;background:#0F0E0C;color:#C9F507;font:800 11px "Inter Tight",sans-serif;display:flex;align-items:center;justify-content:center;letter-spacing:.04em}' +
    '.mc-pop-box .mc-pz-txt{display:grid;gap:2px;min-width:0}' +
    '.mc-pop-box .mc-pz-txt b{font:800 14px "Inter Tight",sans-serif;word-break:break-word}' +
    '.mc-pop-box .mc-pz-txt small{color:#5D6055;font-size:12.5px}' +
    '.mc-plus{position:absolute;right:-14px;top:-14px;width:38px;height:38px;border-radius:50%;border:none;background:#0F0E0C;color:#C9F507;font:800 24px/1 Barlow,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;padding:0}' +
    '.mc-pop{position:fixed;inset:0;background:rgba(15,14,12,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}' +
    '.mc-pop[hidden]{display:none}' +
    '.mc-pop-box{background:#fff;border-radius:18px;padding:18px;width:min(380px,100%);display:grid;gap:8px;box-shadow:0 10px 40px rgba(0,0,0,.25);font-family:Barlow,sans-serif;max-height:90vh;overflow:auto}' +
    '.mc-pop-box .mc-panel{border:none;padding:0;margin:0}' +
    '.mc-analizar{display:flex;gap:12px;align-items:center;text-align:left;width:100%;border:1.5px solid #0F0E0C;background:#C9F507;border-radius:14px;padding:10px 14px;cursor:pointer;font:800 15px "Inter Tight",sans-serif;color:#0F0E0C}' +
    '.mc-analizar img{width:38px;height:38px;object-fit:contain;flex:0 0 auto}' +
    '.mc-analizar small{display:block;font:500 12px Barlow,sans-serif;margin-top:2px}' +
    '.mc-pop-pie{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}' +
    '.mc-disc.vista{position:relative;overflow:hidden;padding:0;width:140px!important;height:104px!important;justify-content:flex-end;background:#fff}' +
    '.mc-disc.vista iframe{position:absolute;left:0;top:0;width:1120px;height:830px;transform:scale(.125);transform-origin:0 0;border:0;pointer-events:none;background:#fff}' +
    '.mc-disc.vista span{position:relative;z-index:1;width:100%;box-sizing:border-box;background:rgba(255,255,255,.92);padding:3px 4px;font-size:11px}' +
    '.mc-disc.vista svg{display:none}' +
    '.mc-pop-box.ancho{width:min(780px,100%)}' +
    '.mc-pop-box h4{font:800 18px "Inter Tight",sans-serif;margin:0 0 4px;color:#0F0E0C}' +
    '.mc-ob{display:grid;gap:6px;background:#EEEFEA;border:2px solid transparent;border-radius:14px;padding:10px 12px;cursor:pointer;text-align:left;font-family:Barlow,sans-serif;color:#0F0E0C}' +
    '.mc-ob.on{border-color:#0F0E0C;background:#fff}' +
    '.mc-ob b{font:800 15px "Inter Tight",sans-serif}.mc-ob small{font-size:12.5px;color:#5D6055}' +
    '.mc-ob-t{display:flex;align-items:center;gap:10px}' +
    '.mc-ob-ic{flex:0 0 auto;width:40px;height:40px;border-radius:11px;background:#C9F507;display:flex;align-items:center;justify-content:center;color:#0F0E0C}' +
    '.mc-ob-ic svg{width:24px;height:24px}' +
    '.mc-sub-op{display:inline-flex;align-items:center;gap:6px}' +
    '.mc-sub-ic{display:flex}.mc-sub-ic svg{width:16px;height:16px}' +
    '.mc-subs{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}' +
    '.mc-sub-op{font:700 12.5px Barlow,sans-serif;border:1.5px solid #0F0E0C;background:#fff;border-radius:99px;padding:5px 12px;cursor:pointer;color:#0F0E0C}' +
    '.mc-sub-op.on{background:#C9F507}' +
    '.mc-pop-op{font:700 14px Barlow,sans-serif;text-align:left;padding:11px 14px;border-radius:12px;border:1.5px solid #E4E6DB;background:#EEEFEA;color:#0F0E0C;cursor:pointer}' +
    '.mc-pop-op:hover{border-color:#0F0E0C;background:#C9F507}' +
    '.mc-card.nodo{width:auto;min-height:0;padding:0;border:none;background:none;box-shadow:none;border-radius:0;display:flex;flex-direction:column;align-items:center;gap:8px}' +
    '.mc-card.nodo.sel{box-shadow:none}.mc-card.nodo.sel .mc-disc{box-shadow:0 0 0 3px #C9F507}' +
    '.mc-disc{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#0F0E0C;text-align:center;font:800 12px/1.1 "Inter Tight",sans-serif;text-transform:uppercase;letter-spacing:.02em}' +
    '.mc-disc svg{width:34px;height:34px}' +
    '.mc-disc.gris{border-radius:50%;background:#D5D9E0}.mc-disc.gris svg{width:48px;height:48px}' +
    '.mc-disc.chico{border-radius:50%;background:#D5D9E0}.mc-disc.chico svg{width:26px;height:26px}' +
    '.mc-disc.punteado{background:#fff;border:2.5px dotted #C9F507}.mc-disc.redondo{border-radius:50%}.mc-disc.cuadro{border-radius:20px}' +
    '.mc-disc.pagina{background:#E7E9EC;border:2px dotted #9AA0A6;border-radius:14px}' +
    '.mc-pildora{background:#C9F507;color:#0F0E0C;border-radius:99px;padding:3px 10px;font:800 10px "Inter Tight",sans-serif;text-transform:uppercase;letter-spacing:.02em;white-space:nowrap}' +
    '.mc-plus.fin{right:auto;left:calc(100% + 40px);top:calc(var(--dh,88px) / 2 - 19px);width:40px;height:40px;font-size:26px}' +
    '.mc-plus.fin::before{content:"";position:absolute;right:100%;top:50%;width:38px;border-top:3px dotted #0F0E0C}' +
    '.mc-card.mini{width:64px;min-height:64px;height:64px;border-radius:50%;padding:0;display:flex;align-items:center;justify-content:center;background:#E4E6DB}' +
    '.mc-card.mini .mc-tipo,.mc-card.mini .mc-tit{display:none}' +
    '.mc-card.mini .mc-cab{margin:0}' +
    '.mc-card.mini .mc-sub{position:absolute;top:70px;left:-40px;width:144px;text-align:center;font-weight:700;color:#0F0E0C;font-size:12px}' +
    // Lo que todavía no existe: colores muy clarito y la leyenda "Próximamente".
    '.mc-card.prox{opacity:.55;transition:opacity .15s}.mc-card.prox:hover{opacity:1}' +
    '.mc-card.rico.prox{border:1.5px dashed #C9CDBE;background:#FAFBF6;box-shadow:none}' +
    '.mc-card.prox .mc-rc-logo{background:#EEF6C8}.mc-card.prox .mc-rc-t{color:#5D6055}' +
    '.mc-card.prox .mc-rc-num{color:#9AA08C}.mc-card.prox .mc-rc-ir{background:#EEF6C8}' +
    '.mc-card.prox .mc-disc{border-style:dashed;background:#FAFBF6}' +
    '.mc-pildora.prox{background:#EEF6C8;color:#5D6055}' +
    '.mc-pildora{max-width:220px;overflow:hidden;text-overflow:ellipsis}';
  var cssPuesto = false;
  function ponerCss() { if (cssPuesto || typeof document === 'undefined') return; cssPuesto = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  var P = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var MUNDO = P + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/></svg>';
  var WA = P + '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9.2 8.8c.2 2.6 2.4 4.8 5 5l1.1-1.1-1.6-.9-.8.6c-.9-.4-1.6-1.1-2-2l.6-.8-.9-1.6z"/></svg>';
  var CORREO = P + '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/></svg>';
  var ICONOS = {
    producto: P + '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
    contenido: P + '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    historias: P + '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><circle cx="12" cy="7.5" r="1.6"/><path d="M10 18h4"/></svg>',
    anuncios: P + '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg>',
    objetivo: P + '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/></svg>',
    whatsapp: WA, seg_wa: WA, seg_correo: CORREO,
    landing: MUNDO, pago: MUNDO, gracias: MUNDO, acceso: MUNDO,
    camp_wa: WA, camp_correo: CORREO,
    pixel: P + '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
    metodo_pago: P + '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/></svg>',
    inversion: P + '<path d="M3 17l5.5-5.5 4 4L21 7"/><path d="M15 7h6v6"/></svg>'
  };
  // Encabezado de las tarjetas grandes tipo Jefe.
  var JEFE = {
    historias: { nombre: 'JEFE DE CONTENIDO · HISTORIAS', sub: 'Historias de Instagram y Facebook', tag: 'HIST', unidad: ['historia conectada', 'historias conectadas'], ir: 'Trabajar con Jefe de Contenido ›' },
    contenido: { nombre: 'JEFE DE CONTENIDO', sub: 'Posts y reels con tu voz', tag: 'POST', unidad: ['pieza conectada', 'piezas conectadas'], ir: 'Trabajar con Jefe de Contenido ›' },
    anuncios: { nombre: 'JEFE DE ANUNCIOS', sub: 'Anuncios listos para Meta', tag: 'AD', unidad: ['anuncio conectado', 'anuncios conectados'], ir: 'Trabajar con Jefe de Anuncios ›' }
  };

  // Iconos de los objetivos (los de la imagen de Meta) y de los subobjetivos.
  var IC = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var ICO_OBJ = {
    reconocimiento: IC('<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/>'),
    trafico: IC('<path d="M5 3l5 15 2.5-6L19 9.5z"/><path d="M13 13l5 5"/>'),
    interaccion: IC('<path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>'),
    leads: IC('<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M6.5 20c0-3 2.5-5 5.5-5s5.5 2 5.5 5M1.5 18c0-2 1.5-3.5 3.5-3.5M22.5 18c0-2-1.5-3.5-3.5-3.5"/>'),
    promocion_app: IC('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 8v6m-3-3l3 3 3-3M10.5 18.5h3"/>'),
    ventas: IC('<path d="M3 4h3l2.4 10.5h9.6L20 7H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>')
  };
  function icoSub(t) {
    t = (t || '').toLowerCase();
    if (/whatsapp/.test(t)) return IC('<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9.2 8.8c.2 2.6 2.4 4.8 5 5l1.1-1.1-1.6-.9-.8.6c-.9-.4-1.6-1.1-2-2l.6-.8-.9-1.6z"/>');
    if (/messenger|mensaje|direct|respuestas/.test(t)) return IC('<path d="M4 5h16v11H9l-5 4z"/>');
    if (/llamada/.test(t)) return IC('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>');
    if (/aplicaci|instalaci/.test(t)) return IC('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>');
    if (/cat[aá]logo/.test(t)) return IC('<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>');
    if (/formulario/.test(t)) return IC('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>');
    if (/video/.test(t)) return IC('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>');
    if (/alcance|impresion|recordaci/.test(t)) return IC('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>');
    if (/publicaci|evento/.test(t)) return IC('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>');
    return IC('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/>');
  }
  // Objetivos de campaña de Meta Ads y sus subobjetivos (son de Meta, no de ninguna marca).
  var META_OBJ = [
    { k: 'reconocimiento', e: '📣', t: 'Reconocimiento', d: 'Que más personas conozcan tu marca, negocio o producto.', s: ['Maximizar el alcance', 'Maximizar impresiones', 'Recordación del anuncio'] },
    { k: 'trafico', e: '🚦', t: 'Tráfico', d: 'Llevar personas a un destino específico.', s: ['Sitio web', 'Aplicación', 'Messenger', 'WhatsApp', 'Instagram Direct', 'Llamadas'] },
    { k: 'interaccion', e: '💬', t: 'Interacción', d: 'Conseguir que las personas interactúen con tu negocio.', s: ['Mensajes (WhatsApp, Messenger o Instagram Direct)', 'Reproducciones de video', 'Interacción con publicaciones', 'Respuestas a eventos'] },
    { k: 'leads', e: '🎯', t: 'Clientes potenciales', d: 'Obtener información de personas interesadas en tus productos o servicios.', s: ['Formularios instantáneos', 'Sitio web (formularios en tu página)', 'Messenger', 'Instagram Direct', 'WhatsApp', 'Llamadas'] },
    { k: 'promocion_app', e: '📱', t: 'Promoción de aplicaciones', d: 'Conseguir que las personas instalen o utilicen una aplicación.', s: ['Instalaciones de la aplicación', 'Eventos dentro de la aplicación'] },
    { k: 'ventas', e: '💰', t: 'Ventas', d: 'Buscar que las personas realicen una compra o conversión.', s: ['Sitio web', 'Aplicación', 'Sitio web y aplicación', 'WhatsApp o mensajería', 'Catálogo de productos'] }
  ];

  // opts: { key, titulo, storage, campanas:[{id,label}], objetivos:[{key,label}],
  //   productos:[{id,label,grupo}], productoActual, onProducto(id), onEditarPieza(tipo,id,valor), onIr(tipo), onAbrirPieza(tipo,id),
  //   piezas:{anuncios:[{id,titulo,fase,extra,estado,fecha,miniatura}], contenido:[{id,titulo,extra,estado,fecha,miniatura}]} }
  function montar(host, opts) {
    ponerCss();
    opts = opts || {};
    var st = { mapa: mapaVacio(opts.titulo), sel: 'raiz', multi: {}, z: 1, px: 30, py: 30, med: {} };
    var pila = [], rehacerPila = [], ultimo = JSON.stringify(st.mapa), tUlt = 0; // historial para deshacer / rehacer
    var timer = null;
    host.innerHTML = '<div class="mc"><div class="mc-bar"><div class="mc-grupo">' +
      '<button type="button" class="mc-btn lima" data-mc="nuevo-eco">+ Nuevo Ecosistema</button>' +
      '<button type="button" class="mc-btn" data-mc="traer">Traer lo que ya hicimos</button>' +
      '<button type="button" class="mc-btn" data-mc="acomodar">Acomodar</button>' +
      '<button type="button" class="mc-btn" data-mc="deshacer" title="Deshacer (Ctrl + Z)">↶ Deshacer</button>' +
      '<button type="button" class="mc-btn" data-mc="rehacer" title="Rehacer (Ctrl + Y)">↷ Rehacer</button></div>' +
      '<div class="mc-grupo"><button type="button" class="mc-btn" data-mc="menos" aria-label="Alejar">−</button>' +
      '<span class="mc-ayuda" data-mc="porc">100%</span><button type="button" class="mc-btn" data-mc="mas" aria-label="Acercar">+</button>' +
      '<button type="button" class="mc-btn" data-mc="ajustar">Ver todo</button></div></div>' +
      '<div class="mc-pop" data-mc="pop" hidden></div>' +
      '<div class="mc-lienzo" data-mc="lienzo"><div class="mc-mundo" data-mc="mundo"><svg class="mc-svg" width="4000" height="3000" data-mc="svg"></svg><div data-mc="tarjetas"></div></div></div>' +
      '<div data-mc="panel"></div>' +
      '<p class="mc-ayuda">Arrastra el fondo para moverte y las tarjetas para acomodarlas. Al mover una tarjeta se mueve con todo lo que cuelga de ella (Alt + arrastrar la mueve sola). Shift + clic, o Shift + arrastrar el fondo, elige varias tarjetas para moverlas juntas. Clic derecho en una tarjeta o en su + da más opciones. Arrastra el punto verde del borde de una tarjeta hasta otra para conectarlas (doble clic en una línea la quita). Ctrl + Z deshace. Ctrl + rueda del ratón para acercar o alejar. El + de cada tarjeta abre lo que puedes agregar.</p></div>';
    var $ = function (s) { return host.querySelector('[data-mc="' + s + '"]'); };
    var lienzo = $('lienzo'), mundo = $('mundo'), svg = $('svg'), tarj = $('tarjetas'), panel = $('panel');
    var popEl = $('pop');
    var popObj = '', popInv = ''; // tarjeta de la que está abierta la ventana de objetivo / inversión (no se guardan como data-* del popup: los clics los confundirían)
    var popPiezas = null; // id de la campaña cuyo cuadro de piezas está abierto

    function nodo(id) { return st.mapa.nodos.find(function (x) { return x.id === id; }); }
    var PZ = opts.piezas || {};
    function listaDe(tipo) { return tipo === 'anuncios' ? (PZ.anuncios || []) : tipo === 'contenido' ? (PZ.contenido || []) : tipo === 'historias' ? (PZ.historias || []) : []; }
    function piezasDe(n) {
      var mias = n.piezas || [];
      return listaDe(n.tipo).filter(function (p) { return mias.indexOf(p.id) >= 0; });
    }
    function etapaDe(tipo, p) {
      if (tipo !== 'anuncios') return '';
      var f = FASES.find(function (x) { return x.k === p.fase; }); return f ? f.t.split(' · ')[0] : 'Sin etapa';
    }
    function ordenarPorFecha(lista) {
      return lista.slice().sort(function (a, b) { var fa = a.fecha || '9999', fb = b.fecha || '9999'; return fa < fb ? -1 : fa > fb ? 1 : 0; });
    }
    function tam(n) { var m = st.med[n.id]; return m && m.w ? m : { w: anchoDe(n), h: altoDe(n) }; }

    // Menú del "+": todas las opciones; las sugeridas primero. Pixel se ofrece como "Pixel e Inversión" (siempre juntos).
    function opcionesMenu(tipo) {
      var orden = (SUGERIDOS[tipo] || []).concat(Object.keys(TIPOS));
      var vistos = {}, out = [];
      orden.forEach(function (k) {
        if (NO_EN_MENU[k] || vistos[k]) return;
        vistos[k] = true;
        if (k === 'pixel') out.push({ tipo: 'par', t: 'Pixel e Inversión' });
        else out.push({ tipo: k, t: TIPOS[k].t });
      });
      return out;
    }
    function abrirPop(id) {
      var n = nodo(id); if (!n) return;
      popPiezas = null;
      popEl.innerHTML = '<div class="mc-pop-box"><h4>¿Qué quieres agregar?</h4>' +
        opcionesMenu(n.tipo).map(function (o) { return '<button type="button" class="mc-pop-op" data-add="' + n.id + '" data-tipo="' + o.tipo + '">' + esc(o.t) + '</button>'; }).join('') +
        '<button type="button" class="mc-btn" data-mc="cerrar-pop">Cancelar</button></div>';
      popEl.hidden = false;
    }
    // Cuadro de piezas (anuncios o contenido) que se abre desde la tarjeta.
    function abrirPiezas(id) {
      var n = nodo(id); if (!n || !RICOS[n.tipo]) return;
      st.sel = id; popPiezas = id;
      var todas = listaDe(n.tipo), mias = n.piezas || [];
      var elegidas = todas.filter(function (p) { return mias.indexOf(p.id) >= 0; }).length;
      var cuerpo = todas.length ? '<div class="mc-pz-grid">' + todas.map(function (p) {
          var on = mias.indexOf(p.id) >= 0;
          return '<label class="mc-pz' + (on ? ' on' : '') + '"><input type="checkbox" data-pieza="' + esc(p.id) + '"' + (on ? ' checked' : '') + '>' +
            '<span class="mc-pz-tag">' + JEFE[n.tipo].tag + '</span>' +
            '<span class="mc-pz-txt"><b>' + esc(p.titulo || '(sin título)') + '</b><small>' + esc([etapaDe(n.tipo, p), lineaEstado(p)].filter(Boolean).join(' · ')) + '</small></span></label>';
        }).join('') + '</div>'
        : '<div class="mc-ayuda">' + (n.tipo === 'anuncios' ? 'Todavía no hay anuncios guardados para este producto. Hazlos en el Generador con IA.' : 'Todavía no hay contenido guardado para este producto. Hazlo en el Jefe de Contenido.') + '</div>';
      popEl.innerHTML = '<div class="mc-pop-box ancho"><div class="mc-pz-head"><span>' +
        (n.tipo === 'anuncios' ? 'Anuncios de este producto (de cualquier etapa)' : n.tipo === 'historias' ? 'Historias de este producto' : 'Contenido de este producto') + '</span><span class="mc-cuenta">' +
        elegidas + ' elegido' + (elegidas === 1 ? '' : 's') + '</span></div>' + cuerpo +
        '<div><button type="button" class="mc-btn lima" data-mc="cerrar-pop">Listo</button></div></div>';
      popEl.hidden = false;
    }
    // Elegir el objetivo de Meta Ads (y su subobjetivo) al picar la tarjeta.
    function abrirObjetivo(id) {
      var n = nodo(id); if (!n || n.tipo !== 'objetivo') return;
      popPiezas = null;
      popEl.innerHTML = '<div class="mc-pop-box ancho"><h4>Objetivo de campaña en Meta Ads</h4><div class="mc-ayuda">Elige el objetivo y el resultado que quieres lograr.</div>' +
        META_OBJ.map(function (o) {
          var on = n.objetivo === o.k;
          return '<div class="mc-ob' + (on ? ' on' : '') + '" role="button" tabindex="0" data-obj="' + o.k + '"><b class="mc-ob-t"><span class="mc-ob-ic">' + ICO_OBJ[o.k] + '</span>' + o.t + '</b><small>' + esc(o.d) + '</small>' +
            (on ? '<div class="mc-subs">' + o.s.map(function (x) { return '<button type="button" class="mc-sub-op' + (n.sub === x ? ' on' : '') + '" data-subobj="' + esc(x) + '"><span class="mc-sub-ic">' + icoSub(x) + '</span>' + esc(x) + '</button>'; }).join('') + '</div>' : '') + '</div>';
        }).join('') + '<div class="mc-pop-pie"><button type="button" class="mc-btn lima" data-mc="cerrar-pop">Listo</button><button type="button" class="mc-btn" data-mc="mas-op">Más opciones</button></div></div>';
      popEl.hidden = false;
      popObj = id;
    }
    // Inversión: cuánto, si es por día o total, y si es por campaña o por conjunto de anuncios.
    function abrirInversion(id) {
      var n = nodo(id); if (!n || n.tipo !== 'inversion') return;
      popPiezas = null;
      var op = function (campo, val, txt) { return '<button type="button" class="mc-sub-op' + ((n[campo] || (campo === 'nivel' ? 'campana' : 'dia')) === val ? ' on' : '') + '" data-inv="' + campo + '" data-val="' + val + '">' + txt + '</button>'; };
      popEl.innerHTML = '<div class="mc-pop-box"><h4>Inversión</h4>' +
        '<label class="mc-ayuda">¿Cuánto vas a invertir? (MXN)</label><input type="number" min="0" data-inv-monto value="' + esc(n.monto || '') + '" style="font:600 16px Barlow,sans-serif;padding:10px;border:1.5px solid #E4E6DB;border-radius:10px">' +
        '<label class="mc-ayuda">¿Cada cuánto?</label><div class="mc-subs">' + op('periodo', 'dia', 'Por día') + op('periodo', 'total', 'Total de la campaña') + '</div>' +
        '<label class="mc-ayuda">¿Dónde se pone?</label><div class="mc-subs">' + op('nivel', 'campana', 'Por campaña') + op('nivel', 'conjunto', 'Por conjunto de anuncios') + '</div>' +
        '<div class="mc-pop-pie"><button type="button" class="mc-btn lima" data-mc="cerrar-pop">Listo</button><button type="button" class="mc-btn" data-mc="mas-op">Más opciones</button></div></div>';
      popEl.hidden = false;
      popInv = id;
    }
    function cerrarPop() { popEl.hidden = true; popEl.innerHTML = ''; popObj = ''; popInv = ''; popPiezas = null; }

    function guardar() {
      var snap = JSON.stringify(st.mapa);
      if (snap !== ultimo) {
        var ahora = Date.now();
        if (ahora - tUlt > 500 || !pila.length) { pila.push(ultimo); if (pila.length > 60) pila.shift(); }
        ultimo = snap; tUlt = ahora; rehacerPila = [];
      }
      clearTimeout(timer);
      timer = setTimeout(function () {
        if (opts.storage && opts.key) Promise.resolve(opts.storage.set(opts.key, JSON.stringify(st.mapa))).catch(function () {});
      }, 400);
    }
    function aplicarVista() {
      mundo.style.transform = 'translate(' + st.px + 'px,' + st.py + 'px) scale(' + st.z + ')';
      $('porc').textContent = Math.round(st.z * 100) + '%';
    }
    function dibujarLineas() {
      // Cada línea va del padre (de donde sale) a la tarjeta que lleva: la punta de flecha marca el sentido.
      // Al pasar el ratón por la línea aparece un botón × en el centro para quitarla.
      svg.innerHTML = '<defs><marker id="mc-flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#0F0E0C"/></marker></defs>' +
        conexiones(st.mapa, st.med).map(function (c) {
        var mx = (c.x1 + c.x2) / 2, my = (c.y1 + c.y2) / 2;
        var d = 'M' + c.x1 + ',' + c.y1 + ' C' + mx + ',' + c.y1 + ' ' + mx + ',' + c.y2 + ' ' + c.x2 + ',' + c.y2;
        return '<g class="mc-lin">' +
          '<path d="' + d + '" fill="none" stroke="#0F0E0C" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round" marker-end="url(#mc-flecha)"/>' +
          // La línea ancha y transparente sirve para pescarla con el ratón.
          '<path d="' + d + '" fill="none" stroke="transparent" stroke-width="16" style="pointer-events:stroke;cursor:pointer" data-hijo="' + c.hijo + '" data-padre="' + c.padre + '"><title>Flecha: de la tarjeta de origen a la que lleva</title></path>' +
          '<g class="mc-quitar" data-quitar-hijo="' + c.hijo + '" data-quitar-padre="' + c.padre + '" style="pointer-events:all;cursor:pointer">' +
            '<title>Quitar esta conexión</title>' +
            '<circle cx="' + mx + '" cy="' + my + '" r="11" fill="#fff" stroke="#0F0E0C" stroke-width="1.5"/>' +
            '<path d="M' + (mx - 4) + ',' + (my - 4) + ' L' + (mx + 4) + ',' + (my + 4) + ' M' + (mx + 4) + ',' + (my - 4) + ' L' + (mx - 4) + ',' + (my + 4) + '" stroke="#0F0E0C" stroke-width="2" stroke-linecap="round"/>' +
          '</g></g>';
      }).join('');
    }
    function quitarConexion(hijoId, padreId) {
      var h = nodo(hijoId); if (!h) return;
      if (h.de === padreId) h.de = '';
      if (h.tambien) { h.tambien = h.tambien.filter(function (x) { return x !== padreId; }); if (!h.tambien.length) delete h.tambien; }
      dibujar(); guardar();
    }
    function subtitulo(n) {
      if (n.tipo === 'objetivo') {
        var mo = META_OBJ.find(function (o) { return o.k === n.objetivo; });
        if (mo) return mo.t + (n.sub ? ' · ' + n.sub : '');
        return ((opts.objetivos || []).find(function (o) { return o.key === n.objetivo; }) || { label: 'Objetivo sin elegir · pícale para elegir' }).label;
      }
      if (n.tipo === 'inversion') return n.monto ? '$' + n.monto + ' MXN · ' + (n.periodo === 'total' ? 'total' : 'por día') + ' · ' + (n.nivel === 'conjunto' ? 'por conjunto' : 'por campaña') : 'Sin monto';
      return n.nota ? n.nota.slice(0, 70) : '';
    }

    // Una fila de la lista: miniatura (cuadro negro con la etiqueta, o la imagen) + título + "En proceso · vie 11 dic".
    function htmlFila(tipo, p) {
      var img = p.miniatura ? '<img src="' + esc(p.miniatura) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '';
      return '<div class="mc-fila" role="button" tabindex="0" title="Abrir tarjeta" data-abrir="' + esc(p.id) + '" data-abrir-tipo="' + tipo + '"><span class="mc-th' + (img ? ' con-img' : '') + '">' + img + '<span class="mc-th-tag">' + JEFE[tipo].tag + '</span></span>' +
        '<span class="mc-fila-txt"><b>' + esc(p.titulo || '(sin título)') + '</b><small>' + esc(lineaEstado(p)) + '</small></span></div>';
    }
    // Tarjeta grande tipo Jefe. En Anuncios las tres etapas van en la misma tarjeta, separadas por una línea.
    function htmlRico(n) {
      var j = JEFE[n.tipo], mias = piezasDe(n), c = mias.length, cuerpo;
      if (!c && n.prox) cuerpo = '<div class="mc-rc-vacio"><b>Próximamente</b> · tu ' + (n.tipo === 'anuncios' ? 'campaña de anuncios' : n.tipo === 'historias' ? 'campaña de historias' : 'campaña de contenido') + '. Aquí se conectará lo que vayas creando.</div>';
      else if (!c) cuerpo = '<div class="mc-rc-vacio">Todavía no hay piezas elegidas. Toca "Elegir piezas".</div>';
      else if (n.tipo === 'anuncios') {
        var grupos = FASES.map(function (f) { return { t: f.t, ps: [] }; });
        grupos.push({ t: 'Sin etapa', ps: [] });
        mias.forEach(function (p) {
          var i = FASES.findIndex(function (f) { return f.k === p.fase; });
          grupos[i < 0 ? grupos.length - 1 : i].ps.push(p);
        });
        cuerpo = grupos.filter(function (g) { return g.ps.length; }).map(function (g) {
          return '<div class="mc-rc-sec"><span>' + esc(g.t) + '</span><span>' + g.ps.length + '</span></div>' +
            ordenarPorFecha(g.ps).map(function (p) { return htmlFila(n.tipo, p); }).join('');
        }).join('');
      } else cuerpo = ordenarPorFecha(mias).map(function (p) { return htmlFila(n.tipo, p); }).join('');
      return '<div class="mc-rc-in">' +
        '<div class="mc-rc-cab"><span class="mc-rc-logo">' + ICONOS[n.tipo] + '</span><span><div class="mc-rc-t">' + j.nombre + '</div><div class="mc-rc-s">' + esc(j.sub) + '</div></span></div>' +
        '<div class="mc-rc-n"><span class="mc-rc-num">' + c + '</span><span class="mc-rc-lbl">' + (c === 1 ? j.unidad[0] : j.unidad[1]) + '</span>' +
        '<button type="button" class="mc-rc-link" data-pick="' + n.id + '">Elegir piezas</button>' +
        '<button type="button" class="mc-rc-link" data-nueva="' + n.id + '">+ ' + (n.tipo === 'anuncios' ? 'Nuevo anuncio' : n.tipo === 'historias' ? 'Nueva historia' : 'Nuevo post') + '</button></div>' +
        '<div class="mc-rc-lista">' + cuerpo + '</div>' +
        '<button type="button" class="mc-rc-ir" data-ir="' + n.tipo + '">' + j.ir + '</button></div>' +
        '<button type="button" class="mc-rs" data-rs="' + n.id + '" title="Arrastra para cambiar el tamaño. Doble clic: ver todo" aria-label="Cambiar tamaño"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></button>';
    }

    // Nodo redondo / cuadrado con icono (objetivo, WhatsApp, landing, páginas, seguimientos). El "+" grande va al final de la cadena.
    var CORTO = { whatsapp: 'WHATS', landing: 'LANDING', pago: 'PÁGINA DE PAGO', gracias: 'PÁGINA GRACIAS', acceso: 'ACCESO COMPRA' };
    function htmlDisco(n, cls, pos) {
      var tp = n.tipo, d = TAM_DISCO(tp), tiene = st.mapa.nodos.some(function (x) { return x.de === n.id && !MINI[x.tipo]; });
      var clase = tp === 'objetivo' ? 'gris' : (tp === 'seg_correo' || tp === 'seg_wa') ? 'chico' : tp === 'whatsapp' ? 'punteado redondo' : tp === 'landing' ? 'punteado cuadro' : 'pagina';
      var texto = CORTO[tp] ? ((n.titulo && n.titulo !== TIPOS[tp].t) ? n.titulo : CORTO[tp]) : '';
      var vista = !!n.link && /^https:\/\//i.test(n.link) && (tp === 'landing' || tp === 'pago' || tp === 'gracias' || tp === 'acceso');
      var pild = '';
      if (tp === 'objetivo') { var mo = META_OBJ.find(function (o) { return o.k === n.objetivo; }); pild = 'Campaña de: ' + (mo ? mo.t : 'objetivo'); }
      else if (tp === 'seg_correo') pild = 'Seguimiento correo';
      else if (tp === 'seg_wa') pild = (n.eco && n.titulo) ? n.titulo : 'Seguim. WhatsApp';
      var prox = !!n.prox && !n.link;
      if (prox && !pild) pild = 'Próximamente';
      // Las secuencias que vienen del Jefe 366 muestran al pasar el ratón cuándo se activan y sus mensajes.
      var tip = n.titulo + (n.activa ? '\nActiva: ' + n.activa : '') + ((n.mensajes || []).length ? '\n' + n.mensajes.map(function (m) { return '• ' + String(m).replace(/^[\s💬➕•\-]+/, ''); }).join('\n') : '');
      var boton = n.sinMas ? '' : '<button type="button" class="mc-plus' + (tiene ? '' : ' fin') + '" data-plus="' + n.id + '" aria-label="Agregar a esta tarjeta" title="Agregar (clic derecho para quitarlo)">+</button>';
      return '<div class="' + cls + (prox ? ' prox' : '') + ' nodo" data-id="' + n.id + '" style="' + pos + ';--dh:' + d + 'px" title="' + esc(tip) + '">' +
        '<div class="mc-disc ' + clase + (vista ? ' vista' : '') + '" style="width:' + d + 'px;height:' + d + 'px">' +
          (vista ? '<iframe src="' + esc(n.link) + '" loading="lazy" tabindex="-1" scrolling="no" aria-hidden="true" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin"></iframe>' : '') +
          (ICONOS[tp] || '') + (texto ? '<span>' + esc(texto) + '</span>' : '') + '</div>' +
        (pild ? '<span class="mc-pildora' + (prox && pild === 'Próximamente' ? ' prox' : '') + '">' + esc(pild) + '</span>' : '') + boton + '</div>';
    }
    function dibujar() {
      tarj.innerHTML = st.mapa.nodos.map(function (n) {
        var tipo = TIPOS[n.tipo] || { t: n.tipo, hijos: [] };
        // Cada tarjeta tiene su "+": abre el menú con todas las opciones.
        var boton = n.sinMas ? '' : '<button type="button" class="mc-plus" data-plus="' + n.id + '" aria-label="Agregar a esta tarjeta" title="Agregar (clic derecho para quitarlo)">+</button>';
        var cls = 'mc-card' + (RICOS[n.tipo] ? ' rico' + (n.h ? ' fijo' : '') + (n.todo ? ' todo' : '') : '') + (n.tipo === 'producto' ? ' raiz' : '') + (PAGINAS[n.tipo] ? ' pagina' : '') + (MINI[n.tipo] ? ' mini' : '') + (st.sel === n.id ? ' sel' : '') + (st.multi[n.id] ? ' multi' : '') + (RICOS[n.tipo] && n.prox && !piezasDe(n).length ? ' prox' : '');
        var pos = 'left:' + n.x + 'px;top:' + n.y + 'px' + (RICOS[n.tipo] ? (n.w ? ';width:' + n.w + 'px' : '') + (n.h ? ';height:' + n.h + 'px' : '') : '');
        if (RICOS[n.tipo]) return '<div class="' + cls + '" data-id="' + n.id + '" style="' + pos + '">' + htmlRico(n) + boton + '</div>';
        if (DISCOS[n.tipo]) return htmlDisco(n, cls, pos);
        var sub = subtitulo(n);
        return '<div class="' + cls + '" data-id="' + n.id + '" style="' + pos + '">' +
          '<div class="mc-cab"><span class="mc-ico">' + (ICONOS[n.tipo] || '') + '</span><div class="mc-tipo">' + esc(tipo.t) + '</div></div><div class="mc-tit">' + esc(n.titulo) + '</div>' +
          (sub ? '<div class="mc-sub">' + esc(sub) + '</div>' : '') + boton + '</div>';
      }).join('');
      // Una miniatura que no carga se quita y queda el cuadro negro con la etiqueta.
      tarj.querySelectorAll('.mc-th img').forEach(function (im) {
        im.addEventListener('error', function () { if (im.parentNode) im.parentNode.classList.remove('con-img'); im.remove(); });
      });
      // Se miden las tarjetas reales para que las líneas lleguen al centro de cada una.
      st.med = {};
      tarj.querySelectorAll('.mc-card').forEach(function (el) {
        if (!el.offsetWidth) return;
        var dsc = el.querySelector('.mc-disc');
        st.med[el.dataset.id] = { w: el.offsetWidth, h: el.offsetHeight, cy: dsc ? dsc.offsetTop + dsc.offsetHeight / 2 : null };
      });
      // Punto verde para conectar esta tarjeta con otra (se arrastra de uno a la otra tarjeta).
      tarj.querySelectorAll('.mc-card').forEach(function (el) {
        var m = st.med[el.dataset.id], h = document.createElement('span');
        h.className = 'mc-conectar'; h.title = 'Arrastra hasta otra tarjeta para conectarlas'; h.dataset.conectar = el.dataset.id;
        h.style.top = ((m && m.cy != null ? m.cy : (m ? m.h / 2 : 30))) + 'px';
        el.appendChild(h);
      });
      dibujarLineas();
      aplicarVista();
      if (panel) panel.innerHTML = '';
    }
    function opciones(lista, valor, vacio, k, t) {
      return '<option value="">' + esc(vacio) + '</option>' + lista.map(function (o) {
        return '<option value="' + esc(o[k]) + '"' + (valor === o[k] ? ' selected' : '') + '>' + esc(o[t]) + '</option>';
      }).join('');
    }
    // Dos cajas: de dónde recibe y a dónde envía. Solo salen las conexiones que existen; el + agrega otra.
    function nombreNodo(x) { return (TIPOS[x.tipo] || { t: x.tipo }).t + (x.titulo && x.titulo !== (TIPOS[x.tipo] || {}).t ? ' · ' + x.titulo : ''); }
    function htmlRel(n) {
      var recibe = [n.de].concat(n.tambien || []).filter(Boolean).map(nodo).filter(Boolean);
      var envia = st.mapa.nodos.filter(function (x) { return x.de === n.id || (x.tambien || []).indexOf(n.id) >= 0; });
      var candR = st.mapa.nodos.filter(function (x) { return x.id !== n.id && recibe.indexOf(x) < 0 && puedeUnir(st.mapa, n.id, x.id); });
      var candE = st.mapa.nodos.filter(function (x) { return x.id !== n.id && x.id !== 'raiz' && envia.indexOf(x) < 0 && puedeUnir(st.mapa, x.id, n.id); });
      function caja(t, lista, cand, k) {
        return '<div class="mc-caja"><div class="mc-lleva-t">' + t + '</div><div class="mc-chips">' +
          lista.map(function (x) { return '<span class="mc-chip">' + esc(nombreNodo(x)) + '<button type="button" data-rel-quitar="' + k + '" data-rel-id="' + esc(x.id) + '" aria-label="Quitar" title="Quitar">×</button></span>'; }).join('') +
          (lista.length ? '' : '<span class="mc-ayuda">Ninguna todavía</span>') +
          (cand.length ? '<button type="button" class="mc-chip-mas" data-rel-mas="' + k + '" title="Agregar otra">+</button>' : '') + '</div>' +
          (cand.length ? '<select class="mc-rel-sel" data-rel-sel="' + k + '" hidden><option value="">Elige una…</option>' + cand.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(nombreNodo(x)) + '</option>'; }).join('') + '</select>' : '') + '</div>';
      }
      return caja('Recibe de', recibe, candR, 'de') + caja('Envía a', envia, candE, 'a');
    }
    function refrescarRel() { var c = popEl.querySelector('[data-mc-rel]'), n = nodo(st.sel); if (c && n) c.innerHTML = htmlRel(n); }
    // Opciones de la tarjeta (nombre, link, conexión, nota...). Salen en una ventana, no debajo del mapa.
    function htmlEdicion(n) {
      var campos = '<div class="mc-panel-t">' + esc((TIPOS[n.tipo] || { t: '' }).t) + '</div>';
      if (n.id === 'raiz' && n.tipo === 'producto' && (opts.productos || []).length && opts.onProducto) {
        var grupos = {};
        opts.productos.forEach(function (p) { (grupos[p.grupo || 'Otros'] = grupos[p.grupo || 'Otros'] || []).push(p); });
        campos += '<label>¿De qué producto es este mapa?<select data-producto="1"><option value="">Tu ecosistema completo</option>' +
          Object.keys(grupos).map(function (g) {
            return '<optgroup label="' + esc(g) + '">' + grupos[g].map(function (p) {
              return '<option value="' + esc(p.id) + '"' + (p.id === opts.productoActual ? ' selected' : '') + '>' + esc(p.label) + '</option>';
            }).join('') + '</optgroup>';
          }).join('') + '</select></label>' +
          '<div class="mc-ayuda">Cada producto tiene su propio mapa. Al elegirlo se traen los anuncios y el contenido que ya hiciste para él.</div>';
      } else {
        campos += '<label>Nombre<input class="mc-nombre" data-campo="titulo" value="' + esc(n.titulo) + '"></label>';
      }
      if (RICOS[n.tipo]) {
        // Las piezas elegidas se editan aquí: el cambio se escribe en la pieza original (Anuncios o Contenido).
        var editables = piezasDe(n);
        campos += '<div class="mc-ayuda">' + (editables.length
          ? 'Piezas elegidas. Edita aquí el título: se guarda también en ' + (n.tipo === 'anuncios' ? 'Anuncios' : 'Contenido') + '.'
          : 'Todavía no hay piezas elegidas. Toca "Elegir piezas" en la tarjeta.') + '</div>' +
          editables.map(function (p) {
            return '<label>Título de la pieza<input data-pz-edit="' + esc(p.id) + '" data-pz-tipo="' + n.tipo + '" value="' + esc(p.titulo || '') + '"></label>';
          }).join('');
      }
      if (n.tipo === 'anuncios') {
        campos += '<label>Campaña de Ads (de Estructura de Ads)<select data-campo="campana">' + opciones(opts.campanas || [], n.campana, 'Ninguna todavía', 'id', 'label') + '</select></label>';
      }
      if (n.tipo === 'objetivo') {
        campos += '<label>Objetivo de Meta Ads<select data-campo="objetivo">' + opciones(opts.objetivos || [], n.objetivo, 'Elige un objetivo', 'key', 'label') + '</select></label>';
      }
      if (n.tipo === 'inversion') {
        campos += '<label>¿Cuánto es la inversión? (MXN)<input type="number" min="0" data-campo="monto" value="' + esc(n.monto || '') + '"></label>' +
          '<label>¿Cada cuánto?<select data-campo="periodo"><option value="dia"' + (n.periodo !== 'total' ? ' selected' : '') + '>Por día</option><option value="total"' + (n.periodo === 'total' ? ' selected' : '') + '>Total de la campaña</option></select></label>' +
          '<label>¿Dónde se pone?<select data-campo="nivel"><option value="campana"' + (n.nivel !== 'conjunto' ? ' selected' : '') + '>Por campaña</option><option value="conjunto"' + (n.nivel === 'conjunto' ? ' selected' : '') + '>Por conjunto de anuncios</option></select></label>';
      }
      if (PAGINAS[n.tipo]) {
        campos += '<label>Link de la página<input data-campo="link" placeholder="https://" value="' + esc(n.link || '') + '"></label>';
      }
      if (n.id !== 'raiz') campos += '<div class="mc-rel" data-mc-rel="1">' + htmlRel(n) + '</div>';
      campos += '<label>Nota<textarea rows="3" data-campo="nota">' + esc(n.nota) + '</textarea></label>';
      return '<div class="mc-panel">' + campos + '</div>';
    }
    var snapEdit = null;
    function abrirEdicion(id) {
      var n = nodo(id); if (!n) return;
      st.sel = id; popPiezas = null; popObj = ''; popInv = '';
      snapEdit = { id: id, datos: JSON.parse(JSON.stringify(n)) };
      popEl.innerHTML = '<div class="mc-pop-box ancho">' + htmlEdicion(n) +
        (WA_NODOS[n.tipo] ? '<button type="button" class="mc-analizar" data-mc="sugerir-wa"><img src="/img/jefe-whatsapp-logo-negro.webp" alt="" onerror="this.remove()"><span>Pedir sugerencia al Jefe de WhatsApp y Ventas<small>Según dónde esté este paso en tu mapa, te dice qué mensaje o seguimiento conviene aquí.</small></span></button>' : '') +
        (PAGINAS[n.tipo] ? '<button type="button" class="mc-analizar" data-mc="analizar"><img src="/img/jefe-resultados-logo-negro.webp" alt="" onerror="this.remove()"><span>Analizar con Jefe de Resultados<small>Le digo qué producto y qué fase es, y revisa qué le podría faltar a esta página.</small></span></button>' : '') +
        '<div class="mc-pop-pie"><button type="button" class="mc-btn lima" data-mc="guardar-edicion">Guardar</button>' +
        '<button type="button" class="mc-btn" data-mc="cancelar-edicion">Cancelar</button>' +
        (n.id !== 'raiz' ? '<button type="button" class="mc-btn" data-mc="quitar" style="margin-left:auto">Quitar esta tarjeta y lo que sigue</button>' : '') + '</div></div>';
      popEl.hidden = false;
    }
    function guardarEdicion() {
      var n = snapEdit && nodo(snapEdit.id);
      if (n && n.link && !/^https?:\/\//i.test(n.link)) n.link = 'https://' + n.link.trim();
      snapEdit = null; cerrarPop(); dibujar(); guardar();
    }
    // "Analizar con Jefe de Resultados": se guarda el mapa y se manda a ese Jefe con el producto, la fase y el link.
    function analizarConResultados() {
      var n = snapEdit && nodo(snapEdit.id); if (!n) return;
      if (n.link && !/^https?:\/\//i.test(n.link)) n.link = 'https://' + n.link.trim();
      if (!n.link) { window.alert('Primero pega el link de la página para poder analizarla.'); return; }
      // producto: el más cercano hacia arriba (en "Tu ecosistema completo" cada producto tiene su tarjeta)
      var cur = n, prod = null, ob = null, pasos = 0;
      while (cur && pasos++ < 200) {
        if (!ob && cur.tipo === 'objetivo') ob = cur;
        if (!prod && cur.tipo === 'producto') prod = cur;
        cur = nodo(cur.de);
      }
      var mo = ob && META_OBJ.find(function (o) { return o.k === ob.objetivo; });
      var datos = {
        link: n.link, tipo: n.tipo, fase: (TIPOS[n.tipo] || {}).t || n.titulo, titulo: n.titulo, nota: n.nota || '',
        productoId: (prod && prod.id !== 'raiz' ? prod.producto : opts.productoActual) || '',
        producto: prod ? prod.titulo : (opts.titulo || ''),
        objetivo: mo ? mo.t + (ob.sub ? ' · ' + ob.sub : '') : '',
        // pasos del mapa de ese producto (para que el Jefe vea toda la cadena)
        cadena: st.mapa.nodos.filter(function (x) { return x.id !== 'raiz' && x.tipo !== 'anuncios' && x.tipo !== 'contenido' && x.tipo !== 'historias'; }).map(function (x) { return (TIPOS[x.tipo] || {}).t || x.titulo; }).filter(function (t, i, a) { return a.indexOf(t) === i; }).slice(0, 20)
      };
      snapEdit = null; cerrarPop();
      clearTimeout(timer);
      var listo = (opts.storage && opts.key) ? Promise.resolve(opts.storage.set(opts.key, JSON.stringify(st.mapa))).catch(function () {}) : Promise.resolve();
      listo.then(function () { if (opts.onAnalizar) opts.onAnalizar(datos); });
    }
    // Dónde está este paso: qué viene antes en la cadena (es lo que cambia la sugerencia)
    function lugarEnCadena(n) {
      var padre = nodo(n.de), previo = padre ? (TIPOS[padre.tipo] || {}).t || padre.titulo : '';
      var porTipo = {
        objetivo: 'los anuncios mandan a la gente directo aquí, sin pasar por una página',
        landing: 'viene después de la landing page (gente que vio la página pero quizá no compró)',
        pago: 'viene después de la página de pago (gente que llegó a pagar; ojo con pagos sin terminar)',
        gracias: 'viene después de la página de gracias (gente que ya compró o se registró)',
        acceso: 'viene después del acceso de compra (cliente que ya tiene su acceso, momento de bienvenida)',
        whatsapp: 'viene después del primer chat de WhatsApp (seguimiento de una conversación ya iniciada)',
        camp_wa: 'viene de una campaña de WhatsApp (lista de contactos)'
      };
      return { previo: previo, texto: (padre && porTipo[padre.tipo]) || 'viene de: ' + (previo || 'el producto') };
    }
    function sugerirConWhatsApp() {
      var n = snapEdit && nodo(snapEdit.id); if (!n) return;
      var cur = n, prod = null, ob = null, land = null, pasos = 0;
      while (cur && pasos++ < 200) {
        if (!ob && cur.tipo === 'objetivo') ob = cur;
        if (!land && PAGINAS[cur.tipo] && cur !== n && /^https:\/\//i.test(cur.link || '')) land = cur;
        if (!prod && cur.tipo === 'producto') prod = cur;
        cur = nodo(cur.de);
      }
      var mo = ob && META_OBJ.find(function (o) { return o.k === ob.objetivo; });
      var lugar = lugarEnCadena(n);
      var datos = {
        tipo: n.tipo, fase: (TIPOS[n.tipo] || {}).t || n.titulo, nota: n.nota || '',
        lugar: lugar.texto, previo: lugar.previo,
        link: land && /^https:\/\//i.test(land.link || '') ? land.link : '',
        productoId: (prod && prod.id !== 'raiz' ? prod.producto : opts.productoActual) || '',
        producto: prod ? prod.titulo : (opts.titulo || ''),
        objetivo: mo ? mo.t + (ob.sub ? ' · ' + ob.sub : '') : ''
      };
      snapEdit = null; cerrarPop();
      clearTimeout(timer);
      var listo = (opts.storage && opts.key) ? Promise.resolve(opts.storage.set(opts.key, JSON.stringify(st.mapa))).catch(function () {}) : Promise.resolve();
      listo.then(function () { if (opts.onSugerirWA) opts.onSugerirWA(datos); });
    }
    function cancelarEdicion() {
      var n = snapEdit && nodo(snapEdit.id);
      if (n) { Object.keys(n).forEach(function (k) { delete n[k]; }); Object.assign(n, snapEdit.datos); }
      snapEdit = null; cerrarPop(); dibujar(); guardar();
    }
    function zoom(f) { st.z = Math.min(2, Math.max(0.3, st.z * f)); aplicarVista(); }
    // minZ: al abrir el mapa no se encoge de más (las tarjetas se leen); el botón "Ver todo" sí lo ajusta completo.
    function verTodo(minZ) {
      var ns = st.mapa.nodos, w = lienzo.clientWidth || 900, h = lienzo.clientHeight || 500;
      var x0 = Math.min.apply(null, ns.map(function (n) { return n.x; })), y0 = Math.min.apply(null, ns.map(function (n) { return n.y; }));
      var x1 = Math.max.apply(null, ns.map(function (n) { return n.x + tam(n).w; })), y1 = Math.max.apply(null, ns.map(function (n) { return n.y + tam(n).h + 40; }));
      st.z = Math.min(1, Math.max(minZ || 0.3, Math.min((w - 60) / (x1 - x0), (h - 60) / (y1 - y0))));
      var anclar = !!minZ && (y1 - y0) * st.z > h - 40;
      st.px = Math.round((w - (x1 - x0) * st.z) / 2 - x0 * st.z);
      st.py = anclar ? Math.round(30 - y0 * st.z) : Math.round((h - (y1 - y0) * st.z) / 2 - y0 * st.z);
      aplicarVista();
    }
    // Acomoda todo sin encimar: se dibuja para medir las tarjetas reales, se acomoda y se vuelve a dibujar.
    function acomodarUI() {
      dibujar();
      acomodar(st.mapa, st.med);
      dibujar(); verTodo(0.45); guardar();
    }

    // Acomodar: alinea y quita encimados, pero respeta cómo armó cada quien su mapa.
    function alinearUI() {
      dibujar();
      alinear(st.mapa, st.med);
      dibujar(); verTodo(0.45); guardar();
    }
    // + Nuevo Ecosistema: se elige un producto del Jefe 366 o del Jefe de Temporada y se abre su mapa.
    function abrirNuevoEco() {
      popPiezas = null;
      var gr = { 'Jefe 366': [], 'Jefe de Temporada': [] };
      (opts.productos || []).forEach(function (p) { if (gr[p.grupo]) gr[p.grupo].push(p); });
      var hay = gr['Jefe 366'].length + gr['Jefe de Temporada'].length;
      var cuerpo = hay ? Object.keys(gr).filter(function (g) { return gr[g].length; }).map(function (g) {
        return '<div class="mc-panel-t">' + esc(g) + '</div>' + gr[g].map(function (p) {
          return '<button type="button" class="mc-btn' + (p.id === opts.productoActual ? ' lima' : '') + '" style="text-align:left" data-eco="' + esc(p.id) + '">' + esc(p.label) + (p.id === opts.productoActual ? ' (el que ves ahora)' : '') + '</button>';
        }).join('');
      }).join('') : '<div class="mc-ayuda">Todavía no hay productos en el Jefe 366 ni en el Jefe de Temporada. Actívalos allá y aquí te salen.</div>';
      popEl.innerHTML = '<div class="mc-pop-box"><h4>Nuevo Ecosistema</h4><div class="mc-ayuda">Elige el producto. Cada producto tiene su propio mapa; si es nuevo, se arma con lo que ya hiciste para él.</div>' + cuerpo +
        '<div class="mc-pop-pie"><button type="button" class="mc-btn" data-mc="cerrar-pop">Cancelar</button></div></div>';
      popEl.hidden = false;
    }
    // Traer lo que ya hicimos: sale una ventana con lo que aún no está en el mapa, para elegir qué y en dónde acomodarlo.
    function pendientesTraer() {
      var usadas = {}; st.mapa.nodos.forEach(function (n) { (n.piezas || []).forEach(function (id) { usadas[id] = 1; }); });
      var o = {}; ['anuncios', 'contenido', 'historias'].forEach(function (t) { o[t] = listaDe(t).filter(function (p) { return p && p.id && !usadas[p.id]; }); });
      return o;
    }
    function abrirTraer() {
      popPiezas = null;
      var pend = pendientesTraer(), total = pend.anuncios.length + pend.contenido.length + pend.historias.length;
      if (!total) {
        window.alert(listaDe('anuncios').length || listaDe('contenido').length || listaDe('historias').length ? 'Todo lo que ya hiciste ya está en el mapa.' : 'Todavía no hay anuncios, contenido ni historias guardados.');
        return;
      }
      var secs = ['anuncios', 'contenido', 'historias'].filter(function (t) { return pend[t].length; }).map(function (t) {
        var dest = opts.productoActual
          ? '<label>¿En dónde lo acomodo?<select data-traer-dest="' + t + '"><option value="">Tarjeta nueva</option>' + st.mapa.nodos.filter(function (n) { return n.tipo === t; }).map(function (n) {
              return '<option value="' + esc(n.id) + '">' + esc(n.titulo || JEFE[t].nombre) + '</option>'; }).join('') + '</select></label>'
          : '<div class="mc-ayuda">Se reparten en el ecosistema del producto al que pertenece cada pieza.</div>';
        return '<div class="mc-panel-t">' + esc(JEFE[t].nombre) + '</div>' + dest + '<div class="mc-pz-grid">' + pend[t].map(function (p) {
          return '<label class="mc-pz on"><input type="checkbox" data-traer="' + t + '" value="' + esc(p.id) + '" checked><span class="mc-pz-tag">' + JEFE[t].tag + '</span>' +
            '<span class="mc-pz-txt"><b>' + esc(p.titulo || '(sin título)') + '</b><small>' + esc([etapaDe(t, p), lineaEstado(p)].filter(Boolean).join(' · ')) + '</small></span></label>';
        }).join('') + '</div>';
      }).join('');
      popEl.innerHTML = '<div class="mc-pop-box ancho"><h4>Traer lo que ya hicimos</h4><div class="mc-ayuda">Esto ya existe en tus otros Jefes y todavía no está en el mapa. Quita la palomita a lo que no quieras traer.</div>' + secs +
        '<div class="mc-pop-pie"><button type="button" class="mc-btn lima" data-mc="traer-ok">Traer lo elegido</button><button type="button" class="mc-btn" data-mc="cerrar-pop">Cancelar</button></div></div>';
      popEl.hidden = false;
    }
    function traerElegido() {
      var elegidas = { anuncios: [], contenido: [], historias: [] };
      popEl.querySelectorAll('input[data-traer]:checked').forEach(function (i) { var l = listaDe(i.dataset.traer).find(function (p) { return p.id === i.value; }); if (l) elegidas[i.dataset.traer].push(l); });
      var cuantas = 0, solaRaiz = st.mapa.nodos.length <= 1;
      if (opts.productoActual) {
        ['anuncios', 'contenido', 'historias'].forEach(function (t) {
          if (!elegidas[t].length) return;
          var sel = popEl.querySelector('select[data-traer-dest="' + t + '"]'), d = sel && sel.value ? nodo(sel.value) : null;
          if (!d) d = agregarHijo(st.mapa, 'raiz', t, { titulo: t === 'anuncios' ? 'Anuncios' : t === 'historias' ? 'Historias del producto' : 'Contenido del producto' });
          if (!d) return;
          d.piezas = (d.piezas || []).concat(elegidas[t].map(function (p) { return p.id; })); cuantas += elegidas[t].length;
          if (t === 'anuncios' && d.id && !st.mapa.nodos.some(function (n) { return n.de === d.id && n.tipo === 'objetivo'; })) crearNodo(st.mapa, d.id, 'objetivo', {});
        });
      } else cuantas = traerPiezasPorProducto(st.mapa, elegidas, opts.productos);
      cerrarPop();
      if (!cuantas) return;
      if (solaRaiz) acomodarUI(); else alinearUI();
    }

    // Arrastrar: el fondo mueve la vista; una tarjeta se mueve sola. Si casi no se movió, es un clic (elige la tarjeta).
    var arr = null;
    lienzo.addEventListener('pointerdown', function (e) {
      if (e.button) return; // clic derecho: solo el menú, no arrastra ni abre
      var lin = e.target.closest && e.target.closest('[data-hijo]');
      if (lin) {
        // Agarrar una línea y soltarla sobre otra tarjeta: la línea pasa a llegar a esa tarjeta.
        e.preventDefault();
        arr = { tipo: 'linea', hijo: lin.dataset.hijo, padre: lin.dataset.padre, movido: false, x: e.clientX, y: e.clientY };
        mundo.classList.add('uniendo');
        return;
      }
      var punto = e.target.closest && e.target.closest('[data-conectar]');
      if (punto) {
        e.preventDefault();
        arr = { tipo: 'union', id: punto.dataset.conectar, movido: false, x: e.clientX, y: e.clientY };
        mundo.classList.add('uniendo');
        return;
      }
      if (e.target.closest('button') || e.target.closest('[data-abrir]')) return;
      var card = e.target.closest('.mc-card');
      if (card && e.shiftKey) {
        // Shift + clic: se suma o se quita de la selección (la tarjeta elegida antes también cuenta).
        e.preventDefault();
        if (!Object.keys(st.multi).length && st.sel) st.multi[st.sel] = true;
        if (st.multi[card.dataset.id]) delete st.multi[card.dataset.id]; else st.multi[card.dataset.id] = true;
        dibujar();
        return;
      }
      if (card) {
        var n = nodo(card.dataset.id);
        arr = { tipo: 'nodo', id: n.id, el: card, x: e.clientX, y: e.clientY, nx: n.x, ny: n.y, movido: false };
        if (st.multi[n.id] && Object.keys(st.multi).length > 1) {
          arr.grupo = Object.keys(st.multi).map(function (id) { var o = nodo(id); return o ? { id: id, nx: o.x, ny: o.y } : null; }).filter(Boolean);
        } else if (!e.altKey) {
          // Se mueve con todo lo que cuelga de ella (Alt = solo esta).
          var fam = descendientes(st.mapa, n.id);
          if (fam.length) arr.grupo = [n.id].concat(fam).map(function (id) { var o = nodo(id); return o ? { id: id, nx: o.x, ny: o.y } : null; }).filter(Boolean);
        }
      } else if (e.shiftKey) {
        arr = { tipo: 'marco', x: e.clientX, y: e.clientY, movido: false, base: Object.assign({}, st.multi) };
      } else {
        arr = { tipo: 'vista', x: e.clientX, y: e.clientY, px: st.px, py: st.py, movido: false };
        lienzo.classList.add('arrastrando');
      }
    });
    // Esquina para cambiar el tamaño de la tarjeta grande (se guarda). Doble clic: se ven todas las piezas.
    tarj.addEventListener('pointerdown', function (e) {
      var rs = e.target.closest('[data-rs]'); if (!rs) return;
      e.preventDefault(); e.stopPropagation();
      var n = nodo(rs.dataset.rs), el = rs.closest('.mc-card');
      arr = { tipo: 'tam', n: n, el: el, x: e.clientX, y: e.clientY, w: el.offsetWidth, h: el.offsetHeight, movido: false };
    });
    tarj.addEventListener('dblclick', function (e) {
      var rs = e.target.closest('[data-rs]'); if (!rs) return;
      var n = nodo(rs.dataset.rs); if (!n) return;
      n.todo = !n.todo; if (n.todo) delete n.h;
      dibujar(); guardar();
    });
    // Conecta la tarjeta `desde` con la tarjeta `hacia` (sale de `desde`, llega a `hacia`).
    // Si `hacia` aún no colgaba de nadie, esa es su conexión; si ya colgaba de otra, se agrega como conexión extra.
    function conectarLibre(desde, hacia) {
      var d = nodo(desde), h = nodo(hacia);
      if (!d || !h || desde === hacia) return;
      if (!h.de && puedeUnir(st.mapa, hacia, desde) && hacia !== 'raiz') h.de = desde;
      else if (h.de === desde || (h.tambien || []).indexOf(desde) >= 0) return;
      else if (!h.de && hacia !== 'raiz') return;
      else h.tambien = (h.tambien || []).concat([desde]);
      dibujar(); guardar();
    }
    svg.addEventListener('dblclick', function (e) {
      var l = e.target.closest && e.target.closest('[data-hijo]'); if (!l) return;
      quitarConexion(l.dataset.hijo, l.dataset.padre);
    });
    function aplicarHistorial(snap) {
      st.mapa = JSON.parse(snap); ultimo = snap; tUlt = 0;
      if (!nodo(st.sel)) st.sel = 'raiz';
      st.multi = {}; cerrarPop(); dibujar(); guardar();
    }
    function deshacer() { if (!pila.length) return; rehacerPila.push(ultimo); var s0 = pila.pop(), r0 = rehacerPila; aplicarHistorial(s0); rehacerPila = r0; }
    function rehacer() { if (!rehacerPila.length) return; var r0 = rehacerPila, s1 = r0.pop(); pila.push(ultimo); aplicarHistorial(s1); rehacerPila = r0; }
    document.addEventListener('keydown', function (e) {
      if (!host.isConnected || !host.offsetParent) return;
      var t = e.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (e.key === 'Escape' && Object.keys(st.multi).length) { st.multi = {}; dibujar(); return; }
      if (!(e.ctrlKey || e.metaKey)) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); deshacer(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); rehacer(); }
    });
    function mover(e) {
      if (!arr) return;
      var dx = e.clientX - arr.x, dy = e.clientY - arr.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) arr.movido = true;
      if (arr.tipo === 'tam') {
        arr.movido = true;
        var nw = Math.max(340, Math.round(arr.w + dx / st.z)), nh = Math.max(230, Math.round(arr.h + dy / st.z));
        arr.n.w = nw; arr.n.h = nh; arr.n.todo = false;
        arr.el.style.width = nw + 'px'; arr.el.style.height = nh + 'px'; arr.el.classList.add('fijo'); arr.el.classList.remove('todo');
        st.med[arr.n.id] = { w: nw, h: nh }; dibujarLineas();
        return;
      }
      if (arr.tipo === 'marco') {
        if (!arr.movido) return;
        var rl = lienzo.getBoundingClientRect();
        if (!arr.el) { arr.el = document.createElement('div'); arr.el.className = 'mc-marco'; lienzo.appendChild(arr.el); }
        arr.el.style.left = Math.min(arr.x, e.clientX) - rl.left + 'px'; arr.el.style.top = Math.min(arr.y, e.clientY) - rl.top + 'px';
        arr.el.style.width = Math.abs(dx) + 'px'; arr.el.style.height = Math.abs(dy) + 'px';
        return;
      }
      if (arr.tipo === 'vista') { st.px = arr.px + dx; st.py = arr.py + dy; aplicarVista(); return; }
      if (arr.tipo === 'union' || arr.tipo === 'linea') {
        if (!arr.movido) return;
        if (arr.tipo === 'linea') arr.id = arr.padre;
        var o = nodo(arr.id), to = st.med[arr.id] || { w: anchoDe(o), h: altoDe(o) };
        var r = lienzo.getBoundingClientRect(), wx = (e.clientX - r.left - st.px) / st.z, wy = (e.clientY - r.top - st.py) / st.z;
        var x1 = o.x + to.w, y1 = o.y + (to.cy != null ? to.cy : to.h / 2);
        dibujarLineas();
        svg.insertAdjacentHTML('beforeend', '<path d="M' + x1 + ',' + y1 + ' L' + wx + ',' + wy + '" fill="none" stroke="#7BA800" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round"/>');
        var bajo = document.elementFromPoint(e.clientX, e.clientY), tc = bajo && bajo.closest && bajo.closest('.mc-card');
        tarj.querySelectorAll('.mc-card.destino').forEach(function (c) { c.classList.remove('destino'); });
        if (tc && tc.dataset.id !== arr.id) tc.classList.add('destino');
        return;
      }
      if (!arr.movido) return;
      if (arr.grupo) {
        arr.grupo.forEach(function (g) {
          var o = nodo(g.id); if (!o) return;
          o.x = Math.round(g.nx + dx / st.z); o.y = Math.round(g.ny + dy / st.z);
          var el = tarj.querySelector('[data-id="' + g.id + '"]'); if (el) { el.style.left = o.x + 'px'; el.style.top = o.y + 'px'; }
        });
        dibujarLineas();
        return;
      }
      var n = nodo(arr.id);
      n.x = Math.round(arr.nx + dx / st.z); n.y = Math.round(arr.ny + dy / st.z);
      arr.el.style.left = n.x + 'px'; arr.el.style.top = n.y + 'px';
      dibujarLineas();
    }
    function soltar(e) {
      if (!arr) return;
      var a = arr; arr = null;
      lienzo.classList.remove('arrastrando');
      if (a.tipo === 'tam') { if (a.movido) guardar(); return; }
      if (a.tipo === 'marco') {
        if (a.el) a.el.remove();
        if (!a.movido) return;
        var rm = lienzo.getBoundingClientRect(), mx0 = (Math.min(a.x, e.clientX) - rm.left - st.px) / st.z, mx1 = (Math.max(a.x, e.clientX) - rm.left - st.px) / st.z;
        var my0 = (Math.min(a.y, e.clientY) - rm.top - st.py) / st.z, my1 = (Math.max(a.y, e.clientY) - rm.top - st.py) / st.z;
        st.multi = a.base || {};
        st.mapa.nodos.forEach(function (n) { var t = tam(n); if (n.x < mx1 && n.x + t.w > mx0 && n.y < my1 && n.y + t.h > my0) st.multi[n.id] = true; });
        dibujar();
        return;
      }
      if (a.tipo === 'linea') {
        mundo.classList.remove('uniendo');
        tarj.querySelectorAll('.mc-card.destino').forEach(function (c) { c.classList.remove('destino'); });
        var bajoL = a.movido ? document.elementFromPoint(e && e.clientX != null ? e.clientX : a.x, e && e.clientY != null ? e.clientY : a.y) : null;
        var tcL = bajoL && bajoL.closest && bajoL.closest('.mc-card');
        if (tcL && tcL.dataset.id !== a.padre && tcL.dataset.id !== a.hijo) {
          var hj = nodo(a.hijo);
          if (hj) {
            if (hj.de === a.padre) hj.de = '';
            hj.tambien = (hj.tambien || []).filter(function (x) { return x !== a.padre; }); if (!hj.tambien.length) delete hj.tambien;
            conectarLibre(a.padre, tcL.dataset.id);
            return;
          }
        }
        dibujar();
        return;
      }
      if (a.tipo === 'union') {
        mundo.classList.remove('uniendo');
        tarj.querySelectorAll('.mc-card.destino').forEach(function (c) { c.classList.remove('destino'); });
        var bajoU = a.movido ? document.elementFromPoint(e && e.clientX != null ? e.clientX : a.x, e && e.clientY != null ? e.clientY : a.y) : null;
        var tcU = bajoU && bajoU.closest && bajoU.closest('.mc-card');
        if (tcU && tcU.dataset.id !== a.id) conectarLibre(a.id, tcU.dataset.id);
        dibujar();
        return;
      }
      if (a.tipo === 'vista' && !a.movido && Object.keys(st.multi).length) { st.multi = {}; dibujar(); return; }
      if (a.tipo === 'nodo') {
        if (a.movido) guardar();
        else { st.multi = {}; st.sel = a.id; dibujar(); var nn = nodo(a.id); if (nn && nn.tipo === 'objetivo') abrirObjetivo(nn.id); if (nn && nn.tipo === 'inversion') abrirInversion(nn.id); else if (nn && nn.tipo !== 'objetivo') abrirEdicion(nn.id); }
      }
    }
    // Clic derecho en una tarjeta o en su +: quitar/poner el +, o eliminar la tarjeta.
    var ctxEl = null;
    function cerrarCtx() { if (ctxEl) { ctxEl.remove(); ctxEl = null; } }
    lienzo.addEventListener('contextmenu', function (e) {
      var card = e.target.closest && e.target.closest('.mc-card'); if (!card) return;
      var n = nodo(card.dataset.id); if (!n) return;
      e.preventDefault(); cerrarCtx();
      ctxEl = document.createElement('div'); ctxEl.className = 'mc-ctx';
      ctxEl.innerHTML = '<button type="button" data-ctx="mas">' + (n.sinMas ? 'Volver a poner el +' : 'Quitar el +') + '</button>' +
        (n.id !== 'raiz' ? '<button type="button" data-ctx="eliminar">Eliminar esta tarjeta y lo que sigue</button>' : '');
      ctxEl.style.left = Math.min(e.clientX, window.innerWidth - 240) + 'px'; ctxEl.style.top = Math.min(e.clientY, window.innerHeight - 100) + 'px';
      ctxEl.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ctx]'); if (!b) return;
        cerrarCtx();
        if (b.dataset.ctx === 'mas') { if (n.sinMas) delete n.sinMas; else n.sinMas = true; dibujar(); guardar(); }
        else { quitarNodo(st.mapa, n.id); st.sel = 'raiz'; st.multi = {}; dibujar(); guardar(); }
      });
      document.body.appendChild(ctxEl);
    });
    document.addEventListener('pointerdown', function (e) { if (ctxEl && !ctxEl.contains(e.target)) cerrarCtx(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarCtx(); });
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    lienzo.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });

    host.addEventListener('click', function (e) {
      if (e.target === popEl) { cerrarPop(); return; }
      var qc = e.target.closest && e.target.closest('[data-quitar-hijo]');
      if (qc) { quitarConexion(qc.dataset.quitarHijo, qc.dataset.quitarPadre); return; }
      var ab = e.target.closest('[data-abrir]');
      if (ab) { if (opts.onAbrirPieza) opts.onAbrirPieza(ab.dataset.abrirTipo, ab.dataset.abrir); return; }
      var ir = e.target.closest('[data-ir]');
      if (ir) { if (opts.onIr) opts.onIr(ir.dataset.ir); return; }
      var pk = e.target.closest('[data-pick]');
      if (pk) { abrirPiezas(pk.dataset.pick); return; }
      var iv = e.target.closest('[data-inv]');
      if (iv && popInv) { var ni = nodo(popInv); if (ni) { ni[iv.dataset.inv] = iv.dataset.val; dibujar(); guardar(); abrirInversion(ni.id); } return; }
      var so = e.target.closest('[data-subobj]');
      if (so && popObj) { var ns = nodo(popObj); if (ns) { ns.sub = so.dataset.subobj; dibujar(); guardar(); abrirObjetivo(ns.id); } return; }
      var ob = e.target.closest('[data-obj]');
      if (ob && popObj) { var no = nodo(popObj); if (no && no.objetivo !== ob.dataset.obj) { no.objetivo = ob.dataset.obj; no.sub = ''; dibujar(); guardar(); } abrirObjetivo(popObj); return; }
      var nv = e.target.closest('[data-nueva]');
      if (nv) { var nn = nodo(nv.dataset.nueva); st.sel = nv.dataset.nueva; if (nn && opts.onNuevaPieza) opts.onNuevaPieza(nn.tipo, nn); return; }
      var rq = e.target.closest('[data-rel-quitar]');
      if (rq) {
        var nq = nodo(st.sel);
        if (nq) {
          if (rq.dataset.relQuitar === 'de') {
            quitarConexion(nq.id, rq.dataset.relId);
            if (!nq.de && nq.tambien && nq.tambien.length) { nq.de = nq.tambien.shift(); if (!nq.tambien.length) delete nq.tambien; dibujar(); guardar(); }
          } else quitarConexion(rq.dataset.relId, nq.id);
          refrescarRel();
        }
        return;
      }
      var rm = e.target.closest('[data-rel-mas]');
      if (rm) { var sl = popEl.querySelector('[data-rel-sel="' + rm.dataset.relMas + '"]'); if (sl) { sl.hidden = false; sl.focus(); } return; }
      var plus = e.target.closest('[data-plus]');
      if (plus) { abrirPop(plus.dataset.plus); return; }
      if (e.target.closest('[data-mc="cerrar-pop"]')) { cerrarPop(); return; }
      var eco = e.target.closest('[data-eco]');
      if (eco) { var pid = eco.dataset.eco; cerrarPop(); if (pid !== (opts.productoActual || '') && opts.onProducto) opts.onProducto(pid); return; }
      var add = e.target.closest('[data-add]');
      if (add) {
        var padre = add.dataset.add, tipo = add.dataset.tipo;
        cerrarPop();
        if (tipo === 'par') {
          // Pixel e Inversión siempre juntos; se selecciona la Inversión para que pida el monto.
          var pix = crearNodo(st.mapa, padre, 'pixel', {});
          var inv = crearNodo(st.mapa, padre, 'inversion', {});
          st.sel = inv ? inv.id : (pix ? pix.id : st.sel);
          dibujar(); guardar(); if (inv) abrirInversion(inv.id);
          return;
        }
        var nuevo = crearNodo(st.mapa, padre, tipo, {});
        // Una campaña de anuncios siempre trae su Objetivo de Meta Ads.
        if (nuevo && tipo === 'anuncios') crearNodo(st.mapa, nuevo.id, 'objetivo', {});
        if (nuevo) { st.sel = nuevo.id; dibujar(); guardar(); }
        return;
      }
      var b = e.target.closest('[data-mc]');
      if (!b || b.tagName !== 'BUTTON') return;
      var a = b.dataset.mc, cambia = false;
      if (a === 'nuevo-eco') { abrirNuevoEco(); return; }
      if (a === 'traer') { abrirTraer(); return; }
      if (a === 'traer-ok') { traerElegido(); return; }
      if (a === 'acomodar') { alinearUI(); return; }
      if (a === 'deshacer') { deshacer(); return; }
      if (a === 'rehacer') { rehacer(); return; }
      if (a === 'mas') zoom(1.2);
      if (a === 'menos') zoom(1 / 1.2);
      if (a === 'ajustar') verTodo();
      if (a === 'quitar') { quitarNodo(st.mapa, st.sel); st.sel = 'raiz'; cambia = true; snapEdit = null; cerrarPop(); }
      if (a === 'guardar-edicion') { guardarEdicion(); return; }
      if (a === 'cancelar-edicion') { cancelarEdicion(); return; }
      if (a === 'analizar') { analizarConResultados(); return; }
      if (a === 'sugerir-wa') { sugerirConWhatsApp(); return; }
      if (a === 'mas-op') { abrirEdicion(popObj || popInv); return; }
      dibujar();
      if (cambia) guardar();
    });
    function cambiarCampo(e, redibujar) {
      if (e.target.dataset && e.target.dataset.producto) { opts.onProducto(e.target.value); return; }
      if (e.target.dataset && e.target.dataset.pzEdit) {
        if (e.type !== 'change') return; // se guarda al salir del campo, no letra por letra
        var tipoP = e.target.dataset.pzTipo, idP = e.target.dataset.pzEdit, valorP = e.target.value;
        var fuente = listaDe(tipoP).find(function (p) { return p.id === idP; });
        if (fuente) fuente.titulo = valorP;
        if (opts.onEditarPieza) Promise.resolve(opts.onEditarPieza(tipoP, idP, valorP)).catch(function () {});
        dibujar();
        return;
      }
      if (e.target.dataset && e.target.dataset.lleva) {
        var origen = nodo(st.sel), dest = nodo(e.target.dataset.lleva);
        if (!origen || !dest) return;
        if (e.target.checked) { conectarLibre(origen.id, dest.id); }
        else {
          if (dest.de === origen.id) dest.de = '';
          dest.tambien = (dest.tambien || []).filter(function (x) { return x !== origen.id; }); if (!dest.tambien.length) delete dest.tambien;
          dibujar(); guardar();
        }
        return;
      }
      if (e.target.dataset && e.target.dataset.pieza) {
        var np = nodo(st.sel); if (!np) return;
        var id = e.target.dataset.pieza, lista = (np.piezas || []).filter(function (x) { return x !== id; });
        if (e.target.checked) lista.push(id);
        np.piezas = lista; dibujar(); if (popPiezas) abrirPiezas(popPiezas); guardar(); return;
      }
      var campo = e.target.dataset && e.target.dataset.campo;
      if (!campo) return;
      var n = nodo(st.sel);
      if (!n) return;
      if (campo === 'de' && !puedeUnir(st.mapa, n.id, e.target.value)) return; // evita uniones que harían un ciclo
      n[campo] = e.target.value;
      if (redibujar) dibujar();
      else {
        // Al escribir solo se actualiza la tarjeta (sin rehacer el panel, para no perder el cursor).
        var card = tarj.querySelector('[data-id="' + n.id + '"]');
        if (card) {
          var tit = card.querySelector('.mc-tit'); if (tit && campo === 'titulo') tit.textContent = n.titulo;
          var sub = card.querySelector('.mc-sub'); if (sub && (campo === 'nota' || campo === 'monto')) sub.textContent = subtitulo(n);
        }
      }
      guardar();
    }
    host.addEventListener('keydown', function (e) {
      var ab = e.target.closest && e.target.closest('[data-abrir]');
      if (ab && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (opts.onAbrirPieza) opts.onAbrirPieza(ab.dataset.abrirTipo, ab.dataset.abrir); }
    });
    host.addEventListener('input', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-inv-monto')) {
        var nm = nodo(popInv); if (nm) { nm.monto = e.target.value; guardar(); var c = tarj.querySelector('[data-id="' + nm.id + '"] .mc-sub'); if (c) c.textContent = subtitulo(nm); }
        return;
      }
      if (e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') cambiarCampo(e, false);
    });
    popEl.addEventListener('change', function (e) {
      var k = e.target.dataset && e.target.dataset.relSel;
      if (!k) return;
      e.stopPropagation();
      var nr = nodo(st.sel), otro = nodo(e.target.value);
      if (!nr || !otro) return;
      if (k === 'de') { if (puedeUnir(st.mapa, nr.id, otro.id)) conectarLibre(otro.id, nr.id); }
      else if (puedeUnir(st.mapa, otro.id, nr.id)) conectarLibre(nr.id, otro.id);
      refrescarRel();
    });
    host.addEventListener('change', function (e) {
      if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || (e.target.dataset && e.target.dataset.pzEdit)) cambiarCampo(e, true);
    });

    // El Jefe (Anuncios o Contenido) avisa que hay piezas nuevas o cambiadas: se actualizan las del mapa y las nuevas se
    // conectan a la tarjeta indicada (nodoId).
    function refrescar(tipo, lista, nodoId) {
      var vieja = tipo === 'anuncios' ? (PZ.anuncios = PZ.anuncios || []) : tipo === 'historias' ? (PZ.historias = PZ.historias || []) : (PZ.contenido = PZ.contenido || []);
      var conocidas = {}; vieja.forEach(function (p) { conocidas[p.id] = p; });
      var n = nodoId ? nodo(nodoId) : null, nuevas = 0;
      (lista || []).forEach(function (p) {
        if (conocidas[p.id]) { Object.assign(conocidas[p.id], p); return; }
        vieja.push(p);
        if (n && n.tipo === tipo) { n.piezas = (n.piezas || []).concat([p.id]); nuevas++; }
      });
      dibujar(); if (nuevas) guardar();
      return nuevas;
    }
    host.__mapa = { refrescar: refrescar };
    dibujar();
    if (opts.storage && opts.key && opts.storage.get) {
      Promise.resolve(opts.storage.get(opts.key)).then(function (r) {
        var previo = null;
        try { previo = r && r.value ? JSON.parse(r.value) : null; } catch (er) { previo = null; }
        if (previo && Array.isArray(previo.nodos) && previo.nodos.length) {
          var cambio = migrar(previo); // mapas viejos: las 3 tarjetas de anuncios pasan a una sola
          st.mapa = previo;
          // Tu ecosistema completo: lo que quedó revuelto se reparte en el ecosistema de cada producto.
          if (!opts.productoActual && hayRevueltas(previo) && traerPiezasPorProducto(previo, PZ, opts.productos)) cambio = true;
          // Lo nuevo que ya tiene producto se conecta solo a la tarjeta de ese producto.
          if (opts.productoActual ? traerPiezas(previo, PZ) : conectarFaltantes(previo, PZ, opts.productos)) cambio = true;
          var raiz = nodo('raiz');
          if (raiz && opts.titulo) raiz.titulo = opts.titulo;
          if (cambio) acomodarUI(); else { dibujar(); verTodo(0.45); }
        } else if (opts.productoActual && traerPiezas(st.mapa, PZ)) { acomodarUI(); }
        // Ecosistema del Jefe 366: se juntan los links del sitio y las secuencias, y lo que falta sale como "Próximamente".
        if (opts.eco && armarEcosistema(st.mapa, opts.eco)) acomodarUI();
        // El historial empieza con el mapa ya cargado y acomodado (Ctrl + Z no regresa a un mapa vacío).
        pila = []; rehacerPila = []; ultimo = JSON.stringify(st.mapa); tUlt = 0;
      }).catch(function () {});
    }
  }

  return {
    TIPOS: TIPOS, META_OBJ: META_OBJ, armarEcosistema: armarEcosistema, traerPiezasPorProducto: traerPiezasPorProducto, conectarFaltantes: conectarFaltantes, hayRevueltas: hayRevueltas, FASES: FASES, ANCHO: ANCHO, ALTO: ALTO, ANCHO_RICO: ANCHO_RICO, SUGERIDOS: SUGERIDOS,
    mapaVacio: mapaVacio, agregarHijo: agregarHijo, crearNodo: crearNodo, puedeUnir: puedeUnir, desciende: desciende,
    descendientes: descendientes, fusionarAnuncios: fusionarAnuncios, migrar: migrar, acomodar: acomodar, alinear: alinear, anchoDe: anchoDe, altoDe: altoDe,
    lineaEstado: lineaEstado, traerPiezas: traerPiezas, quitarNodo: quitarNodo, conexiones: conexiones, montar: montar
  };
});
