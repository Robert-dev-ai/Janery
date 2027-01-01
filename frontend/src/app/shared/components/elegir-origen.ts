import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, model, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Ahorro, ApiService } from '../../core/services/api';

/**
 * De dónde sale el dinero de un pago propio, con las mismas opciones que «Pagar»: así, al llegar allí, solo falta el
 * comprobante o pulsar Pagar (pedido del propietario, 01/01/2027).
 */
@Component({
  selector: 'app-elegir-origen',
  imports: [CurrencyPipe, FormsModule],
  template: `
    <label>¿Con qué dinero paga?
      <select name="origenDinero" [ngModel]="valor()" (ngModelChange)="valor.set($event)" [ngModelOptions]="{ standalone: true }">
        <option [ngValue]="null" disabled>Elija una opción</option>
        <option value="TRANSFERENCIA">Por transferencia, con comprobante</option>
        @if (saldo() !== null) { <option value="CUENTA">Mi cuenta principal ({{ saldo() | currency: 'USD' }})</option> }
        @for (a of disponibles(); track a.id) {
          <option [value]="'AHORRO:' + a.id">Mi ahorro «{{ a.nombre }}» ({{ a.saldo | currency: 'USD' }})</option>
        }
      </select>
    </label>
    @if (falta()) { <p class="error" role="alert">Ahí no hay saldo suficiente.</p> }
  `,
})
export class ElegirOrigen implements OnInit {
  /** TRANSFERENCIA, CUENTA o AHORRO:<id>; null hasta que se elige. */
  readonly valor = model.required<string | null>();
  readonly importe = input<number | null>(null);
  /** El ahorro en el que se deposita no puede ser también el origen. */
  readonly excluir = input<number | null>(null);

  private readonly api = inject(ApiService);
  protected readonly saldo = signal<number | null>(null);
  private readonly ahorros = signal<Ahorro[]>([]);
  protected readonly disponibles = computed(() => this.ahorros().filter((a) => a.id !== this.excluir()));

  private readonly saldoElegido = computed(() => this.valor() === 'CUENTA' ? this.saldo()
    : this.disponibles().find((a) => `AHORRO:${a.id}` === this.valor())?.saldo ?? null);
  protected readonly falta = computed(() => {
    const saldo = this.saldoElegido();
    return saldo !== null && saldo < (this.importe() ?? 0);
  });
  /** Hay un origen elegido y alcanza. */
  readonly listo = computed(() => this.valor() === 'TRANSFERENCIA' || (this.saldoElegido() !== null && !this.falta()));

  ngOnInit(): void {
    // Si falla, queda la transferencia; los saldos se vuelven a comprobar al pagar.
    this.api.miCuenta().subscribe({ next: (c) => this.saldo.set(c.saldoDisponible), error: () => undefined });
    this.api.misAhorros().subscribe({
      next: (a) => this.ahorros.set(a.filter((x) => x.tipo === 'NORMAL' && x.estado === 'ACTIVA' && x.saldo > 0)),
      error: () => undefined,
    });
  }
}
