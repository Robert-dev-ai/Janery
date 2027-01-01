import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { ApiService, FilaHoja, HojaDiario } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { Ayuda } from '../../shared/components/ayuda';
import { mensajeDeError } from '../../shared/utils/errores';
import { agruparDiario, explicacionFila, montoInterno, nombreFila, tituloFila } from './agrupar-diario';

/**
 * Libro diario como la hoja de Excel de la caja (pedido del propietario, 06/12/2026): saldo inicial del mes, una fila por
 * operación con lo que entró y salió de la caja y lo que quedó, y una columna por cada línea del balance con cuánto
 * subió o bajó. Al final, el movimiento del mes y el saldo al cierre.
 */
@Component({
  selector: 'app-libro-diario',
  imports: [Ayuda, CurrencyPipe, DatePipe, DecimalPipe, FormsModule, NgTemplateOutlet],
  template: `
    <h1 [class.mb-1]="portal">Libro diario</h1>
    @if (portal) { <p class="mb-5 font-semibold text-informacion">Área exclusiva para socios</p> }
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
          <span>Ingresos<strong>+{{ h.entradas | currency: 'USD' }}</strong></span>
          <span>Egresos<strong>−{{ h.salidas | currency: 'USD' }}</strong></span>
        </p>
      </section>
      <section class="seccion seccion-dividida">
      <app-ayuda titulo="Movimientos del mes" claseTitulo="seccion-titulo" [segundos]="7">Una fila por operación. En las cuentas, + es lo que subió y − lo que bajó.</app-ayuda>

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
            <!-- Reserva y pago de intereses: una fila cada una, que se despliega al pulsarla (11/12/2026). -->
            @for (g of agrupado().grupos; track g.clave) {
              <tr class="fila-grupo">
                <td>
                  <button type="button" class="enlace-boton grupo-boton" [attr.aria-expanded]="abiertos().has(g.clave)"
                    [title]="g.filas.length + (g.filas.length === 1 ? ' movimiento' : ' movimientos') + ' en el mes'" (click)="alternar(g.clave)">
                    <span aria-hidden="true">{{ abiertos().has(g.clave) ? '▾' : '▸' }}</span> {{ g.titulo }} ({{ g.filas.length }})
                  </button>
                </td>
                <ng-container *ngTemplateOutlet="caja; context: { $implicit: g, saldo: null }" />
                @for (c of h.columnas; track c.linea) { <td class="num">{{ cambio(g.cuentas[c.linea]) }}</td> }
              </tr>
              @if (abiertos().has(g.clave)) {
                @for (f of g.filas; track $index) {
                  <ng-container *ngTemplateOutlet="fila; context: { $implicit: f, sangria: true }" />
                }
              }
            }
            @for (f of agrupado().resto; track $index) {
              <ng-container *ngTemplateOutlet="fila; context: { $implicit: f, sangria: false }" />
            } @empty {
              @if (!agrupado().grupos.length) {
                <tr><td [attr.colspan]="4 + h.columnas.length" class="suave">No hubo movimientos en este mes.</td></tr>
              }
            }
            <ng-template #fila let-f let-sangria="sangria">
              <tr [class.fila-detalle]="sangria">
                <!-- El tipo de movimiento y debajo el nombre, sin apellido. Para ahorrar espacio, la fecha y la descripción de
                     un registro manual se ven al pulsar la fila (11/12/2026). -->
                <td>
                  <button type="button" class="enlace-boton fila-boton" [attr.aria-expanded]="vistas().has(f)" (click)="verDetalle(f)">{{ titulo(f.concepto) }}</button>
                  <small class="suave">{{ nombre(f.quien) }}</small>
                  @if (vistas().has(f)) {
                    @if (explicacion(f.concepto); as e) { <small>{{ e }}</small> }
                    <small class="suave">{{ f.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }}</small>
                  }
                </td>
                <ng-container *ngTemplateOutlet="caja; context: { $implicit: f, saldo: f.caja }" />
                @for (c of h.columnas; track c.linea) { <td class="num">{{ cambio(f.cuentas[c.linea]) }}</td> }
              </tr>
            </ng-template>
            <!-- Ingresos, egresos y saldo. Lo que no sacó ni metió dinero a la caja (pagar con el saldo de la cuenta, apartar
                 un retiro, el interés de los ahorros) entra y sale por el mismo monto, como en la hoja de Excel de la caja. -->
            <ng-template #caja let-f let-saldo="saldo">
              @if (interno(f); as monto) {
                <td class="num positivo" title="Entra y sale de la caja por el mismo monto: el dinero ya estaba en la caja">{{ monto | number: '1.2-2' }}</td>
                <td class="num negativo" title="Entra y sale de la caja por el mismo monto: el dinero ya estaba en la caja">{{ monto | number: '1.2-2' }}</td>
              } @else {
                <td class="num positivo">{{ f.entra ? (f.entra | number: '1.2-2') : '' }}</td>
                <td class="num negativo">{{ f.sale ? (f.sale | number: '1.2-2') : '' }}</td>
              }
              <td class="num corte">{{ saldo === null ? '' : (saldo | number: '1.2-2') }}</td>
            </ng-template>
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
      </section>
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
    .hoja-diario .fila-boton { font-weight: 600; color: inherit; text-align: left; }
    .hoja-diario .fila-saldo td { font-weight: 600; background: var(--color-primario-tenue); }
    .hoja-diario .fila-grupo td { background: var(--color-neutro-tenue); }
    .hoja-diario .grupo-boton { font-weight: 600; }
    .hoja-diario .fila-detalle td:first-child { padding-left: 1.75rem; }
  `,
})
export class LibroDiarioPagina implements OnInit {
  protected readonly titulo = tituloFila;
  protected readonly explicacion = explicacionFila;
  protected readonly nombre = nombreFila;
  private readonly api = inject(ApiService);
  /** La misma pantalla está en el área de socios y en el panel administrativo. */
  protected readonly portal = inject(Router).url.startsWith('/app/');
  private readonly numero = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  protected readonly periodo = signal('');
  protected readonly hoja = signal<HojaDiario | null>(null);
  protected readonly error = signal<string | null>(null);
  /** El servidor las da en orden de fecha, para el saldo; aquí van de la más nueva a la más antigua. */
  protected readonly recientes = computed(() => [...(this.hoja()?.filas ?? [])].reverse());
  protected readonly agrupado = computed(() => agruparDiario(this.recientes()));
  /** Los grupos que la persona desplegó; empiezan cerrados. */
  protected readonly abiertos = signal(new Set<string>());
  protected readonly interno = montoInterno;
  /** Las filas cuyo detalle (quién y cuándo) se pidió ver. */
  protected readonly vistas = signal(new Set<FilaHoja>());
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

  protected verDetalle(f: FilaHoja): void {
    const nuevas = new Set(this.vistas());
    if (!nuevas.delete(f)) {
      nuevas.add(f);
    }
    this.vistas.set(nuevas);
  }

  protected alternar(clave: string): void {
    const nuevos = new Set(this.abiertos());
    if (!nuevos.delete(clave)) {
      nuevos.add(clave);
    }
    this.abiertos.set(nuevos);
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
    this.api.hojaDiario(this.periodo() || null).subscribe({
      next: (h) => {
        this.hoja.set(h);
        // Al abrir no hay mes elegido: el servidor da el mes en curso, y así se ve en el selector.
        this.periodo.update((p) => p || h.periodo);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
}
