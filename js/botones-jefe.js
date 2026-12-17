/* Botones iguales en la ventana del post de los Jefes de Contenido, Anuncios y Diseño con IA:
   - Todos redonditos (como «Publicar») y los lima con una sombrita abajo que se hunde al presionarlos.
     «Cancelar» se queda sin cuadro: no debe llamar la atención.
   - Los botones de generar con IA (los que empiezan con ✨) llevan el robotcito base de la plataforma en lugar de las
     estrellitas (img/favicon-robot-negro.png), el mismo en todos los Jefes.
     En todo el hub: todo botón de generar con IA va en lima, con el robotcito negro y termina en «con IA».
   Lo carga js/jefes-nav.js en todos los Jefes (no hace falta agregarlo a mano). */
(function () {
  'use strict';
  if (window.__botonesJefe) return;
  window.__botonesJefe = true;

  var ROBOT = '/img/favicon-robot-negro.png';

  // Ventanas de post de cada Jefe: Contenido (.ed-overlay), Anuncios (.pm-overlay) y Diseño (.px-modal).
  var V = ['.ed-overlay', '.pm-overlay', '.px-modal'];
  function en(sel) { return V.map(function (v) { return sel.split(',').map(function (s) { return v + ' ' + s.trim(); }).join(','); }).join(','); }
  var LIMA = '.btn-solid,.ed-pub-btn,.ed-copy-btn,.btn-pill';
  var css =
    en('.btn,.btn-outline,.btn-solid,.ed-pub-btn,.ed-copy-btn,.btn-pill') + '{border-radius:999px}' +
    en(LIMA) + '{box-shadow:0 3px 0 #8FAE00;transition:transform .08s,box-shadow .08s,filter .15s}' +
    en(LIMA.split(',').map(function (s) { return s + ':active'; }).join(',')) + '{transform:translateY(2px);box-shadow:0 1px 0 #8FAE00}' +
    en(LIMA.split(',').map(function (s) { return s + ':disabled'; }).join(',')) + '{box-shadow:none;transform:none}' +
    en('.btn-outline') + '{box-shadow:0 2px 0 #E4E6DB}' +
    en('.ed-cancel') + '{background:transparent;box-shadow:none}' +
    '.bj-ia{background:#C9F507!important;color:#0F0E0C!important;border-color:#C9F507!important;border-radius:999px!important;box-shadow:0 3px 0 #8FAE00;transition:transform .08s,box-shadow .08s}' +
    '.bj-ia:active{transform:translateY(2px);box-shadow:0 1px 0 #8FAE00}' +
    '.bj-ia:disabled{box-shadow:none;transform:none}' +
    '.bj-ico{width:1.4em;height:1.4em;object-fit:contain;vertical-align:-.32em;margin-right:.3em;display:inline-block;mix-blend-mode:multiply}';
  var st = document.createElement('style');
  st.id = 'botones-jefe-css';
  st.textContent = css;
  document.head.appendChild(st);

  // Botón de generar con IA: el que empieza con ✨, o dice «Generar…» o «Hacer prompt» (con o sin emoji al inicio). Queda marcado con .bj-ia para siempre, así
  // aunque su texto cambie (⏳ Creando… → Crear de nuevo) se le vuelve a poner el robotcito y el «con IA» del final.
  var ES_IA = /^\s*(✨|(\p{Extended_Pictographic}️?\s*)?(Hacer prompt|Generar)\b)/u;
  function primerTexto(btn) {
    var w = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, null), t;
    while ((t = w.nextNode()) && !t.nodeValue.trim()) { /* salta espacios */ }
    return t;
  }
  function ultimoTexto(btn) {
    var w = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, null), t, u = null;
    while ((t = w.nextNode())) if (t.nodeValue.trim()) u = t;
    return u;
  }
  function arreglar(btn) {
    if (btn.__bj) return;
    var t = primerTexto(btn);
    var marcado = btn.classList.contains('bj-ia');
    if (!marcado && !(t && ES_IA.test(t.nodeValue))) return;
    btn.__bj = true;
    btn.classList.add('bj-ia');
    // Si el robotcito ya está dentro del botón, el botón está trabajando: el robot dice «…» y no debe quitar el icono.
    var cargando = !btn.querySelector('.jnp') && /⏳|…|\.\.\./.test(btn.textContent);
    if (t) t.nodeValue = t.nodeValue.replace(/^\s*\p{Extended_Pictographic}️?\s*/u, '');
    var img = btn.querySelector('.bj-ico');
    if (cargando) { if (img) img.remove(); return; }
    if (!img && t) {
      img = document.createElement('img');
      img.className = 'bj-ico'; img.src = ROBOT; img.alt = ''; img.setAttribute('aria-hidden', 'true');
      t.parentNode.insertBefore(img, t);
    }
    var txt = btn.textContent.trim();
    if (txt && !/\bIA\b/.test(txt)) { var u = ultimoTexto(btn); if (u) u.nodeValue = u.nodeValue.replace(/\s*$/, ' con IA'); }
  }
  // ── Duración del video: la lista «Segundos» se cambia por una barrita (reloj, bolita lima con el número y el máximo al final).
  // La lista sigue ahí escondida: la barrita le pone el valor, así el resto del código no cambia.
  var SEL_SEG = 'select.ed-vid-seg, select[data-vid-seg], select[data-amia-seg]';
  var RELOJ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3.5 2"/></svg>';
  function cssSeg() {
    if (document.getElementById('bj-seg-css')) return;
    var st = document.createElement('style'); st.id = 'bj-seg-css';
    st.textContent =
      '.bj-seg{display:flex;align-items:center;gap:12px;flex:1 1 100%;width:100%;order:-1;margin:4px 0 8px;font-family:Barlow,sans-serif}' +
      '.bj-seg-ic{width:30px;height:30px;flex:0 0 30px;color:#0F0E0C}.bj-seg-ic svg{width:100%;height:100%}' +
      '.bj-seg-pista{position:relative;flex:1;height:46px;display:flex;align-items:center}' +
      '.bj-seg-barra{position:absolute;left:0;right:0;height:16px;border-radius:999px;background:#0F0E0C}' +
      '.bj-seg-lleno{position:absolute;left:0;height:16px;border-radius:999px;background:#A4B41C}' +
      '.bj-seg-bola{position:absolute;top:50%;width:44px;height:44px;margin-left:-22px;transform:translateY(-50%);border-radius:50%;background:#C9F507;color:#0F0E0C;font:800 17px "Inter Tight",sans-serif;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.25);pointer-events:none}' +
      '.bj-seg-bola small{font:700 11px Barlow,sans-serif;margin-left:1px}' +
      '.bj-seg-max{flex:0 0 auto;min-width:40px;height:40px;border-radius:50%;background:#E4E6DB;color:#5D6055;font:700 13px Barlow,sans-serif;display:flex;align-items:center;justify-content:center}' +
      '.bj-seg input[type=range]{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}' +
      '.bj-seg:focus-within .bj-seg-bola{outline:3px solid #0F0E0C;outline-offset:2px}';
    document.head.appendChild(st);
  }
  function barraSegundos(sel) {
    if (sel.__bjSeg || !sel.options.length) return;
    sel.__bjSeg = true; cssSeg();
    var vals = Array.prototype.map.call(sel.options, function (o) { return o.value; });
    var caja = document.createElement('div'); caja.className = 'bj-seg';
    caja.innerHTML = '<span class="bj-seg-ic">' + RELOJ + '</span><span class="bj-seg-pista"><span class="bj-seg-barra"></span><span class="bj-seg-lleno"></span><span class="bj-seg-bola"></span>' +
      '<input type="range" min="0" max="' + (vals.length - 1) + '" step="1" aria-label="Duración del video en segundos"></span><span class="bj-seg-max" aria-hidden="true"></span>';
    var r = caja.querySelector('input'), bola = caja.querySelector('.bj-seg-bola'), lleno = caja.querySelector('.bj-seg-lleno');
    caja.querySelector('.bj-seg-max').textContent = parseInt(vals[vals.length - 1], 10) || vals[vals.length - 1];
    function pintar() {
      var i = Math.max(0, vals.indexOf(sel.value)); r.value = i;
      var pct = vals.length > 1 ? i / (vals.length - 1) : 0;
      // la bolita no se sale de la barra: va de 22 px a (ancho − 22 px)
      bola.style.left = 'calc(22px + (100% - 44px) * ' + pct + ')';
      lleno.style.width = 'calc(22px + (100% - 44px) * ' + pct + ')';
      var n = parseInt(sel.value, 10);
      bola.innerHTML = (isNaN(n) ? sel.value : n) + '<small>s</small>';
      r.setAttribute('aria-valuetext', (isNaN(n) ? sel.value : n) + ' segundos');
    }
    r.addEventListener('input', function () { sel.value = vals[+r.value]; pintar(); sel.dispatchEvent(new Event('change', { bubbles: true })); });
    sel.addEventListener('change', pintar);
    // Se esconde la lista (y su etiqueta, si la envuelve o la nombra) y la barrita queda en su lugar.
    var lab = sel.closest('label') || (sel.id && document.querySelector('label[for="' + sel.id + '"]'));
    var ancla = sel.closest('label') || sel;
    ancla.parentNode.insertBefore(caja, ancla.nextSibling);
    // Si la fila es flex, que se acomode en dos renglones: la barrita arriba y los botones abajo.
    var fila = ancla.parentNode; if (/flex/.test(getComputedStyle(fila).display)) fila.style.flexWrap = 'wrap';
    sel.hidden = true; sel.style.display = 'none';
    if (lab) { lab.style.display = 'none'; }
    pintar();
  }
  function revisar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    if (raiz.matches && raiz.matches('button')) arreglar(raiz);
    raiz.querySelectorAll('button').forEach(arreglar);
    if (raiz.matches && raiz.matches(SEL_SEG)) barraSegundos(raiz);
    raiz.querySelectorAll(SEL_SEG).forEach(barraSegundos);
  }
  // El texto de un botón puede cambiar (⏳ Creando… → ✨ Crear de nuevo): se vuelve a revisar.
  var pend = false, cola = [];
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'childList') { m.addedNodes.forEach(function (n) { cola.push(n.nodeType === 1 ? n : n.parentElement); }); var b = m.target.closest && m.target.closest('button'); if (b) { b.__bj = false; cola.push(b); } }
      else if (m.type === 'characterData' && m.target.parentElement) { var bt = m.target.parentElement.closest('button'); if (bt) { bt.__bj = false; cola.push(bt); } }
    });
    if (pend) return; pend = true;
    requestAnimationFrame(function () { pend = false; var c = cola; cola = []; c.forEach(revisar); });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { revisar(document.body); });
  else revisar(document.body);
})();
