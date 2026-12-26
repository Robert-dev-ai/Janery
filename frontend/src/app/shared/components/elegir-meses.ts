import { CurrencyPipe } from '@angular/common';
import { Component, computed, input, model } from '@angular/core';

/** Un mes del emergente: cargos, y además el capital en el último. */
export function pagosEmergente(importe: number, meses: number, interes: number, desgravamen: number): number[] {
  const porcentaje = (tasa: number) => Math.round(Number((importe * tasa).toFixed(6))) / 100;
  const cargos = porcentaje(interes) + porcentaje(desgravamen);
  return Array.from({ length: meses }, (_, i) => Math.round((cargos + (i === meses - 1 ? importe : 0)) * 100) / 100);
}

/**
 * Por cuántos meses se pide el emergente de cliente (pedido del propietario, 26/12/2026): cada mes se paga el interés y,
 * en el último, también el capital.
 */
@Component({
  selector: 'app-elegir-meses',
  imports: [CurrencyPipe],
  template: `
    <fieldset>
      <legend>¿Por cuántos meses?</legend>
      <div class="opciones">
        @for (m of [1, 2, 3]; track m) {
          <label [class.elegido]="valor() === m">
            <input type="radio" name="mesesEmergente" [checked]="valor() === m" (change)="valor.set(m)" />
            {{ m }} {{ m === 1 ? 'mes' : 'meses' }}
          </label>
        }
      </div>
    </fieldset>
    @if (pagos().length) {
      <ul role="status">
        @for (p of pagos(); track $index) {
          <li>Mes {{ $index + 1 }}: <strong>{{ p | currency: 'USD' }}</strong> ({{ $last ? 'interés, desgravamen y capital' : 'interés y desgravamen' }})</li>
        }
      </ul>
      @if (pagos().length > 1) { <p class="suave">Si paga todo antes, no se cobran los meses que aún no empiezan.</p> }
    }
  `,
  styles: `
    fieldset { margin: 0 0 0.75rem; padding: 0; border: 0; }
    legend { margin-bottom: 0.375rem; padding: 0; font-size: 0.875rem; font-weight: 500; }
    .opciones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.375rem; }
    label { margin: 0; display: flex; align-items: center; gap: 0.25rem; padding: 0.625rem 0.375rem; white-space: nowrap; cursor: pointer;
      border: 1px solid var(--color-borde); border-radius: 0.5rem; background: var(--color-superficie); }
    label.elegido { border-color: var(--color-primario); background: var(--color-primario-tenue); }
    input { margin: 0; width: auto; flex: none; accent-color: var(--color-primario); }
    ul { margin: 0 0 0.5rem; padding: 0; list-style: none; display: grid; gap: 0.25rem; font-size: 0.9rem; }
  `,
})
export class ElegirMeses {
  readonly valor = model.required<number | null>();
  readonly importe = input<number | null>(null);
  /** Tasas mensuales, en porcentaje. */
  readonly interes = input.required<number>();
  readonly desgravamen = input.required<number>();

  protected readonly pagos = computed(() => {
    const importe = this.importe();
    const meses = this.valor();
    return importe && importe > 0 && meses ? pagosEmergente(importe, meses, this.interes(), this.desgravamen()) : [];
  });
}
