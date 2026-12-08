// Hub de Hubs dentro del panel de control (jefeshub.com/x). Se genera desde hubs.html:
// la misma lógica, pero montada en un shadow DOM (no es un marco) y con su propio acceso a /api/storage.
(function () {
  'use strict';
  var CSS = "\n  :host{ --bg:#FFFFFF; --text:#1A1A1A; --dim:#6B6B6B; --line:#E4E4E4; --pill:#F0F0F0; --lime:#C0F800; --lime-deep:#A6E000; --ok:#1F9D55; --err:#D92D20; }\n  *{box-sizing:border-box;margin:0;padding:0}\n  body{background:var(--bg);color:var(--text);font-family:'Libre Franklin',system-ui,sans-serif;-webkit-font-smoothing:antialiased;min-height:100vh}\n  button{font-family:inherit;cursor:pointer;border:0;background:none;color:inherit}\n  .wrap{max-width:1100px;margin:0 auto;padding:8px 20px 80px}\n  .top{display:flex;align-items:center;gap:14px;margin-bottom:6px}\n  .robot{width:54px;height:54px;flex:none}\n  h1{font-size:clamp(26px,5vw,36px);font-weight:800;letter-spacing:-.01em;line-height:1.1}\n  .sub{color:var(--dim);margin:6px 0 26px;font-size:15.5px;line-height:1.5;max-width:60ch}\n  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}\n  .card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:12px;box-shadow:0 4px 18px rgba(0,0,0,.04);transition:box-shadow .18s ease}\n  .card:hover{box-shadow:0 12px 30px rgba(0,0,0,.09)}\n  .card.abierta{grid-column:1/-1}\n  .logo{height:150px;border-radius:14px;background:#FAFAFA;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;user-select:none;-webkit-user-select:none;transition:background .15s}\n  .logo:hover{background:#F2F2F2}\n  .logo:focus-visible{outline:3px solid var(--lime);outline-offset:2px}\n  .logo img{max-width:80%;max-height:118px;object-fit:contain;pointer-events:none}\n  .ini{width:72px;height:72px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:28px;color:#111}\n  .logo[aria-expanded=true]{background:#F4FBE0}\n  .panel{display:flex;flex-direction:column;gap:12px}\n  .panel[hidden]{display:none}\n  .panel{animation:abre .18s ease both}\n  @keyframes abre{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}\n  .tokdet{background:#FAFAFA;border:1px solid var(--line);border-radius:12px;padding:12px 13px;font-size:13px;line-height:1.5}\n  .tokdet .gr{font-size:24px;font-weight:800;letter-spacing:-.01em}\n  .tokdet .gr small{font-size:12px;font-weight:600;color:var(--dim);margin-left:4px}\n  .tokdet table{width:100%;border-collapse:collapse;margin:8px 0 4px}\n  .tokdet td{padding:3px 0;color:var(--dim)}\n  .tokdet td:last-child{text-align:right;color:var(--text);font-variant-numeric:tabular-nums}\n  .tokdet .nota{font-size:11.5px;color:var(--dim);margin-top:6px}\n  .tokdet .tit{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--dim);margin-top:10px}\n  .tokdet table.meses td{color:var(--text)}\n  .tokdet table.meses td:first-child{color:var(--dim)}\n  .tokdet table.meses th{font-size:11px;font-weight:600;color:var(--dim);text-align:right;padding:2px 0}\n  .tokdet table.meses th:first-child{text-align:left}\n  .tokdet table.meses td:nth-child(2),.tokdet table.meses td:nth-child(3){text-align:right;font-variant-numeric:tabular-nums}\n  .tokdet table.meses tr.actual td{font-weight:700}\n  .tope{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 13px;font-size:13px}\n  .tope .tit{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--dim);margin-bottom:8px}\n  .tope .trow{display:flex;flex-wrap:wrap;gap:8px;align-items:center}\n  .tope .pre{color:var(--dim);font-weight:600}\n  .tope input[type=number]{width:110px;font:inherit;font-size:15px;border:2px solid var(--line);border-radius:10px;padding:8px 10px;outline:none}\n  .tope input[type=number]:focus{border-color:#111}\n  .tope input[type=number]:disabled{background:var(--pill);color:var(--dim)}\n  .tope .chk{display:flex;gap:6px;align-items:center;font-weight:600}\n  .tope .chk input{width:16px;height:16px;accent-color:#111}\n  .tope .nota{font-size:11.5px;color:var(--dim);margin-top:8px;line-height:1.45}\n  .acts{display:flex;gap:8px;flex-wrap:wrap}\n  .btn{background:var(--lime);color:#111;font-weight:700;font-size:14px;padding:10px 16px;border-radius:11px;text-decoration:none;display:inline-block}\n  .btn:hover{background:var(--lime-deep)}\n  .btn.sec{background:var(--pill);font-weight:600}\n  .btn.sec:hover{background:#E4E4E4}\n  .btn:disabled{opacity:.5;cursor:default}\n  .nom{font-weight:700;font-size:18px;line-height:1.2}\n  .nom-clic{cursor:pointer;user-select:none;-webkit-user-select:none;border-radius:8px;transition:color .15s}\n  .nom-clic:hover{color:#4B6E00}\n  .nom-clic:focus-visible{outline:3px solid var(--lime);outline-offset:2px}\n  .nom-clic[aria-expanded=true]{color:#4B6E00}\n  .ruta{font-size:12.5px;color:var(--dim);margin-top:2px}\n  .nuevo{border:2px dashed #C9C9C9;background:#FAFAFA;align-items:center;justify-content:center;text-align:center;min-height:250px;cursor:pointer;color:var(--dim);gap:8px}\n  .nuevo:hover{border-color:#111;color:#111}\n  .nuevo .mas{width:64px;height:64px;border-radius:14px;background:var(--lime);color:#111;font-size:38px;font-weight:700;display:flex;align-items:center;justify-content:center;line-height:1}\n  .msg{margin-top:14px;font-size:13.5px;min-height:18px}\n  .msg.err{color:var(--err)} .msg.ok{color:var(--ok)}\n  /* modal */\n  .velo{position:fixed;inset:0;background:rgba(0,0,0,.45);display:none;align-items:flex-start;justify-content:center;padding:24px 16px;overflow:auto;z-index:20}\n  .velo.on{display:flex}\n  .modal{background:#fff;border-radius:20px;padding:24px 22px;width:min(560px,100%);margin:auto;box-shadow:0 24px 70px rgba(0,0,0,.3)}\n  .modal h2{font-size:24px;margin-bottom:4px}\n  .modal p.d{color:var(--dim);font-size:14px;margin-bottom:16px;line-height:1.5}\n  .f{margin-bottom:14px}\n  .f label{display:block;font-weight:600;font-size:13.5px;margin-bottom:6px}\n  .f small{font-weight:400;color:var(--dim)}\n  input[type=text]{width:100%;font:inherit;font-size:16px;border:2px solid var(--line);border-radius:12px;padding:12px 14px;outline:none}\n  input[type=text]:focus{border-color:#111}\n  .slugrow{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--dim)}\n  .slugrow input{flex:1}\n  .color{display:flex;gap:10px;align-items:center}\n  .color input{width:52px;height:44px;border:2px solid var(--line);border-radius:10px;padding:2px;background:#fff;cursor:pointer}\n  .jefes{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}\n  .jefes label{display:flex;gap:9px;align-items:center;background:var(--pill);border-radius:10px;padding:9px 11px;font-weight:500;font-size:13.5px;margin:0;cursor:pointer}\n  .jefes input{width:17px;height:17px;accent-color:#111}\n  .mact{display:flex;gap:10px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap}\n  .res .lk{background:var(--pill);border-radius:12px;padding:11px 13px;margin:8px 0;font-size:13.5px;word-break:break-all}\n  .res .lk b{display:block;font-size:12px;color:var(--dim);margin-bottom:3px;text-transform:uppercase;letter-spacing:.05em}\n  .res .row{display:flex;gap:8px;align-items:center;justify-content:space-between}\n";
  var MARCADO = "<div class=\"wrap\">\n  <div class=\"top\">\n    <svg class=\"robot\" viewBox=\"0 0 200 200\" role=\"img\" aria-label=\"JefesHub\">\n      <circle cx=\"100\" cy=\"16\" r=\"11\" fill=\"#C0F800\"/><path d=\"M97 25 L94 52 L106 52 L103 25 Z\" fill=\"#C0F800\"/>\n      <rect x=\"64\" y=\"46\" width=\"72\" height=\"34\" rx=\"14\" fill=\"#C0F800\"/><ellipse cx=\"100\" cy=\"132\" rx=\"78\" ry=\"62\" fill=\"#C0F800\"/>\n      <rect x=\"12\" y=\"98\" width=\"30\" height=\"62\" rx=\"15\" fill=\"#C0F800\"/><rect x=\"158\" y=\"98\" width=\"30\" height=\"62\" rx=\"15\" fill=\"#C0F800\"/>\n      <ellipse cx=\"100\" cy=\"134\" rx=\"58\" ry=\"44\" fill=\"#FFFFFF\"/><ellipse cx=\"78\" cy=\"132\" rx=\"9\" ry=\"14\" fill=\"#C0F800\"/><ellipse cx=\"122\" cy=\"132\" rx=\"9\" ry=\"14\" fill=\"#C0F800\"/>\n    </svg>\n    <h1>Hub de Hubs</h1>\n  </div>\n  <p class=\"sub\">Todos los hubs de tus clientes en un solo lugar. Crea uno nuevo, mándale su link para que llene su ADN y revisa cuántos tokens y dólares lleva usados, mes por mes.</p>\n  <div class=\"grid\" id=\"grid\"></div>\n  <div class=\"msg\" id=\"msg\"></div>\n</div>\n\n<div class=\"velo\" id=\"velo\">\n  <div class=\"modal\" id=\"modal\"></div>\n</div>\n\n";
  var TOKEN_KEY = 'jefeshub_storage_token';
  // La API vive en agentes.jefeshub.com (jefeshub.com no la tiene). Desde jefeshub.com se llama a esa dirección.
  var ORIGEN = location.hostname === 'jefeshub.com' ? 'https://agentes.jefeshub.com' : location.origin;
  var API = ORIGEN;
  var store = {
    get: async function (key) {
      var r = await fetch(API + '/api/storage/' + encodeURIComponent(key), { cache: 'no-store' });
      if (!r.ok) { var e1 = new Error('get'); e1.status = r.status; throw e1; }
      return r.json();
    },
    set: async function (key, value) {
      var h = { 'Content-Type': 'application/json' };
      var t = ''; try { t = (localStorage.getItem(TOKEN_KEY) || '').trim(); } catch (e) {}
      if (!t) {
        // Primera vez en este navegador: se pide la clave una sola vez y se recuerda aquí.
        t = (window.prompt('Pega tu clave de acceso (la misma de la página de hubs). Solo se pide la primera vez en este navegador:') || '').trim();
        if (!t) { var e0 = new Error('sin clave'); e0.status = 401; throw e0; }
        try { localStorage.setItem(TOKEN_KEY, t); } catch (e) {}
      }
      h['X-Storage-Token'] = t;
      var r = await fetch(API + '/api/storage/' + encodeURIComponent(key), { method: 'POST', cache: 'no-store', headers: h, body: JSON.stringify({ value: value }) });
      if (r.status === 401) { try { localStorage.removeItem(TOKEN_KEY); } catch (e) {} }
      if (!r.ok) { var e2 = new Error('set'); e2.status = r.status; throw e2; }
      return r.json().catch(function () { return {}; });
    }
  };
  window.montarHubDeHubs = function (host) {
    if (host.shadowRoot) return;
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>' + CSS + '</style>' + MARCADO;
    (function (root, store) {
      (function () {
        'use strict';
        var BASE = [
          { slug: 'jefeshub', nombre: 'JefesHub', color: '#B8F725', home: '/', adn: '/adn', fijo: true },
          { slug: 'rancho-seco', nombre: 'Rancho Seco', color: '#F2C230', home: '/rancho-seco/buscar', adn: '/rancho-seco/adn', fijo: true },
          { slug: 'rim', nombre: 'RIM', color: '#F472B6', home: '/rim/buscar', adn: '/rim/adn', fijo: true },
          { slug: 'optica-one', nombre: 'Óptica One', color: '#38BDF8', home: '/optica-one/buscar', adn: '/optica-one/adn', fijo: true }
        ];
        var JEFES = [['jefe-366', 'Jefe 366'], ['jefe-contenido', 'Jefe de Contenido'], ['jefe-whatsapp', 'Jefe de WhatsApp y Ventas'], ['jefe-financiero', 'Jefe de Finanzas'],
          ['jefe-radar', 'Jefe del Faro'], ['jefe-anuncios', 'Jefe de Anuncios'], ['jefe-produccion-video', 'Jefe de Diseño con IA'], ['jefe-cierre', 'Jefe de Resultados'],
          ['jefe-temporada', 'Jefe de Temporada'], ['jefe-agenda', 'Jefe de Agenda']];
        var RESERVADOS = ['adn', 'jefes', 'hubs', 'api', 'js', 'css', 'img', 'pre-hub', 'adn-previo', 'adn-previo-admin', 'nodisenes', 'herramientas', 'prospeccion',
          'taller-gracias', 'jefeshub', 'rancho-seco', 'rim', 'optica-one', 'hub', 'index', 'admin', 'login', 'terminos', 'aviso-privacidad', 'bienvenida', 'oficial'];
        // Tarifa de Claude Sonnet 4.6 (el modelo que usan los Jefes): USD por millon de tokens. Es una estimacion.
        // Con caché: escribir cuesta 1.25x la entrada y leer 0.1x.
        var USD_ENTRADA = 3, USD_SALIDA = 15, USD_CACHE_ESCRITURA = 3.75, USD_CACHE_LECTURA = 0.30, DIA = 86400000;
        var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        // Costo de un uso (o de la suma de varios): inputTokens es el total de entrada; lo que no salió de caché se cobra completo.
        function costoDe(u) {
          var i = u.inputTokens || 0, cr = u.cacheReadTokens || 0, cw = u.cacheWriteTokens || 0, normal = Math.max(0, i - cr - cw);
          return (normal * USD_ENTRADA + cw * USD_CACHE_ESCRITURA + cr * USD_CACHE_LECTURA + (u.outputTokens || 0) * USD_SALIDA) / 1e6;
        }
        function costoSinCache(u) { return ((u.inputTokens || 0) * USD_ENTRADA + (u.outputTokens || 0) * USD_SALIDA) / 1e6; }
        // Mes en hora de México (igual que el resumen mensual del servidor).
        function mesDe(fecha) { var d = new Date(fecha); return isNaN(d) ? null : d.toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' }).slice(0, 7); }
        function nombreMes(m) { var p = m.split('-'); return MESES[+p[1] - 1] + ' ' + p[0]; }
        function usdCorto(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
        // Nombre del Jefe a partir del servicio que quedó en el registro (cada Jefe usa varios, ej. generar-anuncios-pieza-imagen).
        var JEFE_POR_PREFIJO = [['consultor-366', 'Jefe 366'], ['consultor-evergreen', 'Jefe 366'], ['generar-ideas-366', 'Jefe 366'], ['generar-ideas-evergreen', 'Jefe 366'],
          ['consultor-temporada', 'Jefe de Temporada'], ['consultor-cierre', 'Jefe de Resultados'], ['consultor-financiero', 'Jefe de Finanzas'],
          ['consultor-optimizacion', 'Jefe de Resultados'], ['consultor-produccion-video', 'Jefe de Diseño con IA'], ['consultor-radar', 'Jefe del Faro'],
          ['generar-anuncios', 'Jefe de Anuncios'], ['generar-guion-organico', 'Jefe de Contenido'],
          ['jefe-conversion', 'Jefe de WhatsApp y Ventas'], ['agente-conversion', 'Jefe de WhatsApp y Ventas'], ['jefe-estrategia-whatsapp', 'Jefe de WhatsApp y Ventas'], ['agente-estrategia-whatsapp', 'Jefe de WhatsApp y Ventas']];
        function jefeDe(ep) { for (var i = 0; i < JEFE_POR_PREFIJO.length; i++) if (ep.indexOf(JEFE_POR_PREFIJO[i][0]) === 0) return JEFE_POR_PREFIJO[i][1]; return ep; }
        var KEY = 'jefeshub_storage_token';
        function usd(n) { return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 }) + ' USD'; }
        function fechaMx(d) { return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }); }
        function diasTxt(desde) {
          var n = Math.floor((Date.now() - desde.getTime()) / DIA);
          return n <= 0 ? 'desde hoy' : n === 1 ? '1 día' : n + ' días';
        }
        var HUBS = [], DATOS = {}, clickT = null;
        var grid = root.getElementById('grid'), msg = root.getElementById('msg'), velo = root.getElementById('velo'), modal = root.getElementById('modal');
      
        function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
        function aviso(t, cls) { msg.textContent = t || ''; msg.className = 'msg' + (cls ? ' ' + cls : ''); }
        function token() { try { return (localStorage.getItem(KEY) || '').trim(); } catch (e) { return ''; } }
        function parse(v) { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; }
        async function leer(key) {
          try { var r = await store.get(key); return r && r.value != null ? parse(r.value) : null; } catch (e) { return null; }
        }
        async function leerRegistro() { var r = await leer('hubs:registro'); return r && Array.isArray(r.hubs) ? r : { hubs: [] }; }
        function copiar(t) {
          return (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(function () {
            var i = document.createElement('input'); i.value = t; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove();
          });
        }
        function slugDe(n) {
          return String(n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
        }
        function hubDe(slug) { return HUBS.filter(function (h) { return h.slug === slug; })[0] || null; }
      
        async function linkPreRegistro(slug) {
          var t = token();
          if (!t) { t = (window.prompt('Token de acceso:') || '').trim(); if (!t) return ''; }
          try {
            var r = await fetch(API + '/api/storage/adn-previo?cliente=' + encodeURIComponent(slug), { headers: { 'X-Storage-Token': t }, cache: 'no-store' });
            var d = await r.json().catch(function () { return {}; });
            if (r.status === 401) { try { localStorage.removeItem(KEY); } catch (e) {} aviso('Token incorrecto.', 'err'); return ''; }
            if (!r.ok || !d.codigo) { aviso(d.error || 'No se pudo generar el link.', 'err'); return ''; }
            try { localStorage.setItem(KEY, t); } catch (e) {}
            return ORIGEN + '/pre-hub?c=' + encodeURIComponent(slug) + '&k=' + d.codigo;
          } catch (e) { aviso('Error de conexión.', 'err'); return ''; }
        }
      
        // Link de acceso del hub: con la llave dentro (?k=...), el cliente guarda sin escribir ninguna clave.
        async function linkAcceso(h) {
          var t = token();
          if (!t) { t = (window.prompt('Token de acceso:') || '').trim(); if (!t) return ''; }
          try {
            var r = await fetch(API + '/api/storage/acceso-hub?cliente=' + encodeURIComponent(h.slug), { headers: { 'X-Storage-Token': t }, cache: 'no-store' });
            var d = await r.json().catch(function () { return {}; });
            if (r.status === 401) { try { localStorage.removeItem(KEY); } catch (e) {} aviso('Token incorrecto.', 'err'); return ''; }
            if (!r.ok || !d.codigo) { aviso(d.error || 'No se pudo generar el link de acceso.', 'err'); return ''; }
            try { localStorage.setItem(KEY, t); } catch (e) {}
            return h.home + '?k=' + d.codigo;
          } catch (e) { aviso('Error de conexión.', 'err'); return ''; }
        }
      
        async function datosDe(h) {
          var res = await Promise.all([leer(h.slug + ':brand-book.visual'), leer(h.slug + ':brand-book.identidad'), leer(h.slug + ':uso-tokens-log'), leer(h.slug + ':uso-tokens-mensual'),
            fetch(API + '/api/storage/saldo?cliente=' + encodeURIComponent(h.slug), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })]);
          var logo = res[0] && res[0].logo ? res[0].logo : '';
          var nombre = (res[1] && res[1].nombre) || h.nombre || h.slug;
          var items = Array.isArray(res[2]) ? res[2] : [];
          var resumen = res[3] && typeof res[3] === 'object' && res[3].meses ? res[3] : null;
          // Meses: el resumen mensual del servidor (completo desde que existe) + los usos del registro anteriores a él.
          var desde = resumen && resumen.desde ? new Date(resumen.desde).getTime() : Infinity;
          var meses = {}, fechas = [], por = {};
          function sumar(m, u, llamadas) {
            var x = meses[m] || (meses[m] = { llamadas: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
            x.llamadas += llamadas; x.inputTokens += u.inputTokens || 0; x.outputTokens += u.outputTokens || 0;
            x.cacheReadTokens += u.cacheReadTokens || 0; x.cacheWriteTokens += u.cacheWriteTokens || 0;
          }
          items.forEach(function (it) {
            var t = it.date ? new Date(it.date).getTime() : NaN;
            if (!isNaN(t)) fechas.push(t);
            var jefe = jefeDe(it.endpoint || 'otro'); por[jefe] = (por[jefe] || 0) + costoDe(it);
            var m = mesDe(it.date);
            if (m && !(t >= desde)) sumar(m, it, 1);
          });
          if (resumen) Object.keys(resumen.meses).forEach(function (m) { var x = resumen.meses[m]; sumar(m, x, x.llamadas || 0); });
          var lista = Object.keys(meses).sort().reverse().map(function (m) {
            var x = meses[m]; return { mes: m, llamadas: x.llamadas, tokens: x.inputTokens + x.outputTokens, usd: costoDe(x), sinCache: costoSinCache(x), inT: x.inputTokens, outT: x.outputTokens };
          });
          var tot = lista.reduce(function (a, x) { a.tokens += x.tokens; a.usd += x.usd; a.sinCache += x.sinCache; a.inT += x.inT; a.outT += x.outT; return a; }, { tokens: 0, usd: 0, sinCache: 0, inT: 0, outT: 0 });
          var primero = fechas.length ? new Date(Math.min.apply(null, fechas)) : null;
          if (resumen && resumen.desde && (!primero || new Date(resumen.desde) < primero)) primero = new Date(resumen.desde);
          var desglose = Object.keys(por).map(function (k) { return [k, por[k]]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 5);
          return { saldo: res[4], logo: logo, nombre: nombre, tokens: tot.tokens, inT: tot.inT, outT: tot.outT, usd: tot.usd, sinCache: tot.sinCache, meses: lista, primero: primero, desglose: desglose, registros: items.length, creado: h.creado ? new Date(h.creado) : null };
        }
      
        // Solo el logo (o la inicial si no tiene). Clic: abre sus botones. Doble clic: abre su hub.
        function tarjeta(h, d) {
          var cab = d.logo ? '<img src="' + esc(d.logo) + '" alt="Logo de ' + esc(d.nombre) + '">' : '<span class="ini" style="background:' + esc(h.color) + '">' + esc((d.nombre || '?').charAt(0).toUpperCase()) + '</span>';
          return '<article class="card" data-slug="' + esc(h.slug) + '">' +
            '<div class="logo" data-logo="' + esc(h.slug) + '" role="button" tabindex="0" aria-expanded="false" aria-label="' + esc(d.nombre) + ': clic para ver opciones, doble clic para abrir su hub" title="' + esc(d.nombre) + ' · clic: opciones · doble clic: abrir hub">' + cab + '</div>' +
            '<div class="nom nom-clic" data-logo="' + esc(h.slug) + '" role="button" tabindex="0" aria-expanded="false" title="Clic: opciones · doble clic: abrir hub">' + esc(d.nombre) + '</div>' +
            '<div class="panel" id="det-' + esc(h.slug) + '" hidden></div></article>';
        }
      
        function panelHtml(h, d) {
          return '<div class="acts">' +
            '<a class="btn" href="' + esc(h.home) + '" target="_blank" rel="noopener">Abrir hub</a>' +
            '<a class="btn sec" href="' + esc(h.adn) + '" target="_blank" rel="noopener">ADN</a>' +
            '<button type="button" class="btn sec" data-link="' + esc(h.slug) + '" title="Copiar link para que el cliente llene su ADN">🔗 Link</button>' +
            '<button type="button" class="btn sec" data-acceso="' + esc(h.slug) + '" title="Copiar el link de acceso del cliente: con él guarda sin escribir ninguna clave">🔑 Acceso</button>' +
            '<button type="button" class="btn sec" data-respaldo="' + esc(h.slug) + '" title="Descargar un archivo con el ADN y los datos de este hub">💾 Respaldo</button></div>' +
            topeHtml(h, d) +
            '<div class="tokdet">' + detalleTokens(d) + '</div>';
        }
      
        // Tope de tokens del hub: se guarda en hubs:registro → topes[slug] (número en USD o 'sin').
        function topeHtml(h, d) {
          if (h.slug === 'jefeshub') return '<div class="tope"><div class="tit">Tope de tokens</div><div class="nota">JefesHub es tu hub interno: no tiene tope.</div></div>';
          var s = d && d.saldo, top = s && s.topeUSD ? s.topeUSD : 15, sin = !!(s && s.sinTope);
          return '<div class="tope" data-tope="' + esc(h.slug) + '"><div class="tit">Tope de tokens por cada 30 días</div>' +
            '<div class="trow"><span class="pre">US$</span>' +
            '<input type="number" class="topein" min="1" max="10000" step="1" value="' + top + '" aria-label="Tope en dólares por ciclo"' + (sin ? ' disabled' : '') + '>' +
            '<label class="chk"><input type="checkbox" class="sinin"' + (sin ? ' checked' : '') + '> Sin tope</label>' +
            '<button type="button" class="btn sec" data-guardar="' + esc(h.slug) + '">Guardar tope</button></div>' +
            '<div class="nota">Al llegar al tope, los Jefes de este hub dejan de usar la IA hasta que se renueve el ciclo o compre un paquete. Con "Sin tope" nunca se bloquean.</div></div>';
        }
      
        function detalleTokens(d) {
          if (!d || !d.tokens) return '<div>Este hub todavía no ha usado la IA.' + (d && d.creado ? '<br>Creado hace <b>' + diasTxt(d.creado) + '</b> (' + fechaMx(d.creado) + ').' : '') + '</div>';
          var cOut = d.outT / 1e6 * USD_SALIDA, total = d.usd, cIn = total - cOut, ahorro = d.sinCache - total;
          var inicio = d.creado || d.primero, etiqueta = d.creado ? 'Creado' : 'Primer uso';
          var dias = inicio ? Math.max(1, Math.floor((Date.now() - inicio.getTime()) / DIA)) : 0;
          var html = '<div class="gr">' + usd(total) + '<small>costo estimado</small></div>' +
            '<table><tr><td>Entrada · ' + d.inT.toLocaleString('es-MX') + ' tokens</td><td>' + usd(cIn) + '</td></tr>' +
            '<tr><td>Salida · ' + d.outT.toLocaleString('es-MX') + ' tokens</td><td>' + usd(cOut) + '</td></tr>';
          if (ahorro > 0.005) html += '<tr><td>Ahorro por caché</td><td>' + usd(ahorro) + '</td></tr>';
          if (inicio) {
            html += '<tr><td>' + etiqueta + '</td><td>' + fechaMx(inicio) + '</td></tr>' +
              '<tr><td>Lleva</td><td><b>' + diasTxt(inicio) + '</b></td></tr>' +
              '<tr><td>Promedio por día</td><td>' + usd(total / dias) + '</td></tr>';
          }
          html += '</table>';
          if (d.saldo) {
            var sp = d.saldo, venceP = sp.paquetes && sp.paquetes.length ? sp.paquetes[sp.paquetes.length - 1].vence : null;
            var tituloPlan = sp.sinTope ? 'Plan del ciclo (sin tope)' : 'Plan del ciclo (tope US$' + sp.topeUSD + ')';
            html += '<div class="tit">' + tituloPlan + '</div><table>' +
              '<tr><td>Consumido</td><td><b>' + sp.porcentaje + '%</b>' + (sp.sinTope ? ' · sin tope' : sp.bloqueado ? ' · <b style="color:var(--err)">bloqueado</b>' : '') + '</td></tr>' +
              '<tr><td>Se renueva</td><td>' + fechaMx(new Date(sp.renueva)) + '</td></tr>' +
              (sp.paquetes && sp.paquetes.length ? '<tr><td>Paquetes activos</td><td>' + sp.paquetes.length + ' (vence ' + fechaMx(new Date(venceP)) + ')</td></tr>' : '') +
              '</table>';
          }
          if (d.meses && d.meses.length) {
            var actual = mesDe(new Date());
            html += '<div class="tit">Uso por mes</div><table class="meses"><tr><th>Mes</th><th>Tokens</th><th>Costo</th></tr>' +
              d.meses.slice(0, 12).map(function (x) {
                return '<tr' + (x.mes === actual ? ' class="actual"' : '') + ' title="' + x.llamadas + ' usos de IA"><td>' + nombreMes(x.mes) + (x.mes === actual ? ' (en curso)' : '') + '</td><td>' + x.tokens.toLocaleString('es-MX') + '</td><td>' + usdCorto(x.usd) + '</td></tr>';
              }).join('') + '</table>';
            var cerrados = d.meses.filter(function (x) { return x.mes !== actual; });
            if (cerrados.length) {
              var prom = cerrados.reduce(function (a, x) { return a + x.usd; }, 0) / cerrados.length;
              html += '<table><tr><td>Promedio por mes cerrado</td><td>' + usd(prom) + '</td></tr></table>';
            }
          }
          if (d.desglose && d.desglose.length) {
            html += '<div class="tit">Costo por Jefe (últimos usos)</div>';
            html += '<table>' + d.desglose.map(function (x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + usdCorto(x[1]) + '</td></tr>'; }).join('') + '</table>';
          }
          html += '<div class="nota">Estimado con la tarifa de Claude Sonnet 4.6 por millón de tokens: entrada $' + USD_ENTRADA + ', salida $' + USD_SALIDA + ', caché $' + USD_CACHE_ESCRITURA + ' al guardar y $' + USD_CACHE_LECTURA.toFixed(2) + ' al leer. Los meses se cuentan en hora de México. Antes del resumen mensual solo se conservaban los últimos 500 usos, así que los meses más antiguos de los hubs muy activos pueden salir incompletos.</div>';
          return html;
        }
      
        // Abre o cierra los botones de una tarjeta (un solo hub abierto a la vez).
        function alternar(slug) {
          var h = hubDe(slug), card = grid.querySelector('.card[data-slug="' + slug + '"]');
          if (!h || !card) return;
          var panel = root.getElementById('det-' + slug), abierto = !panel.hidden;
          grid.querySelectorAll('.card.abierta').forEach(function (c) { if (c !== card) cerrarCard(c); });
          if (abierto) return cerrarCard(card);
          panel.innerHTML = panelHtml(h, DATOS[slug]);
          panel.hidden = false;
          card.classList.add('abierta');
          card.querySelectorAll('[data-logo]').forEach(function (x) { x.setAttribute('aria-expanded', 'true'); });
        }
        function cerrarCard(card) {
          card.classList.remove('abierta');
          var p = card.querySelector('.panel'); if (p) p.hidden = true;
          card.querySelectorAll('[data-logo]').forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        }
      
        async function guardarTope(slug) {
          var h = hubDe(slug), box = document.querySelector('[data-tope="' + slug + '"]');
          if (!h || !box) return;
          var sin = box.querySelector('.sinin').checked, n = Math.round(parseFloat(box.querySelector('.topein').value));
          if (!sin && !(n >= 1 && n <= 10000)) return aviso('El tope debe ser de 1 a 10,000 dólares.', 'err');
          try {
            var reg = await leerRegistro();
            reg.topes = reg.topes || {};
            reg.topes[slug] = sin ? 'sin' : n;
            await store.set('hubs:registro', JSON.stringify(reg));
          } catch (e) {
            return aviso(e && e.status === 401 ? 'Token incorrecto. Intenta de nuevo.' : 'No se pudo guardar el tope.', 'err');
          }
          aviso('Tope de ' + h.nombre + ' guardado ✓ — ' + (sin ? 'sin tope.' : 'US$' + n + ' por ciclo.'), 'ok');
          DATOS[slug] = await datosDe(h);
          var panel = root.getElementById('det-' + slug);
          if (!panel.hidden) panel.innerHTML = panelHtml(h, DATOS[slug]);
        }
      
        // Respaldo: descarga todo lo guardado del hub (API respaldo-hub, con el token maestro).
        async function respaldar(slug) {
          var t = token();
          if (!t) { t = (window.prompt('Token de acceso:') || '').trim(); if (!t) return; }
          var b = grid.querySelector('[data-respaldo="' + slug + '"]');
          if (b) b.disabled = true;
          try {
            var r = await fetch(API + '/api/storage/respaldo-hub?cliente=' + encodeURIComponent(slug), { headers: { 'X-Storage-Token': t }, cache: 'no-store' });
            if (r.status === 401) { aviso('Token incorrecto.', 'err'); return; }
            var d = await r.json().catch(function () { return {}; });
            if (!r.ok) { aviso(d.error || 'No se pudo hacer el respaldo.', 'err'); return; }
            var blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'respaldo-' + slug + '-' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
            aviso('Respaldo de ' + slug + ' descargado (' + d.total + ' datos) ✓', 'ok');
          } catch (e) { aviso('Error de conexión.', 'err'); }
          finally { if (b) b.disabled = false; }
        }
      
        async function pintar() {
          var reg = await leerRegistro();
          // Los hubs nuevos entran con la identidad nueva: buscador + widgets (/<hub>/buscar).
          HUBS = BASE.concat(reg.hubs.filter(function (h) { return !BASE.some(function (b) { return b.slug === h.slug; }); }).map(function (h) {
            return { slug: h.slug, nombre: h.nombre, color: h.color || '#B8F725', home: '/' + h.slug + '/buscar', adn: '/' + h.slug + '/adn', jefes: h.jefes, creado: h.creado };
          }));
          HUBS = HUBS.map(function (h) { return Object.assign({}, h, { home: ORIGEN + h.home, adn: ORIGEN + h.adn }); });
          var datos = await Promise.all(HUBS.map(datosDe));
          HUBS.forEach(function (h, i) { DATOS[h.slug] = datos[i]; });
          grid.innerHTML = HUBS.map(function (h) { return tarjeta(h, DATOS[h.slug]); }).join('') +
            '<article class="card nuevo" id="nuevo" role="button" tabindex="0"><div class="mas">+</div><div class="nom" style="color:inherit">Crear nuevo hub</div><div class="ruta">Un cliente, su propio hub</div></article>';
          root.getElementById('nuevo').onclick = abrirModal;
          root.getElementById('nuevo').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirModal(); } };
        }
      
        // Un solo manejador para toda la rejilla (las tarjetas se vuelven a pintar).
        grid.addEventListener('click', function (e) {
          var logo = e.target.closest('[data-logo]');
          if (logo) {
            // Espera un momento: si llega el segundo clic es doble clic (abre el hub), no se abre ni cierra nada.
            clearTimeout(clickT);
            var s = logo.getAttribute('data-logo');
            clickT = setTimeout(function () { alternar(s); }, 240);
            return;
          }
          var b = e.target.closest('[data-link],[data-acceso],[data-respaldo],[data-guardar]');
          if (!b) return;
          if (b.hasAttribute('data-guardar')) return guardarTope(b.getAttribute('data-guardar'));
          if (b.hasAttribute('data-respaldo')) return respaldar(b.getAttribute('data-respaldo'));
          if (b.hasAttribute('data-acceso')) {
            var ha = hubDe(b.getAttribute('data-acceso'));
            return (async function () {
              var l = ha ? await linkAcceso(ha) : '';
              if (l) { await copiar(l); aviso('Link de acceso copiado ✓ — mándaselo a tu cliente: al abrirlo una vez, ese dispositivo guarda sin pedir clave', 'ok'); }
            })();
          }
          var slug = b.getAttribute('data-link');
          return (async function () {
            var l = await linkPreRegistro(slug);
            if (l) { await copiar(l); aviso('Link de pre-registro copiado ✓ — mándaselo a tu cliente', 'ok'); }
          })();
        });
        grid.addEventListener('dblclick', function (e) {
          var logo = e.target.closest('[data-logo]');
          if (!logo) return;
          clearTimeout(clickT);
          var h = hubDe(logo.getAttribute('data-logo'));
          if (h) window.open(h.home, '_blank', 'noopener');
        });
        grid.addEventListener('keydown', function (e) {
          var logo = e.target.closest && e.target.closest('[data-logo]');
          if (logo && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alternar(logo.getAttribute('data-logo')); }
        });
        grid.addEventListener('change', function (e) {
          if (!e.target.classList || !e.target.classList.contains('sinin')) return;
          var input = e.target.closest('.tope').querySelector('.topein');
          input.disabled = e.target.checked;
        });
      
        function cerrar() { velo.classList.remove('on'); modal.innerHTML = ''; }
        velo.addEventListener('click', function (e) { if (e.target === velo) cerrar(); });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(); });
      
        function abrirModal() {
          modal.innerHTML = '<h2>Crear nuevo hub</h2><p class="d">Cada hub guarda su información por separado. Después de crearlo le mandas su link para que llene su ADN.</p>' +
            '<div class="f"><label for="n-nombre">Nombre del cliente o negocio</label><input type="text" id="n-nombre" placeholder="Ej. Arqivan" autocomplete="off"></div>' +
            '<div class="f"><label for="n-slug">Dirección del hub <small>(minúsculas, sin espacios)</small></label><div class="slugrow"><span>agentes.jefeshub.com/</span><input type="text" id="n-slug" placeholder="arqivan" autocomplete="off"></div></div>' +
            '<div class="f"><label>Color de su hub</label><div class="color"><input type="color" id="n-color" value="#B8F725"><span style="color:var(--dim);font-size:13px">Se usa en sus botones y brillos.</span></div></div>' +
            '<div class="f"><label>Jefes que tendrá activos</label><div class="jefes" id="n-jefes">' +
            JEFES.map(function (j) { return '<label><input type="checkbox" value="' + j[0] + '" checked> ' + esc(j[1]) + '</label>'; }).join('') + '</div></div>' +
            '<div class="msg" id="n-msg"></div>' +
            '<div class="mact"><button class="btn sec" id="n-cancel" type="button">Cancelar</button><button class="btn" id="n-ok" type="button">Crear hub</button></div>';
          velo.classList.add('on');
          var nom = root.getElementById('n-nombre'), sl = root.getElementById('n-slug'), tocado = false;
          nom.addEventListener('input', function () { if (!tocado) sl.value = slugDe(nom.value); });
          sl.addEventListener('input', function () { tocado = true; sl.value = slugDe(sl.value); });
          root.getElementById('n-cancel').onclick = cerrar;
          root.getElementById('n-ok').onclick = crear;
          nom.focus();
        }
      
        async function crear() {
          var nm = root.getElementById('n-msg'), btn = root.getElementById('n-ok');
          function err(t) { nm.textContent = t; nm.className = 'msg err'; }
          var nombre = root.getElementById('n-nombre').value.trim(), slug = slugDe(root.getElementById('n-slug').value);
          var color = root.getElementById('n-color').value.toUpperCase();
          var jefes = Array.prototype.map.call(root.querySelectorAll('#n-jefes input:checked'), function (i) { return i.value; });
          if (!nombre) return err('Escribe el nombre del cliente.');
          if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) return err('La dirección debe tener de 2 a 40 letras minúsculas, números o guiones.');
          if (RESERVADOS.indexOf(slug) >= 0 || /^(jefe|consultor)-/.test(slug)) return err('Esa dirección está reservada. Elige otra.');
          if (!jefes.length) return err('Elige al menos un Jefe.');
          btn.disabled = true; nm.textContent = 'Creando…'; nm.className = 'msg';
          try {
            var reg = await leerRegistro();
            if (reg.hubs.some(function (h) { return h.slug === slug; })) { btn.disabled = false; return err('Ya existe un hub con esa dirección.'); }
            reg.hubs.push({ slug: slug, nombre: nombre, color: color, jefes: jefes, creado: new Date().toISOString() });
            await store.set('hubs:registro', JSON.stringify(reg));
          } catch (e) {
            btn.disabled = false;
            return err(e && e.status === 401 ? 'Token incorrecto. Intenta de nuevo.' : 'No se pudo crear el hub. Intenta de nuevo.');
          }
          var link = await linkPreRegistro(slug);
          var base = ORIGEN;
          var hubUrl = base + '/' + slug + '/buscar';
          modal.innerHTML = '<div class="res"><h2>✅ ' + esc(nombre) + ' ya tiene su hub</h2><p class="d">Esto es lo que sigue: mándale el link de pre-registro para que llene su ADN. El hub se lo das tú cuando quieras.</p>' +
            '<div class="lk"><b>Link de pre-registro (para el cliente)</b><div class="row"><span>' + esc(link || 'No se pudo generar ahora; usa el botón 🔗 Link de su tarjeta.') + '</span>' +
            (link ? '<button class="btn sec" data-c="' + esc(link) + '">Copiar</button>' : '') + '</div></div>' +
            '<div class="lk"><b>Su hub</b><div class="row"><span>' + esc(hubUrl) + '</span><button class="btn sec" data-c="' + esc(hubUrl) + '">Copiar</button></div></div>' +
            '<div class="lk"><b>Su ADN</b><div class="row"><span>' + esc(base + '/' + slug + '/adn') + '</span><button class="btn sec" data-c="' + esc(base + '/' + slug + '/adn') + '">Copiar</button></div></div>' +
            '<div class="mact"><button class="btn" id="n-fin" type="button">Listo</button></div></div>';
          modal.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = async function () { await copiar(b.dataset.c); b.textContent = 'Copiado ✓'; }; });
          root.getElementById('n-fin').onclick = function () { cerrar(); pintar(); };
        }
      
        pintar();
      })();
      
    })(root, store);
  };
})();
