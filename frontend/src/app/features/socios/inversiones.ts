import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, NgZone, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CalendarCheck, LucideAngularModule, Receipt, TrendingUp } from 'lucide-angular';
import { Observable } from 'rxjs';

import { ApiService, PeriodoParticipacion, ResumenSocio } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { ElegirOrigen } from '../../shared/components/elegir-origen';
import { Paginador } from '../../shared/components/paginador';
import { Ventana } from '../../shared/components/ventana';
import { mensajeDeError } from '../../shared/utils/errores';
import { PagoMeses } from './pago-meses';

const TIPOS: Record<string, string> = {
  APORTE_INICIAL: 'Aporte inicial',
  APORTE_OBLIGATORIO: 'Aporte mensual',
  APORTE_PERSONAL: 'Aporte personal',
  APORTE_COMPRA: 'Compra de capital',
  APORTE_VENTA: 'Venta de capital',
  RETIRO_GANANCIA: 'Retiro de ganancias',
  DESCUENTO_OBLIGACION: 'Descuento por obligaciones',
  GANANCIA: 'Ganancia',
  PERDIDA: 'Pérdida',
  RESERVA: 'Fondo de reserva',
  DISTRIBUCION: 'Ganancia distribuida',
};

/** El paso automático a aportes aún no existe: está en decisiones-pendientes.md, sección 5. */
const REGLA_RETIRO = 'Si está todo al día, puede retirar del 1 al 31 de enero; si no, se irá automáticamente a sus aportes.';

const POR_PAGINA = 20;

@Component({
  selector: 'app-inversiones',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, ElegirOrigen, FormsModule, LucideAngularModule, NgTemplateOutlet, PagoMeses, Paginador, Ventana],
  template: `
    <h1>Mi fondo personal</h1>
    @if (resumen(); as r) { <p class="subtitulo-dato">Aportes iniciales: <strong>{{ r.totalInicial | currency: 'USD' }}</strong></p> }
    <!-- Pedido del propietario (01/01/2027): las tres acciones quedan a la vista al bajar, como en Ahorros y Créditos. -->
    <div class="acciones-principales acciones-fijas">
      <button type="button" [disabled]="!resumen()" (click)="abrir('OBLIGATORIO')"><lucide-icon [img]="iconos.CalendarCheck" [size]="18" aria-hidden="true" /> Pagar aportes</button>
      <button type="button" [disabled]="!resumen()" (click)="abrir('PERSONAL')"><lucide-icon [img]="iconos.TrendingUp" [size]="18" aria-hidden="true" /> Invertir</button>
      <button type="button" class="secundario" [disabled]="!resumen()" (click)="abrir('CAJA_CHICA')"><lucide-icon [img]="iconos.Receipt" [size]="18" aria-hidden="true" /> Pagar caja chica</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }

    @if (resumen(); as r) {
      <section class="seccion seccion-dividida">
        <h2 class="seccion-titulo">Valor total</h2>
        <p class="importe">{{ r.valorActual | currency: 'USD' }}</p>
        <p class="suave">{{ r.porcentaje | number: '1.2-4' }} % de la participación</p>
        <div class="tarjeta"><div class="importes mb-0">
          <div>Rendimiento mensual<ng-container *ngTemplateOutlet="porcentaje; context: { $implicit: r.rendimientoMes }" /></div>
          <div>Rendimiento anual<ng-container *ngTemplateOutlet="porcentaje; context: { $implicit: r.rendimientoAnio }" /></div>
        </div></div>
      </section>

      <section class="seccion seccion-dividida">
        <h2 class="seccion-titulo">Ganancias anuales</h2>
        <p class="importe">{{ r.gananciasAnio | currency: 'USD' }}</p>
        <div class="fila-dato">
          <span>De años anteriores, para retirar: <strong>{{ r.gananciasDisponibles | currency: 'USD' }}</strong></span>
          <!-- Bloqueado se sigue pudiendo pulsar: así explica por qué (pedido del propietario, 01/01/2027). -->
          <button type="button" [class.bloqueado]="bloqueo(r)" [attr.aria-disabled]="!!bloqueo(r)" (click)="pedirRetiro(r)">Retirar</button>
        </div>
        <div role="status">@if (explicacion(); as t) { <p class="alerta">{{ t }}</p> }</div>
        @if (r.obligacionesPendientes > 0) {
          <p class="error">Obligaciones vencidas: {{ r.obligacionesPendientes | currency: 'USD' }}.</p>
        }
      </section>

      <section class="seccion seccion-dividida">
        <h2 class="seccion-titulo">Aportes</h2>
        <div class="tarjeta"><div class="importes mb-0">
          <!-- Regla del propietario (01/01/2027): al terminar el año, los aportes mensuales se unen a los personales. -->
          <div>Mensuales de {{ r.periodoActual.slice(0, 4) }}<p class="importe">{{ r.obligatorioAnio | currency: 'USD' }}</p>
            @if (r.aportesAtrasados > 0) { <p class="indicador-alerta">{{ r.aportesAtrasados }} {{ r.aportesAtrasados === 1 ? 'aporte atrasado' : 'aportes atrasados' }}</p> }
          </div>
          <div>Personales<p class="importe">{{ r.totalPersonal + r.totalObligatorio - r.obligatorioAnio | currency: 'USD' }}</p></div>
          @if (r.compraventas !== 0) { <div>Compraventas de capital<p class="importe">{{ r.compraventas | currency: 'USD' }}</p></div> }
          <div>Caja chica de {{ r.periodoActual.slice(0, 4) }} (aparte de su fondo)<p class="importe">{{ r.cajaChicaAnio | currency: 'USD' }}</p></div>
        </div></div>
      </section>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }

    <!-- Pedido del propietario (06/12/2026): un solo informe de lo que ha entrado y salido de su fondo, en lugar de una
         tarjeta por mes con su valor al inicio y al cierre. -->
    <section class="seccion seccion-dividida">
    <h2 class="seccion-titulo">Historial de su fondo</h2>
    @if (movimientos().length) {
      <div class="tabla">
        <table>
          <thead><tr><th scope="col">Fecha</th><th scope="col">Concepto</th><th scope="col" class="num">Importe</th></tr></thead>
          <tbody>
            @for (v of visibles(); track v.i) {
              <tr>
                <td>{{ v.fecha | date: 'dd/MM/yyyy' : 'UTC' }}</td>
                <td>{{ tipo(v.tipo) }}</td>
                <td class="num">{{ v.importe > 0 ? '+' : '−' }}{{ abs(v.importe) | currency: 'USD' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (movimientos().length > porPagina) {
        <app-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="movimientos().length" (cambiar)="paginaPedida.set($event)" />
      }
    } @else if (periodos()) {
      <p class="vacio">Aún no hay movimientos en su fondo.</p>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }
    </section>

    <ng-template #porcentaje let-v>
      <p class="importe" [class.positivo]="v > 0" [class.negativo]="v < 0">{{ v === null ? '—' : (v > 0 ? '+' : '') + (v | number: '1.2-2') + ' %' }}</p>
    </ng-template>

    @if (resumen(); as r) {
      @switch (ventana()) {
        @case ('OBLIGATORIO') {
          <app-ventana titulo="Pagar aportes mensuales" [conDatos]="meses.conDatos()" (cerrada)="ventana.set(null)">
            <app-pago-meses #meses tipo="OBLIGATORIO" [importe]="r.aporteObligatorio" [soloElegir]="true" (elegido)="irAPagar({ concepto: 'APORTE_OBLIGATORIO', periodos: $event.periodos, medio: $event.medio })" />
          </app-ventana>
        }
        @case ('CAJA_CHICA') {
          <app-ventana titulo="Pagar caja chica" [conDatos]="meses.conDatos()" (cerrada)="ventana.set(null)">
            <app-pago-meses #meses tipo="CAJA_CHICA" [importe]="r.aporteCajaChica" [soloElegir]="true" (elegido)="irAPagar({ concepto: 'CAJA_CHICA', periodos: $event.periodos, medio: $event.medio })" />
          </app-ventana>
        }
        @case ('PERSONAL') {
          <app-ventana titulo="Invertir en mi fondo" [conDatos]="!!importe || !!origenDinero()" (cerrada)="ventana.set(null)">
            <form (ngSubmit)="irAPagar({ concepto: 'APORTE_PERSONAL', importe: importe!, medio: origenDinero() })">
              <label>Aporte personal (USD) <input type="number" min="0" step="1" name="personal" placeholder="0" [(ngModel)]="importe" /></label>
              <app-elegir-origen #origen [(valor)]="origenDinero" [importe]="importe" />
              <div class="dialogo-acciones"><button type="submit" [disabled]="!importe || importe <= 0 || !origen.listo()">Continuar al pago</button></div>
            </form>
          </app-ventana>
        }
        @case ('GANANCIAS') {
          <app-ventana titulo="Retirar ganancias" [conDatos]="!!importe" [ocupada]="enviando()" (cerrada)="ventana.set(null)">
            <form (ngSubmit)="retirar()">
              @if (explicacion(); as t) { <p class="alerta">{{ t }}</p> }
              <p>Puede retirar hasta <strong>{{ r.gananciasDisponibles | currency: 'USD' }}</strong>.</p>
              <label>Importe (USD) <input type="number" min="0" step="any" name="retiro" placeholder="0" [(ngModel)]="importe" /></label>
              <label>¿A dónde va?
                <select name="destino" [(ngModel)]="destino">
                  <option value="CUENTA">A mi cuenta principal</option>
                  <option value="APORTE_PERSONAL">A mis aportes personales</option>
                </select>
              </label>
              @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
              <div class="dialogo-acciones"><button type="submit" [disabled]="enviando() || !importe || importe <= 0 || importe > r.gananciasDisponibles">{{ enviando() ? 'Retirando…' : 'Retirar' }}</button></div>
            </form>
          </app-ventana>
        }
      }
    }
  `,
})
export class Inversiones implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly zona = inject(NgZone);

  protected readonly resumen = signal<ResumenSocio | null>(null);
  protected readonly periodos = signal<PeriodoParticipacion[] | null>(null);
  /** Todo lo que entró y salió del fondo, lo más reciente primero. */
  protected readonly movimientos = computed(() => (this.periodos() ?? []).flatMap((p) => p.variaciones)
    .map((v, i) => ({ ...v, i }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.i - a.i));
  protected readonly porPagina = POR_PAGINA;
  protected readonly paginaPedida = signal(0);
  protected readonly pagina = computed(() => Math.min(this.paginaPedida(), Math.max(0, Math.ceil(this.movimientos().length / POR_PAGINA) - 1)));
  protected readonly visibles = computed(() => this.movimientos().slice(this.pagina() * POR_PAGINA, (this.pagina() + 1) * POR_PAGINA));
  protected readonly explicacion = signal<string | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  /** Mientras una operación está en curso: evita el doble clic y deja ver que se está procesando. */
  protected readonly enviando = signal(false);

  protected readonly iconos = { CalendarCheck, Receipt, TrendingUp };
  protected readonly ventana = signal<'OBLIGATORIO' | 'CAJA_CHICA' | 'PERSONAL' | 'GANANCIAS' | null>(null);
  protected readonly origenDinero = signal<string | null>(null);
  protected importe: number | null = null;
  protected destino: 'CUENTA' | 'APORTE_PERSONAL' = 'CUENTA';

  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
    alCambiar(() => this.cargar());
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected tipo(codigo: string): string {
    return TIPOS[codigo] ?? codigo;
  }

  protected abs(valor: number): number {
    return Math.abs(valor);
  }

  protected abrir(ventana: 'OBLIGATORIO' | 'CAJA_CHICA' | 'PERSONAL' | 'GANANCIAS'): void {
    this.importe = null;
    this.destino = 'CUENTA';
    this.origenDinero.set(null);
    this.error.set(null);
    this.ventana.set(ventana);
  }

  /** Explica la regla durante 10 segundos y, si ya se puede, abre la ventana. */
  protected pedirRetiro(r: ResumenSocio): void {
    const motivo = this.bloqueo(r);
    this.explicacion.set(`${motivo ? motivo + '. ' : ''}${REGLA_RETIRO}`);
    clearTimeout(this.temporizador);
    // Fuera de la zona: la espera no cuenta como trabajo pendiente de la pantalla.
    this.zona.runOutsideAngular(() => (this.temporizador = setTimeout(() => this.explicacion.set(null), 10_000)));
    if (!motivo) {
      this.abrir('GANANCIAS');
    }
  }

  /** Por qué no se pueden retirar las ganancias; null si se puede. El servidor lo vuelve a comprobar. */
  protected bloqueo(r: ResumenSocio): string | null {
    return !r.retiroAutorizado ? 'El presidente aún no autoriza su retiro de este año'
      : r.obligacionesPendientes > 0 ? 'Póngase al día para retirar'
      : r.gananciasDisponibles <= 0 ? 'No tiene ganancias para retirar' : null;
  }

  /** La ventana solo recoge los datos: se paga en «Pagar». */
  protected irAPagar(pedido: { concepto: string; importe?: number; periodos?: string[]; medio: string | null }): void {
    this.router.navigateByUrl('/app/pagar', { state: pedido });
  }

  protected retirar(): void {
    const aviso = this.destino === 'CUENTA' ? 'Ganancias enviadas a su cuenta principal.' : 'Ganancias sumadas a sus aportes personales.';
    this.ejecutar(this.api.retirarGanancias(this.importe!, this.destino, this.clave), aviso, () => this.ventana.set(null));
  }

  private ejecutar(accion: Observable<unknown>, aviso: string, alTerminar?: () => void): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    accion.subscribe({
      next: () => {
        this.enviando.set(false);
        this.clave = crypto.randomUUID();
        this.aviso.set(aviso);
        alTerminar?.();
        this.cargar();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  private cargar(): void {
    // Por separado: cada parte aparece en cuanto llega. El resumen suele estar ya en memoria desde la pantalla de inicio.
    const fallo = (e: unknown) => this.error.set(mensajeDeError(e));
    this.api.miResumenSocio().subscribe({ next: (r) => this.resumen.set(r), error: fallo });
    this.api.miParticipacion().subscribe({ next: (p) => this.periodos.set(p), error: fallo });
  }
}
