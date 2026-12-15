// Dictado por voz gratis para las cajas de chat de los Jefes (.hero-search).
// Usa el reconocimiento de voz del propio navegador (Chrome, Edge, Safari): no pasa por el servidor del Hub, no
// cuesta nada y lo que llega al Jefe es el mismo texto de siempre. No envía solo: la persona revisa y manda.
// En un navegador sin reconocimiento de voz (p. ej. Firefox) no aparece el botón.
(function (global) {
  'use strict';

  // Une lo que ya estaba escrito con lo dictado (con un solo espacio de por medio).
  function unirTexto(base, dictado) {
    const b = String(base || ''), d = String(dictado || '').replace(/\s+/g, ' ').trim();
    if (!d) return b;
    if (!b) return d;
    return /\s$/.test(b) ? b + d : b + ' ' + d;
  }

  const ERRORES = {
    'not-allowed': 'Permite el micrófono en el navegador para poder dictar.',
    'service-not-allowed': 'Permite el micrófono en el navegador para poder dictar.',
    'audio-capture': 'No encontré un micrófono. Conéctalo y vuelve a intentar.',
    'network': 'El dictado necesita internet. Revisa tu conexión.',
  };

  const ESTILO = '.dictado-btn{flex:0 0 auto;width:40px;height:40px;border-radius:50%;border:1px solid var(--line,#E5E7EB);background:var(--surface,#fff);color:#444;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin-right:4px;transition:background .15s,color .15s,transform .15s;}'
    + '.dictado-btn:hover{transform:scale(1.06);}'
    + '.dictado-btn svg{width:20px;height:20px;display:block;}'
    + '.dictado-btn.escuchando{background:#E5484D;border-color:#E5484D;color:#fff;animation:dictadoLate 1.1s ease-in-out infinite;}'
    + '@keyframes dictadoLate{0%,100%{box-shadow:0 0 0 0 rgba(229,72,77,.45);}50%{box-shadow:0 0 0 8px rgba(229,72,77,0);}}'
    + '.dictado-aviso{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);background:#1A1A1A;color:#fff;font:600 13px/1.3 Barlow,sans-serif;padding:8px 12px;border-radius:10px;z-index:80;max-width:90%;text-align:center;}';
  const SVG_MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/></svg>';

  function avisar(barra, texto) {
    const prev = barra.querySelector('.dictado-aviso'); if (prev) prev.remove();
    if (getComputedStyle(barra).position === 'static') barra.style.position = 'relative';
    const a = document.createElement('div');
    a.className = 'dictado-aviso'; a.setAttribute('role', 'status'); a.textContent = texto;
    barra.appendChild(a);
    setTimeout(() => a.remove(), 4500);
  }

  function conectar(barra, Reconocimiento) {
    const caja = barra.querySelector('textarea');
    if (!caja || barra.dataset.dictado) return;
    barra.dataset.dictado = '1';
    const boton = document.createElement('button');
    boton.type = 'button'; boton.className = 'dictado-btn';
    boton.setAttribute('aria-label', 'Dictar con la voz'); boton.title = 'Dictar con la voz (gratis)';
    boton.innerHTML = SVG_MIC;
    const enviar = barra.querySelector('.hero-search-send');
    if (enviar) enviar.parentNode.insertBefore(boton, enviar); else barra.appendChild(boton);

    let rec = null, base = '', escuchando = false;
    const pintar = (v) => { escuchando = v; boton.classList.toggle('escuchando', v); boton.setAttribute('aria-pressed', v ? 'true' : 'false'); boton.title = v ? 'Detener el dictado' : 'Dictar con la voz (gratis)'; };
    const escribir = (dictado) => {
      caja.value = unirTexto(base, dictado);
      caja.dispatchEvent(new Event('input', { bubbles: true })); // para que el alto y los botones del chat se enteren
    };

    boton.addEventListener('click', (e) => {
      e.stopPropagation();
      if (escuchando && rec) { rec.stop(); return; }
      rec = new Reconocimiento();
      rec.lang = (document.documentElement.lang && document.documentElement.lang.length > 2) ? document.documentElement.lang : 'es-MX';
      rec.continuous = true; rec.interimResults = true;
      base = caja.value;
      rec.onresult = (ev) => {
        let texto = '';
        for (let i = 0; i < ev.results.length; i++) texto += ev.results[i][0].transcript + ' ';
        escribir(texto);
      };
      rec.onerror = (ev) => { if (ERRORES[ev.error]) avisar(barra, ERRORES[ev.error]); };
      rec.onend = () => { pintar(false); caja.focus(); };
      try { rec.start(); pintar(true); } catch (err) { pintar(false); }
    });
  }

  function iniciar() {
    const Reconocimiento = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!Reconocimiento) return;
    if (!document.getElementById('dictado-estilo')) {
      const s = document.createElement('style'); s.id = 'dictado-estilo'; s.textContent = ESTILO; document.head.appendChild(s);
    }
    const revisar = () => document.querySelectorAll('.hero-search').forEach((b) => conectar(b, Reconocimiento));
    revisar();
    // Algunas pantallas dibujan su caja después de cargar: se vigila y se conecta cuando aparece.
    let espera = null;
    new MutationObserver(() => { clearTimeout(espera); espera = setTimeout(revisar, 150); }).observe(document.body, { childList: true, subtree: true });
  }

  if (typeof document !== 'undefined' && document.body !== undefined) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { unirTexto };
})(typeof window !== 'undefined' ? window : globalThis);
