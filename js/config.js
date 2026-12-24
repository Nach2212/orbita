// ÓRBITA · configuración pública (estos valores NO son secretos: pueden ir en GitHub)
window.ORBITA_CONFIG = {
  // URL del cerebro: Apps Script > Implementar > Aplicación web > copiar URL (termina en /exec)
  CEREBRO_URL: 'https://script.google.com/macros/s/AKfycbzSK1gyE5-ZNW-ivqYfpEJFflyQb-ikzZJvLvTA5inYaohkLhRi2LYy-jpN4n7UKY8E/exec',
  // ID de cliente OAuth de Google Cloud (termina en .apps.googleusercontent.com)
  CLIENT_ID: '534073244521-s73bfr209dsls76ktq4s64pptohd049b.apps.googleusercontent.com',
  NOMBRE: 'Nacho',
  // cada cuánto se actualiza sola mientras la tienes abierta
  REFRESCO_SEG: 60,
};
// Solo en el PC (localhost): ?cerebro=<url> prueba otra implementación sin tocar la publicada.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  const u = new URLSearchParams(location.search).get('cerebro') || '';
  if (/^(https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec|http:\/\/127\.0\.0\.1:\d+\/)$/.test(u)) window.ORBITA_CONFIG.CEREBRO_URL = u;
}
