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
    var cargando = /⏳|…|\.\.\./.test(btn.textContent);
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
  function revisar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    if (raiz.matches && raiz.matches('button')) arreglar(raiz);
    raiz.querySelectorAll('button').forEach(arreglar);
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
