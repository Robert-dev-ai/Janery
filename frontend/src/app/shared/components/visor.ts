import { Component, effect, ElementRef, inject, signal, viewChild } from '@angular/core';

import { descargar } from '../utils/descarga';
import { VisorService } from './visor-servicio';

/** La ventana del visor. Va en el marco del panel, donde están todas las pantallas que muestran archivos. */
@Component({
  selector: 'app-visor',
  template: `
    <dialog #dialogo class="visor" (cancel)="servicio.cerrar()" (click)="alPulsarFondo($event)">
      @if (servicio.actual(); as a) {
        <div class="visor-barra">
          <strong class="visor-titulo" [title]="a.nombre">{{ a.nombre }}</strong>
          @if (a.clase === 'excel' && a.hojas.length > 1) {
            <div class="visor-hojas" role="tablist" aria-label="Hojas">
              @for (h of a.hojas; track h.nombre; let i = $index) {
                <button type="button" role="tab" [attr.aria-selected]="hoja() === i" [class.activa]="hoja() === i" (click)="hoja.set(i)">{{ h.nombre }}</button>
              }
            </div>
          }
          <div class="visor-acciones">
            <button type="button" class="secundario" [disabled]="!a.archivo" (click)="bajar(a.archivo!, a.nombre)">Descargar</button>
            <button type="button" (click)="servicio.cerrar()">Cerrar</button>
          </div>
        </div>
        <div class="visor-cuerpo">
          @if (servicio.cargando()) {
            <p class="cargando" role="status">Abriendo…</p>
          } @else if (servicio.error()) {
            <p class="error" role="alert">{{ servicio.error() }}</p>
          } @else if (a.clase === 'pdf' && a.url) {
            <iframe #marco [title]="a.nombre"></iframe>
          } @else if (a.clase === 'imagen' && a.url) {
            <img [src]="a.url" [alt]="a.nombre" />
          } @else if (a.clase === 'excel' && a.hojas[hoja()]; as h) {
            <div class="tabla visor-tabla">
              <table class="tabla-compacta">
                <tbody>
                  @for (fila of h.filas; track $index) {
                    <tr>
                      @for (c of fila; track $index) {
                        <td [class]="'celda-' + c.estilo" [class.numero]="c.numero">{{ c.texto }}</td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }
    </dialog>
  `,
  styles: `
    .visor { margin: auto; display: flex; flex-direction: column; width: calc(100% - 1rem); max-width: 64rem; height: 90vh; padding: 0;
      overflow: hidden; border: 1px solid var(--color-borde); border-radius: 0.75rem; background: var(--color-superficie);
      color: var(--color-texto); box-shadow: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1); }
    .visor:not([open]) { display: none; }
    .visor::backdrop { background: rgb(0 0 0 / 0.5); }
    .visor-barra { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; border-bottom: 1px solid var(--color-borde); }
    .visor-titulo { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .visor-acciones { display: flex; gap: 0.5rem; }
    .visor-hojas { order: 99; display: flex; gap: 0.25rem; width: 100%; overflow-x: auto; }
    .visor-hojas button { white-space: nowrap; padding: 0.25rem 0.75rem; font-size: 0.875rem; border: 1px solid var(--color-borde);
      border-radius: 0.375rem; background: transparent; color: var(--color-texto); }
    .visor-hojas button:hover { background: var(--color-primario-tenue); }
    .visor-hojas button.activa { border-color: var(--color-primario); background: var(--color-primario-tenue); font-weight: 600; }
    .visor-cuerpo { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: auto; background: var(--color-fondo); }
    .visor-cuerpo iframe { width: 100%; height: 100%; border: 0; }
    .visor-cuerpo img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .visor-tabla { align-self: stretch; width: 100%; height: 100%; background: var(--color-superficie); }
    .visor-tabla td.numero { text-align: right; font-variant-numeric: tabular-nums; }
    .visor-tabla .celda-titulo { font-size: 1.125rem; font-weight: 700; }
    .visor-tabla .celda-subtitulo, .visor-tabla .celda-negrita, .visor-tabla .celda-total { font-weight: 600; }
    .visor-tabla .celda-encabezado { background: var(--color-primario-tenue); font-weight: 600; }
  `,
})
export class Visor {
  protected readonly servicio = inject(VisorService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly marco = viewChild<ElementRef<HTMLIFrameElement>>('marco');
  protected readonly hoja = signal(0);

  constructor() {
    // La dirección del PDF es un blob creado aquí mismo: se asigna directamente, sin el sanitizador de Angular.
    effect(() => {
      const marco = this.marco()?.nativeElement;
      const url = this.servicio.actual()?.url;
      if (marco && url) {
        marco.src = url;
      }
    });
    effect(() => {
      const elemento = this.dialogo().nativeElement;
      if (this.servicio.actual()) {
        if (!elemento.open) {
          this.hoja.set(0);
          elemento.showModal();
        }
      } else if (elemento.open) {
        elemento.close();
      }
    });
  }

  protected bajar(archivo: Blob, nombre: string): void {
    descargar(archivo, nombre);
  }

  /** Pulsar fuera del recuadro lo cierra, como en cualquier ventana emergente. */
  protected alPulsarFondo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) {
      this.servicio.cerrar();
    }
  }
}
