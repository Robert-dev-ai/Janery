import { inject, Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { from, lastValueFrom, Observable, of } from 'rxjs';

import { AuthService } from '../auth/auth';

/** Primero carga la pantalla abierta con sus datos; las demás esperan. */
const ESPERA_MS = 2000;

/**
 * Tras abrir la primera pantalla, descarga las demás en segundo plano para que navegar no espere la red. Van de una en una
 * y después de un momento: todas juntas (son unas 60) le quitaban el servidor a los datos de la pantalla abierta. Abrir una
 * que aún no llegó la descarga enseguida, sin esperar su turno.
 *
 * Un visitante solo necesita las públicas (data.publica): las del panel y la gestión se descargan cuando inicia sesión,
 * porque el router vuelve a precargar tras cada navegación.
 */
@Injectable({ providedIn: 'root' })
export class PrecargaConSesion implements PreloadingStrategy {
  private readonly auth = inject(AuthService);
  private turno: Promise<unknown> | null = null;

  preload(ruta: Route, cargar: () => Observable<unknown>): Observable<unknown> {
    if (!this.auth.autenticado() && !ruta.data?.['publica']) {
      return of(null);
    }
    this.turno ??= new Promise((listo) => setTimeout(listo, ESPERA_MS));
    // Si una falla (sin red), siguen las demás; esa se vuelve a pedir al abrirla.
    this.turno = this.turno.then(() => lastValueFrom(cargar(), { defaultValue: null })).catch(() => null);
    return from(this.turno);
  }
}
