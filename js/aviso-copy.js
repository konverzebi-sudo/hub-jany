/* Aviso verde al centro cuando piden un copy sin contarle al Jefe de qué trata el post.
   Lo usan el Jefe de Contenido, el Jefe de Anuncios y el Jefe de Diseño con IA.
   Uso: window.avisoCopyViral({ jefe: 'contenido'|'anuncios'|'produccion-video', tieneImagen: true|false, campo: <textarea a enfocar al cerrar> })
   Arriba sale el monito del Jefe que habla (su logo negro sobre el lima). */
(function () {
  'use strict';
  if (window.avisoCopyViral) return;

  var TEXTOS = {
    conImagen: 'Vi que ya subiste tu imagen. Escríbeme aquí más de tu idea y te armo un copy viral.',
    sinImagen: 'Estoy listo para hacerte tu siguiente copy viral. Escríbeme aquí más de qué quieres que trate y lo armamos.'
  };

  var JEFES = { contenido: 'Jefe de Contenido', anuncios: 'Jefe de Anuncios', 'produccion-video': 'Jefe de Diseño con IA' };

  function ponerEstilos() {
    if (document.getElementById('aviso-copy-css')) return;
    var s = document.createElement('style');
    s.id = 'aviso-copy-css';
    s.textContent =
      '.avc-fondo{position:fixed;inset:0;z-index:2147483000;background:rgba(15,14,12,.55);display:flex;align-items:center;justify-content:center;padding:24px;animation:avc-in .18s ease-out}' +
      '.avc-caja{background:#C9F507;color:#0F0E0C;border-radius:20px;max-width:440px;width:100%;padding:32px 28px 24px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:"Barlow",system-ui,sans-serif;animation:avc-sube .22s ease-out}' +
      '.avc-ico{font-size:42px;line-height:1;margin-bottom:12px}' +
      '.avc-jefe{display:block;width:84px;height:84px;object-fit:contain;margin:0 auto 12px;mix-blend-mode:multiply}' +
      '.avc-titulo{font-family:"Inter Tight",system-ui,sans-serif;font-weight:800;font-size:22px;line-height:1.2;margin:0 0 10px}' +
      '.avc-texto{font-size:17px;line-height:1.45;margin:0 0 22px;font-weight:500}' +
      '.avc-btn{font-family:"Barlow",system-ui,sans-serif;font-weight:700;font-size:16px;min-height:44px;padding:10px 24px;border:0;border-radius:12px;background:#0F0E0C;color:#fff;cursor:pointer;transition:transform .08s}' +
      '.avc-btn:active{transform:translateY(1px) scale(.98)}' +
      '.avc-btn:focus-visible{outline:3px solid #0F0E0C;outline-offset:3px}' +
      '@keyframes avc-in{from{opacity:0}to{opacity:1}}' +
      '@keyframes avc-sube{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion:reduce){.avc-fondo,.avc-caja{animation:none}}';
    document.head.appendChild(s);
  }

  window.avisoCopyViral = function (op) {
    op = op || {};
    ponerEstilos();
    var viejo = document.querySelector('.avc-fondo');
    if (viejo) viejo.remove();
    var fondo = document.createElement('div');
    fondo.className = 'avc-fondo';
    fondo.innerHTML =
      '<div class="avc-caja" role="dialog" aria-modal="true" aria-labelledby="avc-titulo" aria-describedby="avc-texto">' +
        (JEFES[op.jefe]
          ? '<img class="avc-jefe" src="/img/jefe-' + op.jefe + '-logo-negro.webp" alt="' + JEFES[op.jefe] + '">'
          : '<div class="avc-ico" aria-hidden="true">✨</div>') +
        '<h2 class="avc-titulo" id="avc-titulo">' + (op.tieneImagen ? '¡Ya tengo tu imagen!' : '¡Vamos por tu copy viral!') + '</h2>' +
        '<p class="avc-texto" id="avc-texto"></p>' +
        '<button type="button" class="avc-btn">Escribir mi idea</button>' +
      '</div>';
    fondo.querySelector('.avc-texto').textContent = op.tieneImagen ? TEXTOS.conImagen : TEXTOS.sinImagen;
    var antes = document.activeElement;
    function cerrar() {
      document.removeEventListener('keydown', teclas, true);
      fondo.remove();
      var c = op.campo;
      if (c && typeof c.focus === 'function') { c.focus(); if (c.scrollIntoView) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      else if (antes && antes.focus) antes.focus();
    }
    function teclas(e) {
      if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); cerrar(); }
      else if (e.key === 'Tab') { e.preventDefault(); fondo.querySelector('.avc-btn').focus(); }
    }
    fondo.addEventListener('click', function (e) { if (e.target === fondo) cerrar(); });
    fondo.querySelector('.avc-btn').addEventListener('click', cerrar);
    document.addEventListener('keydown', teclas, true);
    document.body.appendChild(fondo);
    fondo.querySelector('.avc-btn').focus();
  };
  window.avisoCopyViral.TEXTOS = TEXTOS;
})();
