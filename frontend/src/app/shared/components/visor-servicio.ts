import { Injectable, signal } from '@angular/core';

import { mensajeDeError } from '../utils/errores';
import type { HojaLibro } from '../utils/libro-excel';

type Clase = 'pdf' | 'imagen' | 'excel';

interface Abierto {
  nombre: string;
  archivo: Blob | null;
  clase: Clase;
  url: string | null;
  hojas: HojaLibro[];
}

/**
 * Muestra un archivo en la misma pestaña, encima de la página (pedido del propietario, 11/12/2026): PDF, fotos y el Excel de
 * la caja. El tipo lo fija la aplicación según lo que pidió, no el archivo, para que algo subido por otra persona nunca se
 * abra como página.
 */
@Injectable({ providedIn: 'root' })
export class VisorService {
  readonly actual = signal<Abierto | null>(null);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  private urlCruda: string | null = null;

  /** Abre el visor de inmediato y muestra el archivo cuando llega. */
  async abrir(nombre: string, archivo: Blob | Promise<Blob> | { subscribe: Function }, clase?: Clase): Promise<void> {
    this.cerrar();
    this.actual.set({ nombre, archivo: null, clase: clase ?? claseDe(nombre), url: null, hojas: [] });
    this.cargando.set(true);
    try {
      const blob = await aPromesa(archivo);
      if (this.actual()?.nombre !== nombre) {
        return;
      }
      // Una foto se muestra como imagen aunque su nombre no lo diga; cualquier otra cosa, como PDF.
      const tipo = clase ?? (blob.type.startsWith('image/') ? 'imagen' : claseDe(nombre));
      const fijo = new Blob([blob], { type: tipo === 'pdf' ? 'application/pdf' : tipo === 'excel' ? blob.type : imagenDe(nombre, blob) });
      // El lector de Excel se carga solo cuando se abre un libro.
      const hojas = tipo === 'excel' ? await (await import('../utils/libro-excel')).leerLibro(fijo) : [];
      let url: string | null = null;
      if (tipo !== 'excel') {
        this.urlCruda = URL.createObjectURL(fijo);
        url = this.urlCruda;
      }
      this.actual.set({ nombre, archivo: fijo, clase: tipo, url, hojas });
    } catch (e) {
      this.error.set(mensajeDeError(e));
    } finally {
      this.cargando.set(false);
    }
  }

  cerrar(): void {
    if (this.urlCruda) {
      URL.revokeObjectURL(this.urlCruda);
      this.urlCruda = null;
    }
    this.actual.set(null);
    this.error.set(null);
    this.cargando.set(false);
  }
}

function claseDe(nombre: string): Clase {
  const n = nombre.toLowerCase();
  if (n.endsWith('.xlsx')) {
    return 'excel';
  }
  return /\.(jpe?g|png|webp)$/.test(n) ? 'imagen' : 'pdf';
}

/** Las fotos solo se muestran como imagen; si el archivo es un PDF con nombre de foto, se ve como PDF. */
function imagenDe(nombre: string, blob: Blob): string {
  if (blob.type.startsWith('image/')) {
    return blob.type;
  }
  return nombre.toLowerCase().endsWith('.png') ? 'image/png' : nombre.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg';
}

function aPromesa(archivo: Blob | Promise<Blob> | { subscribe: Function }): Promise<Blob> {
  if (archivo instanceof Blob || archivo instanceof Promise) {
    return Promise.resolve(archivo);
  }
  return new Promise((resolver, rechazar) => archivo.subscribe({ next: resolver, error: rechazar }));
}
