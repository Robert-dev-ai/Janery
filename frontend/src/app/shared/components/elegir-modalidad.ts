import { DecimalPipe } from '@angular/common';
import { Component, input, model } from '@angular/core';

import { nombreModalidad } from '../utils/etiquetas';

export interface ModalidadLetras {
  modalidad: string;
  tasaInteres: number;
  porcentajeEncaje: number;
  porcentajeSuministros: number;
}

/**
 * Elegir la modalidad de un crédito a letras. Pedido del propietario (06/12/2026): el tipo de crédito va en negrita
 * para que resalte, y sus condiciones al lado. Una lista desplegable no admite negrita, por eso son opciones a la vista.
 */
@Component({
  selector: 'app-elegir-modalidad',
  imports: [DecimalPipe],
  template: `
    <fieldset class="modalidades">
      <legend>Modalidad</legend>
      @for (m of letras(); track m.modalidad) {
        <label class="modalidad" [class.elegida]="valor() === m.modalidad">
          <input type="radio" [name]="nombre()" [value]="m.modalidad" [checked]="valor() === m.modalidad" (change)="valor.set(m.modalidad)" />
          <span><strong>{{ titulo(m.modalidad) }}:</strong> {{ m.tasaInteres | number: '1.0-4' }} % mensual, encaje {{ m.porcentajeEncaje | number: '1.0-4' }} %, suministros {{ m.porcentajeSuministros | number: '1.0-4' }} %</span>
        </label>
      }
    </fieldset>
  `,
  styles: `
    .modalidades { margin: 0 0 0.75rem; padding: 0; border: 0; display: grid; gap: 0.5rem; }
    legend { margin-bottom: 0.25rem; padding: 0; font-size: 0.875rem; font-weight: 500; }
    .modalidad { margin: 0; display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.5rem 0.75rem; cursor: pointer;
      border: 1px solid var(--color-borde); border-radius: 0.5rem; background: var(--color-superficie);
      font-size: 0.875rem; font-weight: 400; color: var(--color-suave); }
    .modalidad strong { color: var(--color-texto); font-weight: 700; }
    .modalidad.elegida { border-color: var(--color-primario); background: var(--color-primario-tenue); }
    input[type="radio"] { margin: 0.2rem 0 0; width: auto; flex: none; accent-color: var(--color-primario); }
  `,
})
export class ElegirModalidad {
  readonly letras = input.required<ModalidadLetras[]>();
  /** Nombre del grupo de opciones; distinto si hay dos en la misma página. */
  readonly nombre = input('modalidad');
  readonly valor = model.required<string>();

  protected titulo(codigo: string): string {
    return nombreModalidad(codigo);
  }
}
