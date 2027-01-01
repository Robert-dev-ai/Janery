import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, output, signal, viewChild } from '@angular/core';

import { ApiService, MesAporte } from '../../core/services/api';
import { ElegirOrigen } from '../../shared/components/elegir-origen';
import { mensajeDeError } from '../../shared/utils/errores';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * Elegir uno o varios meses del año, del aporte mensual o de caja chica, y de dónde sale el dinero. No cobra: entrega lo
 * elegido para pagarlo en «Pagar».
 */
@Component({
  selector: 'app-pago-meses',
  imports: [CurrencyPipe, ElegirOrigen],
  template: `
    @if (meses().length) {
      <div class="meses" role="group" [attr.aria-label]="'Meses de ' + nombre()">
        @for (m of meses(); track m.periodo) {
          <label [class.pagado]="pagado(m)">
            <input type="checkbox" [disabled]="pagado(m)" [checked]="pagado(m) || elegidos().has(m.periodo)" (change)="alternar(m.periodo)" />
            {{ etiqueta(m.periodo) }}@if (pagado(m)) { ✓ }
          </label>
        }
      </div>
      @if (pendientes().length) {
        <div class="acciones mb-2">
          <button type="button" class="enlace-boton" (click)="elegirHastaHoy()">Elegir los atrasados y este mes</button>
          <button type="button" class="enlace-boton" (click)="elegirTodos()">Elegir todo el año</button>
        </div>
        <app-elegir-origen #origen [(valor)]="medio" [importe]="elegidos().size * importe()" />
        <button type="button" [disabled]="!elegidos().size || !origenListo()" (click)="pagar()">
          Ir a pagar {{ elegidos().size }} {{ elegidos().size === 1 ? 'mes' : 'meses' }}: {{ elegidos().size * importe() | currency: 'USD' }}
        </button>
      } @else {
        <p class="suave">Todo el año está pagado.</p>
      }
      @if (error()) { <p class="error mt-2" role="alert">{{ error() }}</p> }
    }
  `,
})
export class PagoMeses implements OnInit {
  readonly tipo = input.required<'OBLIGATORIO' | 'CAJA_CHICA'>();
  readonly importe = input.required<number>();
  readonly elegido = output<{ periodos: string[]; medio: string | null }>();
  protected readonly medio = signal<string | null>(null);
  private readonly origen = viewChild<ElegirOrigen>('origen');
  protected readonly origenListo = computed(() => this.origen()?.listo() ?? false);
  /** Hay algo elegido que se perdería al salir. */
  readonly conDatos = computed(() => this.elegidos().size > 0 || this.medio() !== null);

  private readonly api = inject(ApiService);

  protected readonly meses = signal<MesAporte[]>([]);
  protected readonly elegidos = signal(new Set<string>());
  protected readonly error = signal<string | null>(null);
  protected readonly pendientes = computed(() => this.meses().filter((m) => !this.pagado(m)));
  protected readonly nombre = computed(() => (this.tipo() === 'OBLIGATORIO' ? 'aporte mensual' : 'caja chica'));

  ngOnInit(): void {
    this.api.miCalendario().subscribe({ next: (m) => this.meses.set(m), error: (e) => this.error.set(mensajeDeError(e)) });
  }

  protected pagado(m: MesAporte): boolean {
    return this.tipo() === 'OBLIGATORIO' ? m.obligatorioPagado : m.cajaChicaPagado;
  }

  protected etiqueta(periodo: string): string {
    return MESES[Number(periodo.slice(5, 7)) - 1];
  }

  protected alternar(periodo: string): void {
    const nuevos = new Set(this.elegidos());
    if (nuevos.has(periodo)) {
      nuevos.delete(periodo);
    } else {
      nuevos.add(periodo);
    }
    this.elegidos.set(nuevos);
  }

  protected elegirTodos(): void {
    this.elegidos.set(new Set(this.pendientes().map((m) => m.periodo)));
  }

  protected elegirHastaHoy(): void {
    const hoy = new Date().toISOString().slice(0, 7);
    this.elegidos.set(new Set(this.pendientes().filter((m) => m.periodo <= hoy).map((m) => m.periodo)));
  }

  protected pagar(): void {
    this.elegido.emit({ periodos: [...this.elegidos()].sort(), medio: this.medio() });
  }
}
