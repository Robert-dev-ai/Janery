import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Banknote, BanknoteArrowDown, HandCoins, LucideAngularModule, PiggyBank, TrendingUp, Wallet } from 'lucide-angular';

import { AuthService } from '../../core/auth/auth';
import { Ahorro, ApiService, Credito, Cuenta, InteresPrincipal, MovimientoCuenta, ResumenSocio } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { Indicador } from '../../shared/components/indicador';
import { nombreConcepto } from '../../shared/utils/etiquetas';
import { mensajeDeError } from '../../shared/utils/errores';

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

@Component({
  selector: 'app-resumen',
  imports: [CurrencyPipe, DatePipe, Indicador, LucideAngularModule, RouterLink],
  template: `
    <div class="encabezado-pagina">
      <div class="titulo-cuenta">
        <h1>Resumen</h1>
        @if (cuenta(); as c) { <span>{{ c.numero }}</span> }
      </div>
      @if (cuenta(); as c) {
        <p class="saldo-titulo"><strong>{{ c.saldoDisponible | currency: 'USD' }}</strong></p>
      }
    </div>
    <div class="acciones-principales">
      <a class="boton" routerLink="/app/depositos"><lucide-icon [img]="iconos.BanknoteArrowDown" [size]="20" aria-hidden="true" /> Depositar</a>
      <a class="boton-claro" routerLink="/app/retiros"><lucide-icon [img]="iconos.Banknote" [size]="20" aria-hidden="true" /> Retirar</a>
    </div>
    @if (interes(); as i) {
      <!-- Decisión del propietario: la cuenta principal gana interés como un ahorro normal, sin pasar el dinero a un ahorro.
           Desde el 06/12/2026 va en una sola línea, debajo de Depositar y Retirar. -->
      <p class="linea-interes"
        [title]="'Interés de su cuenta principal, ' + i.tasaAnual + ' % anual. Corre cada día sobre su saldo; lo de este mes se libera el ' + (i.proximaLiberacion | date: 'dd/MM/yyyy' : 'UTC') + '.'">
        <span>Interés {{ i.tasaAnual }} %:</span>
        <span><strong>{{ i.acumulado | currency: 'USD' }}</strong> este mes</span>
        <span aria-hidden="true">·</span>
        <span><strong>{{ i.disponible | currency: 'USD' }}</strong> libre</span>
        @if (i.disponible >= 0.01) {
          <button type="button" class="enlace-boton" [disabled]="enviando()" (click)="retirarInteres()">Retirar interés</button>
        }
      </p>
    }
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }

    @if (cuenta(); as c) {
      <div class="rejilla-indicadores">
        <app-indicador titulo="Saldo disponible" ruta="/app/movimientos" [icono]="iconos.Wallet" [valor]="c.saldoDisponible | currency: 'USD'" enlace="Ver detallado" />
        <app-indicador titulo="Total en créditos" ruta="/app/creditos" tono="advertencia" [icono]="iconos.HandCoins" [valor]="totalDeuda() | currency: 'USD'" enlace="Ver detallado" [alerta]="alertaCreditos()" />
        <app-indicador titulo="Total en ahorros" ruta="/app/ahorros" [icono]="iconos.PiggyBank" [valor]="totalAhorros() | currency: 'USD'" enlace="Ver detallado" />
        @if (socio(); as s) {
          <app-indicador titulo="Fondo personal" ruta="/app/inversiones" tono="informacion" [icono]="iconos.TrendingUp" [valor]="s.valorActual | currency: 'USD'"
            enlace="Ver detallado" [dato]="porcentajeMes(s)" [alerta]="alertaAportes(s)" />
        }
      </div>
    } @else if (!error()) {
      <p class="cargando" role="status">Cargando…</p>
    }

    <section class="tarjeta">
      <div class="encabezado-tarjeta"><h2>Últimos movimientos</h2><a routerLink="/app/movimientos">Ver historial</a></div>
      @for (m of movimientos(); track m.id) {
        <div class="fila-dato">
          <div>
            <span>{{ concepto(m.concepto) }}</span>
            @if (m.detalle) { <p class="suave">{{ m.detalle }}</p> }
            <p class="suave">{{ m.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }}</p>
          </div>
          <strong class="num" [class.positivo]="m.sentido !== 'SALIDA'">{{ m.sentido === 'SALIDA' ? '−' : '+' }}{{ m.importe | currency: 'USD' }}</strong>
        </div>
      } @empty {
        <p class="suave">Aún no tiene movimientos.</p>
      }
    </section>
  `,
})
export class Resumen implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  protected readonly concepto = nombreConcepto;
  protected readonly iconos = { Banknote, BanknoteArrowDown, HandCoins, PiggyBank, TrendingUp, Wallet };
  protected readonly cuenta = signal<Cuenta | null>(null);
  protected readonly creditos = signal<Credito[]>([]);
  protected readonly ahorros = signal<Ahorro[]>([]);
  protected readonly movimientos = signal<MovimientoCuenta[]>([]);
  protected readonly socio = signal<ResumenSocio | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly interes = signal<InteresPrincipal | null>(null);
  protected readonly enviando = signal(false);
  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no pague dos veces.
  private clave: string = crypto.randomUUID();

  protected readonly totalDeuda = computed(() => this.creditos().filter((c) => c.estado === 'ACTIVO').reduce((t, c) => t + c.totalPendiente, 0));
  /** Letras atrasadas y su mora, según el backend; null si está al día. */
  protected readonly alertaCreditos = computed(() => {
    const letras = this.creditos().reduce((t, c) => t + c.letrasAtrasadas, 0);
    const mora = this.creditos().reduce((t, c) => t + c.moraPendiente, 0);
    return letras === 0 ? null : `${letras} ${letras === 1 ? 'letra atrasada' : 'letras atrasadas'}${mora > 0 ? ` · Mora ${USD.format(mora)}` : ''}`;
  });
  protected readonly totalAhorros = computed(() => this.ahorros().filter((a) => a.estado === 'ACTIVA').reduce((t, a) => t + a.saldo, 0));

  constructor() {
    alCambiar(() => this.ngOnInit());
  }

  ngOnInit(): void {
    const fallo = (e: unknown) => this.error.set(mensajeDeError(e));
    this.api.miCuenta().subscribe({ next: (c) => this.cuenta.set(c), error: fallo });
    this.api.miInteresPrincipal().subscribe({ next: (i) => this.interes.set(i), error: fallo });
    this.api.misCreditos().subscribe({
      next: (c) => this.creditos.set(c.filter((x) => x.estado === 'ACTIVO' || x.estado === 'SOLICITADO')),
      error: fallo,
    });
    this.api.misAhorros().subscribe({ next: (a) => this.ahorros.set(a), error: fallo });
    this.api.misMovimientos(0).subscribe({ next: (d) => this.movimientos.set(d.contenido.slice(0, 5)), error: fallo });
    if (this.auth.yo()?.esSocio) {
      this.api.miResumenSocio().subscribe({ next: (s) => this.socio.set(s), error: fallo });
    }
  }

  /** Cuánto rindió el fondo este mes; el signo dice si subió o bajó. */
  protected porcentajeMes(s: ResumenSocio): string | null {
    const r = s.rendimientoMes;
    return r === null || r === undefined ? null : `${r > 0 ? '+' : ''}${r} %`;
  }

  /** Solo los meses ya terminados: el mes en curso no está atrasado. */
  protected alertaAportes(s: ResumenSocio): string | null {
    const n = s.aportesAtrasados;
    return n > 0 ? `${n} ${n === 1 ? 'aporte atrasado' : 'aportes atrasados'}` : null;
  }

  protected retirarInteres(): void {
    this.error.set(null);
    this.aviso.set(null);
    this.enviando.set(true);
    this.api.retirarInteresPrincipal(this.clave).subscribe({
      next: () => {
        this.clave = crypto.randomUUID();
        this.enviando.set(false);
        this.aviso.set('Interés sumado al saldo de su cuenta principal.');
        this.ngOnInit();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
