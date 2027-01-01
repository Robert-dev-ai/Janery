import { DOCUMENT, inject, Injectable, NgZone } from '@angular/core';
import { NavigationEnd, NavigationError, Router } from '@angular/router';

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

const CLAVE_VERSION = 'janery.version-abierta';
const ENTRE_REVISIONES_MS = 60_000;

/** El archivo principal que nombra una página: cambia en cada versión. Null en desarrollo, donde no lleva huella. */
export function archivoPrincipal(html: string): string | null {
  return /main-\w+\.js/.exec(html)?.[0] ?? null;
}

/**
 * Abre la versión nueva sin que la persona tenga que recargar (pedido del propietario, 01/01/2027). Revisa al arrancar, al
 * volver a la pestaña y al cambiar de pantalla. Si la persona ya tocó o escribió algo, espera al siguiente cambio de
 * pantalla: recargar antes borraría un formulario a medias o una contraseña temporal que se muestra una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class VersionNuevaService {
  private readonly documento = inject(DOCUMENT);
  private readonly actual = this.archivoActual();
  private nueva: string | null = null;
  private tocada = false;
  private ultimaRevision = 0;

  constructor() {
    if (!this.actual) {
      return;
    }
    const router = inject(Router);
    // Fuera de Angular: vigilar los toques no debe revisar las pantallas.
    inject(NgZone).runOutsideAngular(() => {
      for (const evento of ['click', 'input', 'change']) {
        this.documento.addEventListener(evento, () => (this.tocada = true), { capture: true, passive: true });
      }
      this.documento.addEventListener('visibilitychange', () => {
        if (this.documento.visibilityState === 'visible') {
          void this.revisar();
        }
      });
      router.events.subscribe((e) => {
        if (e instanceof NavigationEnd) {
          this.tocada = false;
          this.abrirSiSePuede();
          void this.revisar();
        }
      });
      void this.revisar();
    });
  }

  async revisar(): Promise<void> {
    if (this.nueva || Date.now() - this.ultimaRevision < ENTRE_REVISIONES_MS) {
      this.abrirSiSePuede();
      return;
    }
    this.ultimaRevision = Date.now();
    try {
      const publicada = archivoPrincipal(await this.pedirPagina());
      this.nueva = publicada !== this.actual ? publicada : null;
    } catch {
      // Sin red o con el servidor arrancando: se revisa la próxima vez.
      return;
    }
    this.abrirSiSePuede();
  }

  private abrirSiSePuede(): void {
    if (!this.nueva || this.tocada) {
      return;
    }
    try {
      // Una sola vez por versión: si aun así sigue la vieja, no se recarga sin fin.
      if (sessionStorage.getItem(CLAVE_VERSION) === this.nueva) {
        return;
      }
      sessionStorage.setItem(CLAVE_VERSION, this.nueva);
    } catch {
      return;
    }
    this.recargar();
  }

  protected archivoActual(): string | null {
    return archivoPrincipal([...this.documento.scripts].map((s) => s.src).join(' '));
  }

  protected async pedirPagina(): Promise<string> {
    const respuesta = await fetch('/index.html', { cache: 'no-store' });
    return respuesta.ok ? respuesta.text() : '';
  }

  protected recargar(): void {
    location.reload();
  }
}
