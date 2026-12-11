// Avance de llenado y códigos de marca (Jefe 366 y temporadas).
// Lo usa ADN.html para mostrar el % de cada producto 366 y de cada campaña de temporada.
// Reglas:
//  - Producto 366: misma regla que calcular366() (js/jefes-foco.js) y porcentaje366() (js/tablero-hub.js):
//    4 partes (ficha, cliente ideal, sistema, comunicación). Si cambia allá, cambia aquí también.
//  - Campaña de temporada: porcentaje de campos clave llenos (los campos de los módulos de
//    TEMPORADA_MODULOS_CHECKLIST en jefe-temporada.html, sin las tablas).
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AvanceMarca = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {

  function norm(t) {
    return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  }
  var IGN = { nombre: 1, uid: 1, catalogo_id: 1, producto_uid: 1, grupo_id: 1, producto_relacionado: 1, activa: 1, id: 1, _importantes: 1, codigo: 1 };
  function tieneVal(v) {
    if (v == null) return false;
    if (typeof v === 'string') return !!v.trim();
    if (typeof v === 'number') return true;
    if (Array.isArray(v)) return v.some(tieneVal);
    if (typeof v === 'object') return Object.keys(v).some(function (k) { return tieneVal(v[k]); });
    return false;
  }
  function llenos(it) {
    var n = 0;
    Object.keys(it || {}).forEach(function (k) { if (!IGN[k] && tieneVal(it[k])) n++; });
    return n;
  }

  // Lista de productos 366 guardada ({lista:[...]}) o un objeto suelto.
  function aLista(o) {
    if (!o) return [];
    if (Array.isArray(o.lista)) return o.lista.filter(Boolean);
    return Object.keys(o).length ? [o] : [];
  }

  function porcentaje366(prod, perf, sis, com) {
    var n = norm(prod.nombre), uid = prod.uid || '', ok = 0;
    function propio(it, esPerfil) {
      if (!it) return false;
      if (uid && it.producto_uid === uid) return true;
      return !!esPerfil && String(it.producto_relacionado || '').split(/\r?\n/).some(function (l) { return norm(l) === n; });
    }
    function hecha(lista, esPerfil, min) {
      return lista.some(function (it) { return propio(it, esPerfil) && llenos(it) >= min; });
    }
    if (llenos(prod) >= 2) ok++;
    if (hecha(perf || [], true, 4)) ok++;
    if (hecha(sis || [], false, 2)) ok++;
    if (hecha(com || [], false, 3)) ok++;
    return Math.round(ok / 4 * 100);
  }

  // Campos clave de cada módulo de la temporada (mismos que TEMPORADA_MODULOS_CHECKLIST).
  var CAMPOS_TEMPORADA = [
    'temporada', 'objetivo_principal', 'incentivo', 'fecha_inicio_activa', 'fecha_fin_activa',
    'prod_por_que',
    'cliente_que_pasa', 'cliente_que_haria_hoy', 'cliente_que_cambio',
    'dm_cliente_ideal_temporada', 'dm_oferta', 'dm_mensaje_principal', 'dm_frases_clave', 'dm_canal_conversion',
    'meta_ventas', 'ticket_promedio',
    'pre_objetivo', 'pre_captacion',
    'ads_objetivo', 'ads_publico', 'ads_oferta'
  ];

  function porcentajeCampana(camp) {
    var total = CAMPOS_TEMPORADA.length + 1; // +1: producto elegido
    var ok = 0;
    CAMPOS_TEMPORADA.forEach(function (c) { if (String((camp && camp[c]) || '').trim()) ok++; });
    var prod = camp && (camp.producto_origen === 'nuevo' ? camp.producto_nuevo : camp.producto_nombre);
    if (String(prod || '').trim()) ok++;
    return Math.round(ok / total * 100);
  }

  function codigoOk(c) { return /^[A-Z0-9]{3}$/.test(String(c || '').trim().toUpperCase()); }

  return {
    norm: norm,
    llenos: llenos,
    aLista: aLista,
    porcentaje366: porcentaje366,
    porcentajeCampana: porcentajeCampana,
    codigoOk: codigoOk
  };
});
