// Mapa de campaña (lienzo tipo N8N) para Estructura de Ads del Jefe de Anuncios.
// Cada círculo/tarjeta es una pieza del ecosistema: campaña de contenido, campaña de anuncios,
// objetivo de Meta Ads, WhatsApp, landing, pixel e inversión, correo, método de pago.
// El "+" de cada tarjeta abre un menú con TODAS las opciones (las sugeridas van primero),
// y cada tarjeta se puede unir libremente a otra con "Se conecta a".
// Una Landing agrega sola Página de pago, Página de gracias y Acceso de compra.
// La parte lógica (sin pantalla) va aparte para poder probarla con node:test.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MapaCampana = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {

  var TIPOS = {
    contenido: { t: 'Campaña de contenido', hijos: ['anuncios'] },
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
    producto:  { t: 'Producto', hijos: ['anuncios', 'contenido', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'] }
  };
  // Lo que el menú del "+" sugiere primero, en cada tarjeta. Lo demás sale después.
  var SUGERIDOS = {
    producto: ['anuncios', 'contenido', 'landing', 'camp_wa', 'camp_correo', 'metodo_pago'],
    anuncios: ['objetivo'],
    contenido: ['anuncios'],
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
  var ANCHO = 230, ALTO = 96, SEPX = 290, SEPY = 118;

  function nuevoId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // Crea un mapa vacío con la raíz del producto.
  function mapaVacio(titulo) {
    return { nodos: [{ id: 'raiz', tipo: 'producto', de: '', x: 40, y: 40, titulo: titulo || 'Producto o servicio', nota: '' }] };
  }

  // Baja la tarjeta nueva hasta un lugar donde no se encime con otra.
  function yLibre(mapa, x, y) {
    var choca = function (yy) {
      return mapa.nodos.some(function (n) { return Math.abs(n.x - x) < ANCHO + 20 && Math.abs(n.y - yy) < ALTO + 16; });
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

  // Crea la tarjeta debajo de `padreId` sin revisar la regla: el menú del "+" permite cualquier opción.
  function crearNodo(mapa, padreId, tipo, datos) {
    var padre = mapa.nodos.find(function (n) { return n.id === padreId; });
    if (!padre || !TIPOS[tipo]) return null;
    var x = padre.x + SEPX, y = yLibre(mapa, x, padre.y);
    // Pixel e Inversión son círculos chiquitos justo arriba de su tarjeta; Pixel a la izquierda e Inversión a la derecha.
    if (MINI[tipo]) { x = padre.x + Math.round((ANCHO - 64) / 2) + (tipo === 'pixel' ? -40 : 40); y = padre.y - 92; }
    if (tipo === 'landing') {
      // La landing y sus 3 páginas van en una sola fila: se busca una fila libre para las 4.
      var filaLibre = function (yy) { for (var i = 0; i < 4; i++) { if (yLibre(mapa, x + i * SEPX, yy) !== yy) return false; } return true; };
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
        mapa.nodos.push({ id: nuevoId(), tipo: t, de: prev.id, x: prev.x + SEPX, y: nodo.y, titulo: TIPOS[t].t, nota: '' });
      });
    }
    return nodo;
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
    return mapa;
  }

  // Conecta al mapa los anuncios y el contenido que ya se hicieron para este producto.
  // piezas: { anuncios:[{id,titulo,fase}], contenido:[{id,titulo}] }. Lo que ya está conectado en alguna
  // tarjeta no se repite: los anuncios van a una "Campaña de anuncios" por fase (se reusa si ya existe)
  // y el contenido a una "Campaña de contenido". Regresa cuántas piezas se conectaron.
  function traerPiezas(mapa, piezas) {
    piezas = piezas || {};
    var usadas = {};
    mapa.nodos.forEach(function (n) { (n.piezas || []).forEach(function (id) { usadas[id] = true; }); });
    var total = 0;
    function destino(tipo, fase) {
      var ya = mapa.nodos.find(function (n) { return n.tipo === tipo && n.de === 'raiz' && (tipo !== 'anuncios' || n.fase === fase); });
      if (ya) return ya;
      var f = FASES.find(function (x) { return x.k === fase; });
      return agregarHijo(mapa, 'raiz', tipo, tipo === 'anuncios' ? { fase: fase, titulo: 'Anuncios · ' + (f ? f.t.split(' · ')[0] : 'sin fase') } : { titulo: 'Contenido del producto' });
    }
    function conectar(nodo, id) { if (!nodo) return; nodo.piezas = (nodo.piezas || []).concat([id]); usadas[id] = true; total++; }
    (piezas.anuncios || []).forEach(function (p) {
      if (!p || !p.id || usadas[p.id]) return;
      var fase = FASES.some(function (f) { return f.k === p.fase; }) ? p.fase : 'adquisicion';
      conectar(destino('anuncios', fase), p.id);
    });
    (piezas.contenido || []).forEach(function (p) {
      if (!p || !p.id || usadas[p.id]) return;
      conectar(destino('contenido'), p.id);
    });
    return total;
  }

  // Líneas entre padre e hijo (coordenadas de la esquina superior izquierda de cada tarjeta).
  function conexiones(mapa) {
    var pos = {};
    mapa.nodos.forEach(function (n) { pos[n.id] = n; });
    return mapa.nodos.filter(function (n) { return n.de && pos[n.de]; }).map(function (n) {
      var p = pos[n.de];
      return { x1: p.x + ANCHO, y1: p.y + ALTO / 2, x2: n.x, y2: n.y + ALTO / 2 };
    });
  }

  // ─── Pantalla: lienzo con zoom, arrastre y tarjetas ───────────────────────
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = '.mc{font-family:Barlow,sans-serif;color:#0F0E0C}' +
    '.mc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:6px 0 10px}' +
    '.mc-grupo{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '.mc-btn{font:700 13px Barlow,sans-serif;min-height:36px;padding:6px 14px;border-radius:10px;border:1.5px solid #0F0E0C;background:#fff;color:#0F0E0C;cursor:pointer}' +
    '.mc-btn.lima{background:#C9F507;border-color:#C9F507}' +
    '.mc-lienzo{position:relative;height:min(68vh,620px);min-height:420px;overflow:hidden;background:#F6F7F1;border:1px solid #E4E6DB;border-radius:16px;cursor:grab;touch-action:none;' +
      'background-image:radial-gradient(#E4E6DB 1px,transparent 1px);background-size:22px 22px}' +
    '.mc-lienzo.arrastrando{cursor:grabbing}' +
    '.mc-mundo{position:absolute;left:0;top:0;transform-origin:0 0}' +
    '.mc-svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}' +
    '.mc-card{position:absolute;width:' + ANCHO + 'px;min-height:' + ALTO + 'px;box-sizing:border-box;background:#fff;border:1.5px solid #0F0E0C;border-radius:14px;padding:10px 12px;cursor:move;box-shadow:0 2px 8px rgba(0,0,0,.06);user-select:none}' +
    '.mc-card.sel{box-shadow:0 0 0 3px #C9F507}' +
    '.mc-card.raiz{background:#C9F507;border-color:#C9F507}' +
    '.mc-card.pagina{background:#F6F7F1}' +
    '.mc-cab{display:flex;align-items:center;gap:8px}.mc-ico{flex:0 0 auto;color:#0F0E0C;display:flex}' +
    '.mc-tipo{font:700 10.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055}' +
    '.mc-tit{font:800 15px "Inter Tight",sans-serif;margin:2px 0 4px;word-break:break-word}' +
    '.mc-sub{font-size:12.5px;color:#5D6055}' +
    '.mc-panel{margin-top:12px;background:#fff;border:1px solid #E4E6DB;border-radius:14px;padding:14px 16px;display:grid;gap:10px}' +
    '.mc-panel-t{font:800 17px "Inter Tight",sans-serif}' +
    '.mc-panel label{font:700 11.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055;display:grid;gap:4px}' +
    '.mc-panel input,.mc-panel select,.mc-panel textarea{font:500 14px Barlow,sans-serif;padding:8px 10px;border:1.5px solid #E4E6DB;border-radius:10px;color:#0F0E0C;text-transform:none;letter-spacing:0;background:#fff}' +
    '.mc-ayuda{font-size:12.5px;color:#5D6055}' +
    '.mc-cuenta{display:inline-block;margin-top:4px;font:700 11.5px Barlow,sans-serif;background:#0F0E0C;color:#C9F507;border-radius:99px;padding:2px 8px}' +
    'button.mc-pick{border:none;cursor:pointer;font-family:Barlow,sans-serif}' +
    '.mc-panel .mc-pz-head,.mc-pop-box .mc-pz-head{display:flex;justify-content:space-between;align-items:center;gap:8px;font:700 11.5px Barlow,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#5D6055;margin-bottom:6px}' +
    '.mc-pop-box .mc-pz-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;max-height:60vh;overflow:auto;padding:2px}' +
    '.mc-panel .mc-pz,.mc-pop-box .mc-pz{display:flex;gap:10px;align-items:center;background:#EEEFEA;border:2px solid transparent;border-radius:14px;padding:10px 12px;cursor:pointer;font:500 13.5px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#0F0E0C}' +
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
    '.mc-pop-box.ancho{width:min(780px,100%)}' +
    '.mc-pop-box.mc-panel{margin:0;border:none;padding:18px}' +
    '.mc-pop-box h4{font:800 18px "Inter Tight",sans-serif;margin:0 0 4px;color:#0F0E0C}' +
    '.mc-pop-op{font:700 14px Barlow,sans-serif;text-align:left;padding:11px 14px;border-radius:12px;border:1.5px solid #E4E6DB;background:#EEEFEA;color:#0F0E0C;cursor:pointer}' +
    '.mc-pop-op:hover{border-color:#0F0E0C;background:#C9F507}' +
    '.mc-card.mini{width:64px;min-height:64px;height:64px;border-radius:50%;padding:0;display:flex;align-items:center;justify-content:center;background:#E4E6DB}' +
    '.mc-card.mini .mc-tipo,.mc-card.mini .mc-tit,.mc-card.mini .mc-cuenta{display:none}' +
    '.mc-card.mini .mc-cab{margin:0}' +
    '.mc-card.mini .mc-sub{position:absolute;top:70px;left:-40px;width:144px;text-align:center;font-weight:700;color:#0F0E0C;font-size:12px}';
  var cssPuesto = false;
  function ponerCss() { if (cssPuesto || typeof document === 'undefined') return; cssPuesto = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }
  var PAGINAS = { landing: 1, pago: 1, gracias: 1, acceso: 1 };
  var MINI = { pixel: 1, inversion: 1 };
  var P = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var MUNDO = P + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21M12 3C9.5 5.6 8.2 8.6 8.2 12s1.3 6.4 3.8 9"/></svg>';
  var WA = P + '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9.2 8.8c.2 2.6 2.4 4.8 5 5l1.1-1.1-1.6-.9-.8.6c-.9-.4-1.6-1.1-2-2l.6-.8-.9-1.6z"/></svg>';
  var CORREO = P + '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6l8.5 7 8.5-7"/></svg>';
  var ICONOS = {
    producto: P + '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
    contenido: P + '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    anuncios: P + '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg>',
    objetivo: P + '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5"/></svg>',
    whatsapp: WA, seg_wa: WA, seg_correo: CORREO,
    landing: MUNDO, pago: MUNDO, gracias: MUNDO, acceso: MUNDO,
    camp_wa: WA, camp_correo: CORREO,
    pixel: P + '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></svg>',
    metodo_pago: P + '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/></svg>',
    inversion: P + '<path d="M3 17l5.5-5.5 4 4L21 7"/><path d="M15 7h6v6"/></svg>'
  };

  // opts: { key, titulo, storage, campanas:[{id,label}], objetivos:[{key,label}],
  //   productos:[{id,label,grupo}], productoActual, onProducto(id), onEditarPieza(tipo,id,valor),
  //   piezas:{anuncios:[{id,titulo,fase,extra}], contenido:[{id,titulo,extra}]} }
  function montar(host, opts) {
    ponerCss();
    opts = opts || {};
    var st = { mapa: mapaVacio(opts.titulo), sel: 'raiz', z: 1, px: 30, py: 30 };
    var timer = null;
    host.innerHTML = '<div class="mc"><div class="mc-bar"><div class="mc-grupo">' +
      '<button type="button" class="mc-btn lima" data-mc="nueva-contenido">+ Campaña de contenido</button>' +
      '<button type="button" class="mc-btn lima" data-mc="nueva-anuncios">+ Campaña de anuncios</button>' +
      '<button type="button" class="mc-btn" data-mc="traer">Traer lo que ya hicimos</button></div>' +
      '<div class="mc-grupo"><button type="button" class="mc-btn" data-mc="menos" aria-label="Alejar">−</button>' +
      '<span class="mc-ayuda" data-mc="porc">100%</span><button type="button" class="mc-btn" data-mc="mas" aria-label="Acercar">+</button>' +
      '<button type="button" class="mc-btn" data-mc="ajustar">Ver todo</button></div></div>' +
      '<div class="mc-pop" data-mc="pop" hidden></div>' +
      '<div class="mc-lienzo" data-mc="lienzo"><div class="mc-mundo" data-mc="mundo"><svg class="mc-svg" width="4000" height="3000" data-mc="svg"></svg><div data-mc="tarjetas"></div></div></div>' +
      '<div data-mc="panel"></div>' +
      '<p class="mc-ayuda">Arrastra el fondo para moverte y las tarjetas para acomodarlas. Ctrl + rueda del ratón para acercar o alejar. El + de cada tarjeta abre lo que puedes agregar.</p></div>';
    var $ = function (s) { return host.querySelector('[data-mc="' + s + '"]'); };
    var lienzo = $('lienzo'), mundo = $('mundo'), svg = $('svg'), tarj = $('tarjetas'), panel = $('panel');
    var popEl = $('pop');
    var popPiezas = null; // id de la campaña cuyo cuadro de piezas está abierto

    function nodo(id) { return st.mapa.nodos.find(function (x) { return x.id === id; }); }
    var PZ = opts.piezas || {};
    function listaDe(tipo) { return tipo === 'anuncios' ? (PZ.anuncios || []) : tipo === 'contenido' ? (PZ.contenido || []) : []; }
    function cuentaPiezas(n) {
      var ids = {}; listaDe(n.tipo).forEach(function (p) { ids[p.id] = true; });
      return (n.piezas || []).filter(function (id) { return ids[id]; }).length;
    }
    function etapaDe(tipo, p) {
      if (tipo !== 'anuncios') return '';
      var f = FASES.find(function (x) { return x.k === p.fase; }); return f ? f.t.split(' · ')[0] : 'Sin etapa';
    }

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
      var n = nodo(id); if (!n || (n.tipo !== 'anuncios' && n.tipo !== 'contenido')) return;
      st.sel = id; popPiezas = id;
      var todas = listaDe(n.tipo), mias = n.piezas || [];
      var elegidas = todas.filter(function (p) { return mias.indexOf(p.id) >= 0; }).length;
      var cuerpo = todas.length ? '<div class="mc-pz-grid">' + todas.map(function (p) {
          var on = mias.indexOf(p.id) >= 0;
          return '<label class="mc-pz' + (on ? ' on' : '') + '"><input type="checkbox" data-pieza="' + esc(p.id) + '"' + (on ? ' checked' : '') + '>' +
            '<span class="mc-pz-tag">' + (n.tipo === 'anuncios' ? 'AD' : 'POST') + '</span>' +
            '<span class="mc-pz-txt"><b>' + esc(p.titulo || '(sin título)') + '</b><small>' + esc([etapaDe(n.tipo, p), p.extra].filter(Boolean).join(' · ')) + '</small></span></label>';
        }).join('') + '</div>'
        : '<div class="mc-ayuda">' + (n.tipo === 'anuncios' ? 'Todavía no hay anuncios guardados para este producto. Hazlos en el Generador con IA.' : 'Todavía no hay contenido guardado para este producto. Hazlo en el Jefe de Contenido.') + '</div>';
      popEl.innerHTML = '<div class="mc-pop-box ancho mc-panel"><div class="mc-pz-head"><span>' +
        (n.tipo === 'anuncios' ? 'Anuncios de este producto (de cualquier etapa)' : 'Contenido de este producto') + '</span><span class="mc-cuenta">' +
        elegidas + ' elegido' + (elegidas === 1 ? '' : 's') + '</span></div>' + cuerpo +
        '<div><button type="button" class="mc-btn lima" data-mc="cerrar-pop">Listo</button></div></div>';
      popEl.hidden = false;
    }
    function cerrarPop() { popEl.hidden = true; popEl.innerHTML = ''; popPiezas = null; }

    function guardar() {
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
      svg.innerHTML = conexiones(st.mapa).map(function (c) {
        var mx = (c.x1 + c.x2) / 2;
        return '<path d="M' + c.x1 + ',' + c.y1 + ' C' + mx + ',' + c.y1 + ' ' + mx + ',' + c.y2 + ' ' + c.x2 + ',' + c.y2 + '" fill="none" stroke="#0F0E0C" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>';
      }).join('');
    }
    function subtitulo(n) {
      if (n.tipo === 'anuncios') return (FASES.find(function (f) { return f.k === n.fase; }) || { t: 'Fase sin elegir' }).t;
      if (n.tipo === 'objetivo') return ((opts.objetivos || []).find(function (o) { return o.key === n.objetivo; }) || { label: 'Objetivo sin elegir' }).label;
      if (n.tipo === 'inversion') return n.monto ? '$' + n.monto + ' MXN' : 'Sin monto';
      return n.nota ? n.nota.slice(0, 70) : '';
    }
    function dibujar() {
      dibujarLineas();
      tarj.innerHTML = st.mapa.nodos.map(function (n) {
        var tipo = TIPOS[n.tipo] || { t: n.tipo, hijos: [] };
        var sub = subtitulo(n);
        var cuenta = cuentaPiezas(n);
        var esPiezas = n.tipo === 'anuncios' || n.tipo === 'contenido';
        // Toca el cuadro de piezas: se abre aquí mismo, con las piezas en cuadros.
        var badge = esPiezas ? '<button type="button" class="mc-cuenta mc-pick" data-pick="' + n.id + '">' +
          (cuenta ? cuenta + (n.tipo === 'anuncios' ? ' anuncio' : ' pieza') + (cuenta === 1 ? '' : 's') + ' conectad' + (n.tipo === 'anuncios' ? 'o' : 'a') + (cuenta === 1 ? '' : 's') : 'Elegir piezas') + '</button>' : '';
        // Cada tarjeta tiene su "+": abre el menú con todas las opciones.
        var boton = '<button type="button" class="mc-plus" data-plus="' + n.id + '" aria-label="Agregar a esta tarjeta" title="Agregar">+</button>';
        var cls = 'mc-card' + (n.tipo === 'producto' ? ' raiz' : '') + (PAGINAS[n.tipo] ? ' pagina' : '') + (MINI[n.tipo] ? ' mini' : '') + (st.sel === n.id ? ' sel' : '');
        return '<div class="' + cls + '" data-id="' + n.id + '" style="left:' + n.x + 'px;top:' + n.y + 'px">' +
          '<div class="mc-cab"><span class="mc-ico">' + (ICONOS[n.tipo] || '') + '</span><div class="mc-tipo">' + esc(tipo.t) + '</div></div><div class="mc-tit">' + esc(n.titulo) + '</div>' +
          (sub ? '<div class="mc-sub">' + esc(sub) + '</div>' : '') + badge + boton + '</div>';
      }).join('');
      aplicarVista();
      dibujarPanel();
    }
    function opciones(lista, valor, vacio, k, t) {
      return '<option value="">' + esc(vacio) + '</option>' + lista.map(function (o) {
        return '<option value="' + esc(o[k]) + '"' + (valor === o[k] ? ' selected' : '') + '>' + esc(o[t]) + '</option>';
      }).join('');
    }
    function dibujarPanel() {
      var n = nodo(st.sel);
      if (!n) { panel.innerHTML = ''; return; }
      var campos = '<div class="mc-panel-t">' + esc((TIPOS[n.tipo] || { t: '' }).t) + '</div>';
      if (n.tipo === 'producto' && (opts.productos || []).length && opts.onProducto) {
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
        campos += '<label>Nombre<input data-campo="titulo" value="' + esc(n.titulo) + '"></label>';
      }
      if (n.tipo === 'anuncios' || n.tipo === 'contenido') {
        // Las piezas elegidas se editan aquí: el cambio se escribe en la pieza original (Anuncios o Contenido).
        var editables = listaDe(n.tipo).filter(function (p) { return (n.piezas || []).indexOf(p.id) >= 0; });
        campos += '<div class="mc-ayuda">' + (editables.length
          ? 'Piezas elegidas. Edita aquí el título: se guarda también en ' + (n.tipo === 'anuncios' ? 'Anuncios' : 'Contenido') + '.'
          : 'Todavía no hay piezas elegidas. Toca "Elegir piezas" en la tarjeta.') + '</div>' +
          editables.map(function (p) {
            return '<label>Título de la pieza<input data-pz-edit="' + esc(p.id) + '" data-pz-tipo="' + n.tipo + '" value="' + esc(p.titulo || '') + '"></label>';
          }).join('');
      }
      if (n.tipo === 'anuncios') {
        campos += '<label>Fase<select data-campo="fase">' + opciones(FASES, n.fase, 'Elige una fase', 'k', 't') + '</select></label>';
        campos += '<label>Campaña de Ads (de Estructura de Ads)<select data-campo="campana">' + opciones(opts.campanas || [], n.campana, 'Ninguna todavía', 'id', 'label') + '</select></label>';
      }
      if (n.tipo === 'objetivo') {
        campos += '<label>Objetivo de Meta Ads<select data-campo="objetivo">' + opciones(opts.objetivos || [], n.objetivo, 'Elige un objetivo', 'key', 'label') + '</select></label>';
      }
      if (n.tipo === 'inversion') {
        campos += '<label>¿Cuánto es la inversión? (MXN)<input type="number" min="0" data-campo="monto" value="' + esc(n.monto || '') + '"></label>';
      }
      if (PAGINAS[n.tipo]) {
        campos += '<label>Link de la página<input data-campo="link" placeholder="https://" value="' + esc(n.link || '') + '"></label>';
      }
      if (n.id !== 'raiz') {
        // Unión libre: esta tarjeta se puede conectar a cualquier otra (sin hacer ciclos).
        var posibles = st.mapa.nodos.filter(function (x) { return puedeUnir(st.mapa, n.id, x.id); });
        campos += '<label>Se conecta a<select data-campo="de">' + posibles.map(function (x) {
          return '<option value="' + esc(x.id) + '"' + (x.id === n.de ? ' selected' : '') + '>' + esc((TIPOS[x.tipo] || { t: x.tipo }).t + ' · ' + x.titulo) + '</option>';
        }).join('') + '</select></label>';
      }
      campos += '<label>Nota<textarea rows="3" data-campo="nota">' + esc(n.nota) + '</textarea></label>';
      panel.innerHTML = '<div class="mc-panel">' + campos +
        (n.id !== 'raiz' ? '<div><button type="button" class="mc-btn" data-mc="quitar">Quitar esta tarjeta y lo que sigue</button></div>' : '') + '</div>';
    }
    function zoom(f) { st.z = Math.min(2, Math.max(0.35, st.z * f)); aplicarVista(); }
    function verTodo() {
      var ns = st.mapa.nodos, w = lienzo.clientWidth || 900, h = lienzo.clientHeight || 500;
      var x0 = Math.min.apply(null, ns.map(function (n) { return n.x; })), y0 = Math.min.apply(null, ns.map(function (n) { return n.y; }));
      var x1 = Math.max.apply(null, ns.map(function (n) { return n.x + ANCHO; })), y1 = Math.max.apply(null, ns.map(function (n) { return n.y + ALTO + 40; }));
      st.z = Math.min(1, Math.max(0.35, Math.min((w - 60) / (x1 - x0), (h - 60) / (y1 - y0))));
      st.px = Math.round((w - (x1 - x0) * st.z) / 2 - x0 * st.z);
      st.py = Math.round((h - (y1 - y0) * st.z) / 2 - y0 * st.z);
      aplicarVista();
    }

    // Arrastrar: el fondo mueve la vista; una tarjeta se mueve sola. Si casi no se movió, es un clic (elige la tarjeta).
    var arr = null;
    lienzo.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      var card = e.target.closest('.mc-card');
      if (card) {
        var n = nodo(card.dataset.id);
        arr = { tipo: 'nodo', id: n.id, el: card, x: e.clientX, y: e.clientY, nx: n.x, ny: n.y, movido: false };
      } else {
        arr = { tipo: 'vista', x: e.clientX, y: e.clientY, px: st.px, py: st.py, movido: false };
        lienzo.classList.add('arrastrando');
      }
    });
    function mover(e) {
      if (!arr) return;
      var dx = e.clientX - arr.x, dy = e.clientY - arr.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) arr.movido = true;
      if (arr.tipo === 'vista') { st.px = arr.px + dx; st.py = arr.py + dy; aplicarVista(); return; }
      if (!arr.movido) return;
      var n = nodo(arr.id);
      n.x = Math.round(arr.nx + dx / st.z); n.y = Math.round(arr.ny + dy / st.z);
      arr.el.style.left = n.x + 'px'; arr.el.style.top = n.y + 'px';
      dibujarLineas();
    }
    function soltar() {
      if (!arr) return;
      var a = arr; arr = null;
      lienzo.classList.remove('arrastrando');
      if (a.tipo === 'nodo') {
        if (a.movido) guardar();
        else { st.sel = a.id; dibujar(); }
      }
    }
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    lienzo.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });

    host.addEventListener('click', function (e) {
      if (e.target === popEl) { cerrarPop(); return; }
      var pk = e.target.closest('[data-pick]');
      if (pk) { abrirPiezas(pk.dataset.pick); return; }
      var plus = e.target.closest('[data-plus]');
      if (plus) { abrirPop(plus.dataset.plus); return; }
      if (e.target.closest('[data-mc="cerrar-pop"]')) { cerrarPop(); return; }
      var add = e.target.closest('[data-add]');
      if (add) {
        var padre = add.dataset.add, tipo = add.dataset.tipo;
        cerrarPop();
        if (tipo === 'par') {
          // Pixel e Inversión siempre juntos; se selecciona la Inversión para que pida el monto.
          var pix = crearNodo(st.mapa, padre, 'pixel', {});
          var inv = crearNodo(st.mapa, padre, 'inversion', {});
          st.sel = inv ? inv.id : (pix ? pix.id : st.sel);
          dibujar(); guardar();
          return;
        }
        var datos = tipo === 'anuncios' ? { fase: 'adquisicion' } : {};
        var nuevo = crearNodo(st.mapa, padre, tipo, datos);
        // Una campaña de anuncios siempre trae su Objetivo de Meta Ads.
        if (nuevo && tipo === 'anuncios') crearNodo(st.mapa, nuevo.id, 'objetivo', {});
        if (nuevo) { st.sel = nuevo.id; dibujar(); guardar(); }
        return;
      }
      var b = e.target.closest('[data-mc]');
      if (!b || b.tagName !== 'BUTTON') return;
      var a = b.dataset.mc, cambia = false;
      if (a === 'nueva-contenido') { var r1 = agregarHijo(st.mapa, 'raiz', 'contenido', {}); if (r1) { st.sel = r1.id; cambia = true; } }
      if (a === 'nueva-anuncios') { var r2 = agregarHijo(st.mapa, 'raiz', 'anuncios', { fase: 'adquisicion' }); if (r2) { st.sel = r2.id; cambia = true; } }
      if (a === 'traer') {
        var cuantas = traerPiezas(st.mapa, PZ);
        cambia = cuantas > 0;
        if (!cuantas) window.alert(listaDe('anuncios').length || listaDe('contenido').length ? 'Todo lo que ya hiciste para este producto ya está en el mapa.' : 'Todavía no hay anuncios ni contenido guardados para este producto.');
        else setTimeout(verTodo, 30);
      }
      if (a === 'mas') zoom(1.2);
      if (a === 'menos') zoom(1 / 1.2);
      if (a === 'ajustar') verTodo();
      if (a === 'quitar') { quitarNodo(st.mapa, st.sel); st.sel = 'raiz'; cambia = true; }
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
    host.addEventListener('input', function (e) {
      if (e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') cambiarCampo(e, false);
    });
    host.addEventListener('change', function (e) {
      if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || (e.target.dataset && e.target.dataset.pzEdit)) cambiarCampo(e, true);
    });

    dibujar();
    if (opts.storage && opts.key && opts.storage.get) {
      Promise.resolve(opts.storage.get(opts.key)).then(function (r) {
        var previo = null;
        try { previo = r && r.value ? JSON.parse(r.value) : null; } catch (er) { previo = null; }
        if (previo && Array.isArray(previo.nodos) && previo.nodos.length) {
          st.mapa = previo;
          var raiz = nodo('raiz');
          if (raiz && opts.titulo) raiz.titulo = opts.titulo;
          dibujar(); verTodo();
        } else if (opts.productoActual && traerPiezas(st.mapa, PZ)) { dibujar(); verTodo(); guardar(); }
      }).catch(function () {});
    }
  }

  return {
    TIPOS: TIPOS, FASES: FASES, ANCHO: ANCHO, ALTO: ALTO, SUGERIDOS: SUGERIDOS,
    mapaVacio: mapaVacio, agregarHijo: agregarHijo, crearNodo: crearNodo, puedeUnir: puedeUnir, desciende: desciende,
    traerPiezas: traerPiezas, quitarNodo: quitarNodo, conexiones: conexiones, montar: montar
  };
});
