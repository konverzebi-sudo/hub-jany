/* Nombres de los archivos en la nube del cliente.
   Campañas de anuncios:  Ca_<nombre de la campaña>_<CÓDIGO>_<01…>
   Campañas de contenido: Cc_<CÓDIGO>_<h o p>_<01…>   (h = historia, p = post)
   CÓDIGO = 3 letras que resumen la marca: si es una palabra, sus 3 primeras letras (JAN);
   si son varias, la inicial de cada una (RSC para "Rancho Seco Central"). Se puede escribir a mano en la campaña.
   Funciones puras (sin red): también corren en las pruebas (tests/nombres-drive.test.js). */
(function (root) {
  function sinAcentos(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  // Código de 3 letras a partir del nombre de la marca.
  function codigoDeMarca(nombre) {
    var palabras = sinAcentos(nombre).replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!palabras.length) return '';
    var c;
    if (palabras.length === 1) c = palabras[0].slice(0, 3);
    else {
      c = palabras.slice(0, 3).map(function (p) { return p[0]; }).join('');
      // con dos palabras no bastan las iniciales: completa con letras de la primera palabra
      if (c.length < 3) c += palabras[0].slice(1, 1 + (3 - c.length));
    }
    return c.toUpperCase().slice(0, 3);
  }

  // El código que se usa: el escrito a mano (si tiene letras) o el de la marca.
  function codigoFinal(codigoManual, nombreMarca) {
    var manual = sinAcentos(codigoManual).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3);
    return manual || codigoDeMarca(nombreMarca);
  }

  // Quita los caracteres que Drive no quiere en un nombre de archivo.
  function limpiar(s) { return String(s == null ? '' : s).replace(/[\\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim(); }
  function dosDigitos(n) { return String(n).padStart(2, '0'); }

  // Anuncio dentro de su campaña: Ca_<campaña>_<CÓDIGO>_<01>
  function nombreAnuncio(o) {
    return 'Ca_' + limpiar(o.campana) + '_' + codigoFinal(o.codigo, o.marca) + '_' + dosDigitos(o.numero);
  }

  // Post o historia de contenido: Cc_<CÓDIGO>_<h|p>_<01>  (el número nunca se reinicia)
  function nombreContenido(o) {
    var tipo = /^(h|hist|historia)/i.test(String(o.formato || '')) ? 'h' : 'p';
    return 'Cc_' + codigoFinal(o.codigo, o.marca) + '_' + tipo + '_' + dosDigitos(o.numero);
  }

  var API = { codigoDeMarca: codigoDeMarca, codigoFinal: codigoFinal, nombreAnuncio: nombreAnuncio, nombreContenido: nombreContenido };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.NombresDrive = API;
})(typeof window !== 'undefined' ? window : globalThis);
