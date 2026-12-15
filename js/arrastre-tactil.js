/* Arrastrar con el dedo (celular y tablet).
 * Los tableros de los Jefes usan el arrastre normal de la compu (draggable="true" + dragstart/dragover/drop),
 * que en el celular no funciona. Este archivo lo traduce: dejas el dedo quieto un momento sobre la tarjeta
 * (~0.35 s), vibra, y ya la puedes llevar a otra etapa, a un día del calendario o al bote de basura.
 * Si mueves el dedo antes, es scroll normal. No cambia nada en la compu.
 * Se carga con <script src="/js/arrastre-tactil.js"></script> y funciona solo con cualquier draggable="true". */
(function () {
  if (window.__arrastreTactil) return;
  window.__arrastreTactil = true;
  if (!('ontouchstart' in window) && !(navigator.maxTouchPoints > 0)) return;

  var ESPERA = 350, TOLERANCIA = 10, ORILLA = 70;
  var ultimoToque = 0;
  var st = null; // { src, x0, y0, timer, activo, fantasma, dt, sobre, dx, dy, x, y, scrollTimer }

  var css = document.createElement('style');
  css.textContent = '[draggable="true"]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}' +
    '.at-fantasma{position:fixed;left:0;top:0;z-index:99999;pointer-events:none;opacity:.88;transform-origin:center;' +
    'box-shadow:0 14px 34px rgba(0,0,0,.28);border-radius:12px;transition:none}' +
    '.at-origen{opacity:.35}';
  document.head.appendChild(css);

  // Imita el dataTransfer de la compu: lo que la tarjeta guarda al empezar se lee al soltar.
  function nuevoDT() {
    var datos = {};
    return {
      dropEffect: 'move', effectAllowed: 'all', files: [], items: [],
      get types() { return Object.keys(datos); },
      setData: function (t, v) { datos[t] = String(v); },
      getData: function (t) { return datos[t] || ''; },
      clearData: function (t) { if (t) delete datos[t]; else datos = {}; },
      setDragImage: function () {}
    };
  }

  function lanzar(tipo, el, x, y, rel) {
    if (!el) return true;
    var ev;
    try { ev = new MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, relatedTarget: rel || null }); }
    catch (e) { ev = document.createEvent('MouseEvent'); ev.initMouseEvent(tipo, true, true, window, 0, 0, 0, x, y, false, false, false, false, 0, rel || null); }
    Object.defineProperty(ev, 'dataTransfer', { value: st.dt });
    return el.dispatchEvent(ev);
  }

  function debajo(x, y) {
    var el = document.elementFromPoint(x, y);
    return el && el.nodeType === 1 ? el : null;
  }

  function moverFantasma() {
    if (st.fantasma) st.fantasma.style.transform = 'translate(' + (st.x - st.dx) + 'px,' + (st.y - st.dy) + 'px) scale(1.03)';
  }

  // Cerca de la orilla de arriba o de abajo, la página se va moviendo sola para alcanzar otras etapas.
  function scrollOrilla() {
    if (!st || !st.activo) return;
    var h = window.innerHeight, v = 0;
    if (st.y < ORILLA) v = -Math.ceil((ORILLA - st.y) / 4);
    else if (st.y > h - ORILLA) v = Math.ceil((st.y - (h - ORILLA)) / 4);
    if (v) { window.scrollBy(0, v); pasar(); }
    st.scrollTimer = requestAnimationFrame(scrollOrilla);
  }

  function empezar() {
    if (!st) return;
    var r = st.src.getBoundingClientRect();
    st.activo = true;
    st.dt = nuevoDT();
    st.dx = st.x0 - r.left; st.dy = st.y0 - r.top;
    st.x = st.x0; st.y = st.y0;
    var ok = lanzar('dragstart', st.src, st.x0, st.y0);
    if (!ok) { limpiar(); return; }
    var f = st.src.cloneNode(true);
    f.classList.add('at-fantasma');
    f.removeAttribute('id');
    f.style.width = r.width + 'px'; f.style.height = r.height + 'px'; f.style.margin = '0';
    document.body.appendChild(f);
    st.fantasma = f;
    st.src.classList.add('at-origen');
    moverFantasma();
    if (navigator.vibrate) try { navigator.vibrate(18); } catch (e) {}
    st.scrollTimer = requestAnimationFrame(scrollOrilla);
  }

  function pasar() {
    var el = debajo(st.x, st.y);
    if (el !== st.sobre) {
      if (st.sobre) lanzar('dragleave', st.sobre, st.x, st.y, el);
      if (el) lanzar('dragenter', el, st.x, st.y, st.sobre);
      st.sobre = el;
    }
    if (el) st.aceptado = !lanzar('dragover', el, st.x, st.y); // preventDefault en dragover = ahí sí se puede soltar
    else st.aceptado = false;
  }

  function limpiar() {
    if (!st) return;
    clearTimeout(st.timer);
    if (st.scrollTimer) cancelAnimationFrame(st.scrollTimer);
    if (st.fantasma) st.fantasma.remove();
    if (st.src) st.src.classList.remove('at-origen');
    st = null;
  }

  document.addEventListener('touchstart', function (e) {
    ultimoToque = Date.now();
    if (st || e.touches.length !== 1) return;
    var t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (!t || t.closest('input,textarea,select,button,a,[contenteditable="true"]')) return;
    var src = t.closest('[draggable="true"]');
    if (!src) return;
    var p = e.touches[0];
    st = { src: src, x0: p.clientX, y0: p.clientY, activo: false };
    st.timer = setTimeout(empezar, ESPERA);
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    if (!st) return;
    var p = e.touches[0];
    if (!st.activo) {
      if (Math.abs(p.clientX - st.x0) > TOLERANCIA || Math.abs(p.clientY - st.y0) > TOLERANCIA) limpiar(); // era scroll
      return;
    }
    e.preventDefault(); // mientras arrastras, la página no se mueve con el dedo
    st.x = p.clientX; st.y = p.clientY;
    moverFantasma();
    pasar();
  }, { passive: false });

  function terminar(e, cancelado) {
    if (!st) return;
    if (!st.activo) { limpiar(); return; }
    e.preventDefault(); // que no cuente como toque (no abre la tarjeta)
    var src = st.src;
    if (!cancelado && st.sobre && st.aceptado) lanzar('drop', st.sobre, st.x, st.y);
    else if (st.sobre) lanzar('dragleave', st.sobre, st.x, st.y);
    st.dt.dropEffect = cancelado ? 'none' : st.dt.dropEffect;
    lanzar('dragend', src, st.x, st.y);
    limpiar();
  }
  document.addEventListener('touchend', function (e) { terminar(e, false); }, { passive: false });
  document.addEventListener('touchcancel', function (e) { terminar(e, true); }, { passive: false });
  // Dejar el dedo quieto abre el menú del celular (copiar imagen, etc.): sobre una tarjeta arrastrable no.
  document.addEventListener('contextmenu', function (e) {
    var t = e.target.nodeType === 1 ? e.target : null;
    if (st || (Date.now() - ultimoToque < 1500 && t && t.closest('[draggable="true"]'))) e.preventDefault();
  });
})();
