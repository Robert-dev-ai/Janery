import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { filter, startWith, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth';

/**
 * Consultas de solo lectura que se muestran al instante con lo último visto. Quedan fuera los formularios, la ventanilla,
 * las aprobaciones y las búsquedas: ahí se decide o se escribe con el dato, así que siempre esperan al servidor.
 */
const CONSULTAS = new RegExp(`^/(${[
  'cuentas-principales/me(/interes|/movimientos)?',
  'creditos/me',
  'ahorros/me',
  'areas/me',
  'socios/me(/aportes|/participacion)?',
  'socios/general/(resumen|cartera|ahorros|personas|movimientos)',
  'tesoreria(/estado)?',
  'caja-chica',
  'admin/panel/conteos',
  'admin/socios',
  'admin/resultados(/en-espera)?',
  'admin/cierres',
  'admin/contabilidad/(estado|evolucion|diario(/hoja)?|mayor)',
  'admin/auditoria',
  'admin/personas',
  'admin/historial-crediticio',
].join('|')})$`);

/** Envíos que no cambian los datos de ninguna pantalla. */
const NO_CAMBIAN_DATOS = ['/uso/visitas', '/auth/refresh'];

const MAXIMO = 60;
const VIGENCIA_MS = 10 * 60 * 1000;

/**
 * Lo último que respondió el servidor, solo en la memoria de esta pestaña. Se usa mientras la conexión en vivo está
 * abierta, porque ella avisa de cada cambio: con cualquier aviso, operación propia, corte o cierre de sesión se vacía.
 */
@Injectable({ providedIn: 'root' })
export class CacheLecturas {
  private readonly guardadas = new Map<string, { texto: string; hasta: number }>();
  private enVivo = false;

  /** Sube al vaciar: una respuesta pedida antes de un cambio llega con datos viejos y no se guarda. */
  generacion = 0;

  activar(): void {
    this.enVivo = true;
  }

  desactivar(): void {
    this.enVivo = false;
    this.vaciar();
  }

  vaciar(): void {
    this.generacion++;
    this.guardadas.clear();
  }

  leer(clave: string): string | null {
    const guardada = this.guardadas.get(clave);
    return this.enVivo && guardada && guardada.hasta > Date.now() ? guardada.texto : null;
  }

  guardar(clave: string, texto: string, generacion: number): void {
    if (!this.enVivo || generacion !== this.generacion) {
      return;
    }
    this.guardadas.delete(clave);
    this.guardadas.set(clave, { texto, hasta: Date.now() + VIGENCIA_MS });
    if (this.guardadas.size > MAXIMO) {
      this.guardadas.delete(this.guardadas.keys().next().value!);
    }
  }
}

/**
 * Entrega primero lo guardado y siempre vuelve a pedirlo: la pantalla recibe la respuesta nueva solo si es distinta. Como
 * puede responder dos veces, una consulta solo entra en CONSULTAS si su pantalla se limita a mostrar lo que recibe.
 */
export const cacheInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) {
    return next(req);
  }
  const ruta = req.url.slice(environment.apiBaseUrl.length);
  const cache = inject(CacheLecturas);
  if (req.method !== 'GET') {
    if (NO_CAMBIAN_DATOS.includes(ruta)) {
      return next(req);
    }
    // Antes de que la pantalla reciba la respuesta y vuelva a pedir sus datos. También si falla: pudo haberse guardado.
    return next(req).pipe(tap({
      next: (evento) => {
        if (evento instanceof HttpResponse) {
          cache.vaciar();
        }
      },
      error: () => cache.vaciar(),
    }));
  }
  if (req.responseType !== 'json' || req.params.get('buscar') || !CONSULTAS.test(ruta)) {
    return next(req);
  }
  const persona = inject(AuthService).yo()?.id;
  if (!persona) {
    return next(req);
  }
  const clave = `${persona} ${req.urlWithParams}`;
  const previa = cache.leer(clave);
  const generacion = cache.generacion;
  const actual = next(req).pipe(filter((evento) => {
    if (!(evento instanceof HttpResponse)) {
      return true;
    }
    const texto = JSON.stringify(evento.body);
    cache.guardar(clave, texto, generacion);
    return texto !== previa;
  }));
  // Se convierte de nuevo desde el texto: cada pantalla recibe su propia copia y no puede alterar la guardada.
  return previa === null
    ? actual
    : actual.pipe(startWith(new HttpResponse<unknown>({ body: JSON.parse(previa), url: req.urlWithParams })));
};
