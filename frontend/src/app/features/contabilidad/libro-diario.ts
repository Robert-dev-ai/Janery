import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ApiService, HojaDiario } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { nombreConcepto } from '../../shared/utils/etiquetas';
import { mensajeDeError } from '../../shared/utils/errores';

/**
 * Libro diario como la hoja de Excel de la caja (pedido del propietario, 06/12/2026): saldo inicial del mes, una fila por
 * operación con lo que entró y salió de la caja y lo que quedó, y una columna por cada línea del balance con cuánto
 * subió o bajó. Al final, el movimiento del mes y el saldo al cierre.
 */
@Component({
  selector: 'app-libro-diario',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule],
  template: `
    <h1>Libro diario</h1>
    <div class="herramientas">
      <label>Mes <input type="month" name="periodo" [ngModel]="periodo()" (ngModelChange)="elegir($event)" /></label>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (hoja(); as h) {
      <section class="total">
        <div>
          <h2>Caja al cierre del mes</h2>
          <p class="total-importe">{{ h.cajaFinal | currency: 'USD' }}</p>
        </div>
        <p class="total-partes">
          <span>Al inicio<strong>{{ h.cajaInicial | currency: 'USD' }}</strong></span>
          <span>Entró<strong>+{{ h.entradas | currency: 'USD' }}</strong></span>
          <span>Salió<strong>−{{ h.salidas | currency: 'USD' }}</strong></span>
        </p>
      </section>
      <p class="suave">Una fila por operación. En las cuentas, + es lo que subió y − lo que bajó.</p>

      <div class="tabla">
        <table class="tabla-compacta hoja-diario">
          <thead>
            <tr>
              <th scope="col"></th>
              <th scope="colgroup" colspan="3" class="grupo">Caja</th>
              @if (h.columnas.length) { <th scope="colgroup" [attr.colspan]="h.columnas.length" class="grupo">Cuentas</th> }
            </tr>
            <tr>
              <th scope="col">Detalle</th>
              <th scope="col" class="num">Ingresos</th>
              <th scope="col" class="num">Egresos</th>
              <th scope="col" class="num corte">Saldo</th>
              @for (c of h.columnas; track c.linea) {
                <th scope="col" class="num" [title]="c.nombre">{{ c.linea }}<small>{{ c.nombre }}</small></th>
              }
            </tr>
          </thead>
          <!-- Lo más reciente arriba (pedido del propietario, 06/12/2026): primero el saldo al cierre, luego las operaciones
               de la más nueva a la más antigua y, al final, el saldo con que empezó el mes. -->
          <tbody>
            <tr class="fila-saldo">
              <td>{{ mesActual() ? 'Saldo actual' : 'Saldo al cierre del mes' }}</td>
              <td></td>
              <td></td>
              <td class="num corte">{{ h.cajaFinal | number: '1.2-2' }}</td>
              @for (c of h.columnas; track c.linea) { <td class="num">{{ importe(h.saldosFinales[c.linea]) }}</td> }
            </tr>
            @for (f of recientes(); track $index) {
              <tr>
                <td>
                  <span class="detalle">{{ concepto(f.concepto) }}</span>
                  <small class="suave">{{ f.quien }} · {{ f.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }}</small>
                </td>
                <td class="num positivo">{{ f.entra ? (f.entra | number: '1.2-2') : '' }}</td>
                <td class="num negativo">{{ f.sale ? (f.sale | number: '1.2-2') : '' }}</td>
                <td class="num corte">{{ f.caja | number: '1.2-2' }}</td>
                @for (c of h.columnas; track c.linea) { <td class="num">{{ cambio(f.cuentas[c.linea]) }}</td> }
              </tr>
            } @empty {
              <tr><td [attr.colspan]="4 + h.columnas.length" class="suave">No hubo movimientos en este mes.</td></tr>
            }
            <tr class="fila-saldo">
              <td>Saldo inicial del mes</td>
              <td></td>
              <td></td>
              <td class="num corte">{{ h.cajaInicial | number: '1.2-2' }}</td>
              @for (c of h.columnas; track c.linea) { <td class="num">{{ importe(h.saldosIniciales[c.linea]) }}</td> }
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>Movimiento del mes</td>
              <td class="num">{{ h.entradas | number: '1.2-2' }}</td>
              <td class="num">{{ h.salidas | number: '1.2-2' }}</td>
              <td class="corte"></td>
              @for (c of h.columnas; track c.linea) { <td class="num">{{ cambio(h.movimientosMes[c.linea]) }}</td> }
            </tr>
          </tfoot>
        </table>
      </div>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }
  `,
  styles: `
    .hoja-diario th small { display: block; max-width: 8rem; font-weight: 400; text-transform: none; letter-spacing: 0; white-space: normal; }
    .hoja-diario th.grupo { text-align: center; border-left: 2px solid var(--color-borde); }
    /* Divide lo que entró o salió del saldo que quedó en la caja. */
    .hoja-diario .corte { border-left: 2px solid var(--color-borde); }
    .hoja-diario td small { display: block; }
    .hoja-diario .detalle { font-weight: 600; }
    .hoja-diario .fila-saldo td { font-weight: 600; background: var(--color-primario-tenue); }
  `,
})
export class LibroDiarioPagina implements OnInit {
  protected readonly concepto = nombreConcepto;
  private readonly api = inject(ApiService);
  private readonly numero = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  protected readonly periodo = signal('');
  protected readonly hoja = signal<HojaDiario | null>(null);
  protected readonly error = signal<string | null>(null);
  /** El servidor las da en orden de fecha, para el saldo; aquí van de la más nueva a la más antigua. */
  protected readonly recientes = computed(() => [...(this.hoja()?.filas ?? [])].reverse());
  /** En el mes en curso, el saldo de arriba es el de hoy, no el de un cierre. */
  protected readonly mesActual = computed(() => {
    const ahora = new Date();
    const actual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
    return this.hoja()?.periodo === actual;
  });

  constructor() {
    alCambiar(() => this.cargar());
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected elegir(periodo: string): void {
    this.periodo.set(periodo);
    this.error.set(null);
    this.cargar();
  }

  /** Un saldo: vacío si es cero. */
  protected importe(valor: number | undefined): string {
    return valor ? this.numero.format(valor) : '';
  }

  /** Lo que subió o bajó una cuenta, con su signo; vacío si no se movió. */
  protected cambio(valor: number | undefined): string {
    if (!valor) {
      return '';
    }
    return (valor > 0 ? '+' : '−') + this.numero.format(Math.abs(valor));
  }

  private cargar(): void {
    this.api.hojaDiario(this.periodo() || null).subscribe({ next: (h) => this.hoja.set(h), error: (e) => this.error.set(mensajeDeError(e)) });
  }
}
