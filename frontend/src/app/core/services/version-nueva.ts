import { NavigationError } from '@angular/router';

const CLAVE = 'janery.recarga';
const ESPERA_MS = 30_000;

/** Lo que dice cada navegador (Chrome, Firefox y Safari) si no pudo descargar el código de una pantalla. */
const DESCARGA_FALLIDA = /dynamically imported module|importing a module script failed|failed to load module script/i;

/**
 * Al publicar otra versión cambian los nombres de los archivos: una pestaña abierta desde antes ya no encuentra los de las
 * pantallas que no había descargado, y el enlace parecía no hacer nada. Se abre la página pedida desde cero, con la versión
 * nueva. Una sola vez cada 30 segundos, para no recargar sin fin cuando lo que falla es la red.
 */
export function recargarSiHayVersionNueva(
  error: Pick<NavigationError, 'error' | 'url'>,
  abrir: (url: string) => void = (url) => location.assign(url),
): void {
  const mensaje = error.error instanceof Error ? error.error.message : String(error.error);
  if (!DESCARGA_FALLIDA.test(mensaje)) {
    return;
  }
  try {
    if (Date.now() - Number(sessionStorage.getItem(CLAVE) ?? 0) < ESPERA_MS) {
      return;
    }
    sessionStorage.setItem(CLAVE, String(Date.now()));
  } catch {
    // Sin almacenamiento no se puede evitar una recarga sin fin: mejor no recargar.
    return;
  }
  abrir(error.url);
}
