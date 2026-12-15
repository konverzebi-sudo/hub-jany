/* @ en el chat de un Jefe: llamar a otro Jefe, o a un producto o campaña de temporada (los de la pastilla de arriba).
   Uso: window.JHArroba.montar({ input: textareaEl, jefes: [{id,nombre,sub}], excluir: 'jefe-financiero' })
   Devuelve { menciones(texto) } para mandar al servidor en `menciones`. Los productos y campañas salen de window.__foco
   (js/jefes-foco.js). El servidor valida todo (api/_lib/enfoque.js: leerEnfoque); aquí solo se arma la lista. */
(function () {
  var JEFES = [
    { id: 'jefe-366', nombre: 'Jefe 366', sub: 'Jefe · su oferta, cliente y comunicación completos' },
    { id: 'jefe-temporada', nombre: 'Jefe de Temporada', sub: 'Jefe · todas tus campañas' },
    { id: 'jefe-contenido', nombre: 'Jefe de Contenido', sub: 'Jefe · tu contenido guardado' },
    { id: 'jefe-anuncios', nombre: 'Jefe de Anuncios', sub: 'Jefe · tus anuncios y estructura' },
    { id: 'jefe-financiero', nombre: 'Jefe de Finanzas', sub: 'Jefe · tus números y calculadora' },
    { id: 'jefe-radar', nombre: 'Jefe del Faro', sub: 'Jefe · tus referentes y lecturas del mercado' },
    { id: 'jefe-whatsapp', nombre: 'WhatsApp y Ventas', sub: 'Jefe · guiones y conversaciones guardadas' },
  ];
  function sinAc(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }

  function montar(cfg) {
    var input = cfg.input; if (!input) return null;
    if (input.__arroba) return input.__arroba;
    var jefes = (cfg.jefes || JEFES).filter(function (j) { return j.id !== cfg.excluir; });
    var menciones = [], sug = [], activa = -1;
    var caja = document.createElement('div');
    caja.setAttribute('role', 'listbox'); caja.setAttribute('aria-label', 'Etiquetar con @'); caja.hidden = true;
    caja.style.cssText = 'position:absolute;left:0;right:0;bottom:calc(100% + 8px);z-index:70;background:#fff;border:1px solid #E2E2E2;border-radius:16px;box-shadow:0 12px 30px rgba(0,0,0,.16);padding:6px;max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:2px;';
    var anclaEl = input.closest('.hero-search') || input.parentElement;
    var padre = anclaEl.parentElement || anclaEl;
    if (getComputedStyle(padre).position === 'static') padre.style.position = 'relative';
    padre.appendChild(caja);

    function consulta() {
      var m = input.value.slice(0, input.selectionStart).match(/(^|\s)@([^\s@]*)$/);
      return m ? m[2] : null;
    }
    function opciones(q) {
      var n = sinAc(q).trim();
      var ok = function (t) { return !n || sinAc(t).indexOf(n) !== -1; };
      var foco = window.__foco, prods = [], camps = [];
      if (foco && foco.lista) foco.lista().forEach(function (p) { if (p && p.nombre && ok(p.nombre)) prods.push({ tipo: 'producto', id: p.id, nombre: String(p.nombre).trim(), sub: 'Producto o servicio del 366' }); });
      if (foco && foco.campanasTodas) foco.campanasTodas().forEach(function (c) { if (c && c.nombre && ok(c.nombre)) camps.push({ tipo: 'campana', id: c.id, nombre: String(c.nombre).trim(), sub: 'Campaña de temporada' }); });
      var js = jefes.filter(function (j) { return ok(j.nombre); }).map(function (j) { return { tipo: 'jefe', id: j.id, nombre: j.nombre, sub: j.sub }; });
      return prods.slice(0, 3).concat(camps.slice(0, 2), js.slice(0, 4));
    }
    function cerrar() { caja.hidden = true; caja.innerHTML = ''; sug = []; activa = -1; }
    function pintar() {
      var q = consulta(); if (q == null) { cerrar(); return; }
      sug = opciones(q); activa = -1;
      if (!sug.length) { cerrar(); return; }
      caja.innerHTML = sug.map(function (o) {
        var ic = o.tipo === 'campana' ? '🗓️ ' : o.tipo === 'jefe' ? '🧑‍💼 ' : '📦 ';
        return '<button type="button" role="option" style="display:flex;flex-direction:column;align-items:flex-start;text-align:left;border:none;background:none;padding:9px 12px;border-radius:10px;cursor:pointer;font-size:15px;color:#1A1A1A;font-family:inherit;"><span>' + ic + esc(o.nombre) + '</span><small style="font-size:12px;color:#5F5F5F;">' + esc(o.sub) + '</small></button>';
      }).join('');
      Array.prototype.forEach.call(caja.querySelectorAll('button'), function (b, i) {
        b.addEventListener('mousedown', function (e) { e.preventDefault(); elegir(sug[i]); });
      });
      caja.hidden = false;
    }
    function mover(paso) {
      var items = caja.querySelectorAll('button'); if (!items.length) return;
      var n = items.length;
      activa = activa < 0 ? (paso > 0 ? 0 : n - 1) : (activa + paso + n) % n;
      Array.prototype.forEach.call(items, function (b, i) { b.style.background = i === activa ? '#F1FFC2' : 'none'; });
    }
    function elegir(o) {
      var q = consulta(); if (q == null || !o) return;
      var pos = input.selectionStart, inicio = pos - q.length - 1;
      input.value = input.value.slice(0, inicio) + '@' + o.nombre + ' ' + input.value.slice(pos);
      var nueva = inicio + o.nombre.length + 2;
      try { input.setSelectionRange(nueva, nueva); } catch (e) {}
      if (!menciones.some(function (x) { return x.id === o.id && x.tipo === o.tipo; })) menciones.push({ tipo: o.tipo, id: o.id, nombre: o.nombre });
      cerrar();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    }
    input.addEventListener('input', pintar);
    input.addEventListener('blur', function () { setTimeout(cerrar, 150); });
    // Con el menú abierto, flechas, Enter y Esc son del menú y no de la caja ni de sus sugerencias.
    input.addEventListener('keydown', function (e) {
      if (caja.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); mover(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); mover(-1); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); elegir(sug[activa >= 0 ? activa : 0]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); }
    }, true);

    var api = {
      // Solo las etiquetas que siguen escritas en el texto que se manda.
      menciones: function (texto) {
        return menciones.filter(function (m) { return (texto || '').indexOf('@' + m.nombre) !== -1; }).map(function (m) { return { tipo: m.tipo, id: m.id, nombre: m.nombre }; });
      },
    };
    input.__arroba = api;
    return api;
  }
  window.JHArroba = { montar: montar, JEFES: JEFES };
})();
