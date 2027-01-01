import { AfterViewInit, Component, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';

import { DialogoService } from './dialogo';

/**
 * Ventana con un formulario encima de la pantalla. Se muestra mientras exista: quien la usa la pone en un @if y la quita al
 * recibir `cerrada`. Con datos escritos, la X y la tecla Escape avisan de que se perderán (pedido del propietario, 01/01/2027).
 */
@Component({
  selector: 'app-ventana',
  imports: [LucideAngularModule],
  template: `
    <dialog #dialogo class="dialogo" [class.dialogo-ancho]="ancha()" [attr.aria-label]="titulo()" (cancel)="$event.preventDefault(); salir()" (close)="cerrada.emit()">
      <div class="ventana-cabeza">
        <h2>{{ titulo() }}</h2>
        <button type="button" class="icono-boton" aria-label="Cerrar" title="Cerrar" [disabled]="ocupada()" (click)="salir()">
          <lucide-icon [img]="iconos.X" [size]="22" [strokeWidth]="3.5" aria-hidden="true" />
        </button>
      </div>
      <ng-content />
    </dialog>
  `,
})
export class Ventana implements AfterViewInit {
  readonly titulo = input.required<string>();
  /** Hay datos escritos que se perderían al salir. */
  readonly conDatos = input(false);
  /** Para formularios largos o con tablas. */
  readonly ancha = input(false);
  /** Con una operación en curso no se cierra. */
  readonly ocupada = input(false);
  readonly cerrada = output<void>();

  private readonly avisos = inject(DialogoService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly iconos = { X };

  ngAfterViewInit(): void {
    this.dialogo().nativeElement.showModal();
  }

  protected async salir(): Promise<void> {
    if (this.ocupada()) {
      return;
    }
    if (!this.conDatos() || await this.avisos.confirmar('Si sale ahora, se perderán los datos que escribió.', 'Salir', true)) {
      this.dialogo().nativeElement.close();
    }
  }
}
