import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HandCoins, LucideAngularModule, Receipt } from 'lucide-angular';

import { ApiService, CajaChica, SocioCajaChica } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { Paginador } from '../../shared/components/paginador';
import { Ventana } from '../../shared/components/ventana';
import { nombreConcepto } from '../../shared/utils/etiquetas';
import { mensajeDeError } from '../../shared/utils/errores';
import { PagoMeses } from '../socios/pago-meses';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/**
 * Dos vistas (pedido del propietario, 01/01/2027). En el área de socios es un resumen: cuánto hay, los movimientos y el
 * botón para pagar lo propio, también para quien tiene cargos. Registrar gastos y recibir aportes en persona solo está en
 * las áreas de trabajo, para el cargo de caja chica; el backend exige el permiso.
 */
@Component({
  selector: 'app-area-caja-chica',
  imports: [CurrencyPipe, DatePipe, FormsModule, LucideAngularModule, PagoMeses, Paginador, Ventana],
  template: `
    <h1 [class.mb-1]="portal">Caja chica</h1>
    @if (portal) {
      <p class="mb-5 font-semibold text-informacion">Área exclusiva para socios</p>
      <div class="acciones-principales acciones-fijas grid-cols-1">
        <button type="button" [disabled]="!aporte()" (click)="abrir('PAGAR')"><lucide-icon [img]="iconos.Receipt" [size]="18" aria-hidden="true" /> Pagar caja chica</button>
      </div>
    } @else {
      <div class="acciones-principales acciones-fijas grid-cols-2">
        <button type="button" (click)="abrir('RECIBIR')"><lucide-icon [img]="iconos.HandCoins" [size]="18" aria-hidden="true" /> Recibir aporte</button>
        <button type="button" class="secundario" (click)="abrir('GASTO')"><lucide-icon [img]="iconos.Receipt" [size]="18" aria-hidden="true" /> Registrar gasto</button>
      </div>
    }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }
    @if (datos(); as d) {
      <section class="total">
        <div>
          <h2>Saldo de caja chica</h2>
          <p class="total-importe">{{ d.saldo | currency: 'USD' }}</p>
        </div>
      </section>

      <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Movimientos</h2>
      @if (d.movimientos.total === 0) {
        <p class="vacio">Aún no hay movimientos.</p>
      } @else {
        <div class="tabla">
          <table>
            <thead><tr><th scope="col">Fecha</th><th scope="col">Movimiento</th><th scope="col">De quién</th><th scope="col">Detalle</th><th scope="col" class="num">Importe</th></tr></thead>
            <tbody>
              @for (m of d.movimientos.contenido; track m.id) {
                <tr>
                  <td>{{ m.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }}</td>
                  <td>{{ concepto(m.concepto) }}</td>
                  <td>{{ m.quien }}</td>
                  <td>{{ m.detalle }}</td>
                  <td class="num" [class.positivo]="m.sentido !== 'SALIDA'">{{ m.sentido === 'SALIDA' ? '−' : '+' }}{{ m.importe | currency: 'USD' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-paginador [pagina]="d.movimientos.pagina" [tamano]="d.movimientos.tamano" [total]="d.movimientos.total" (cambiar)="cargar($event)" />
      }
      </section>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }

    @switch (ventana()) {
      @case ('PAGAR') {
        <app-ventana titulo="Pagar caja chica" [conDatos]="meses.conDatos()" (cerrada)="ventana.set(null)">
          <app-pago-meses #meses tipo="CAJA_CHICA" [importe]="aporte()" (elegido)="irAPagar($event)" />
        </app-ventana>
      }
      @case ('RECIBIR') {
        <app-ventana titulo="Recibir un aporte en persona" [conDatos]="!!elegidos().length" [ocupada]="enviando()" (cerrada)="ventana.set(null)">
          <form (ngSubmit)="recibir()">
            <label>¿Quién pagó?
              <select name="socio" [(ngModel)]="socioId" (ngModelChange)="elegidos.set([])">
                <option [ngValue]="null">Elija un socio</option>
                @for (s of socios(); track s.socioId) { <option [ngValue]="s.socioId">{{ s.nombre }}</option> }
              </select>
            </label>
            @if (socioElegido(); as s) {
              <div class="meses" role="group" aria-label="Meses que pagó">
                @for (m of s.meses; track m.periodo) {
                  <label [class.pagado]="m.cajaChicaPagado">
                    <input type="checkbox" [disabled]="m.cajaChicaPagado" [checked]="m.cajaChicaPagado || elegidos().includes(m.periodo)" (change)="alternar(m.periodo)" />
                    {{ mes(m.periodo) }}@if (m.cajaChicaPagado) { ✓ }
                  </label>
                }
              </div>
            }
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <div class="dialogo-acciones">
              <button type="submit" [disabled]="!socioId || !elegidos().length || enviando()">
                Registrar {{ elegidos().length || '' }} {{ elegidos().length === 1 ? 'mes' : 'meses' }}@if (elegidos().length) { : {{ elegidos().length * aporte() | currency: 'USD' }} }
              </button>
            </div>
          </form>
        </app-ventana>
      }
      @case ('GASTO') {
        <app-ventana titulo="Registrar gasto" [conDatos]="!!importe || !!detalle.trim()" [ocupada]="enviando()" (cerrada)="ventana.set(null)">
          <form (ngSubmit)="registrar()">
            <label>Importe (USD) <input type="number" min="0" step="1" name="importe" [(ngModel)]="importe" /></label>
            <label>Detalle <input name="detalle" maxlength="200" [(ngModel)]="detalle" /></label>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <div class="dialogo-acciones"><button type="submit" [disabled]="enviando() || !importe || importe <= 0 || !detalle.trim()">Registrar</button></div>
          </form>
        </app-ventana>
      }
    }
  `,
})
export class AreaCajaChica implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly portal = this.router.url.startsWith('/app/');
  protected readonly iconos = { HandCoins, Receipt };
  protected readonly ventana = signal<'PAGAR' | 'RECIBIR' | 'GASTO' | null>(null);
  protected readonly datos = signal<CajaChica | null>(null);
  protected readonly socios = signal<SocioCajaChica[]>([]);
  protected readonly aporte = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly elegidos = signal<string[]>([]);
  protected readonly enviando = signal(false);
  protected socioId: number | null = null;
  protected readonly socioElegido = computed(() => {
    this.elegidos();
    return this.socios().find((s) => s.socioId === this.socioId) ?? null;
  });

  protected importe: number | null = null;
  protected detalle = '';

  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();
  private claveAporte: string = crypto.randomUUID();

  constructor() {
    alCambiar(() => this.cargar(this.datos()?.movimientos?.pagina ?? 0));
  }

  ngOnInit(): void {
    this.cargar(0);
    this.api.condicionesSocio().subscribe({ next: (c) => this.aporte.set(c.aporteCajaChica) });
  }

  protected cargar(pagina: number): void {
    this.api.cajaChica(pagina).subscribe({
      next: (d) => this.datos.set(d),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
    if (!this.portal) {
      this.api.sociosCajaChica().subscribe({ next: (s) => this.socios.set(s), error: (e) => this.error.set(mensajeDeError(e)) });
    }
  }

  protected mes(periodo: string): string {
    return MESES[Number(periodo.slice(5, 7)) - 1];
  }

  protected concepto(codigo: string): string {
    return nombreConcepto(codigo);
  }

  protected alternar(periodo: string): void {
    this.elegidos.update((l) => (l.includes(periodo) ? l.filter((p) => p !== periodo) : [...l, periodo]));
  }

  protected abrir(ventana: 'PAGAR' | 'RECIBIR' | 'GASTO'): void {
    this.error.set(null);
    this.aviso.set(null);
    this.socioId = null;
    this.elegidos.set([]);
    this.importe = null;
    this.detalle = '';
    this.ventana.set(ventana);
  }

  /** La ventana solo recoge los datos: se paga en «Pagar». */
  protected irAPagar(elegido: { periodos: string[]; medio: string | null }): void {
    this.router.navigateByUrl('/app/pagar', { state: { concepto: 'CAJA_CHICA', ...elegido } });
  }

  protected recibir(): void {
    const socio = this.socioElegido();
    this.error.set(null);
    this.aviso.set(null);
    this.enviando.set(true);
    this.api.recibirAporteCajaChica(this.socioId!, [...this.elegidos()].sort(), this.claveAporte).subscribe({
      next: () => {
        this.claveAporte = crypto.randomUUID();
        this.aviso.set(`Aporte de ${socio?.nombre} registrado en caja chica.`);
        this.enviando.set(false);
        this.ventana.set(null);
        this.cargar(0);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.enviando.set(false);
      },
    });
  }

  protected registrar(): void {
    this.error.set(null);
    this.aviso.set(null);
    this.enviando.set(true);
    this.api.gastoCajaChica(this.importe!, this.detalle.trim(), this.clave).subscribe({
      next: () => {
        this.clave = crypto.randomUUID();
        this.enviando.set(false);
        this.ventana.set(null);
        this.aviso.set('Gasto registrado.');
        this.cargar(0);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.enviando.set(false);
      },
    });
  }
}
