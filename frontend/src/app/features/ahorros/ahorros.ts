import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Banknote, BanknoteArrowDown, LucideAngularModule, Plus } from 'lucide-angular';
import { Observable } from 'rxjs';

import { Ahorro, ApiService, Credito, ProductosAhorro } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { DialogoService } from '../../shared/components/dialogo';
import { ElegirOrigen } from '../../shared/components/elegir-origen';
import { Ventana } from '../../shared/components/ventana';
import { llevarADepositarSiFaltaSaldo, mensajeDeError } from '../../shared/utils/errores';
import { ModalidadPipe } from '../../shared/utils/modalidad.pipe';

@Component({
  selector: 'app-ahorros',
  imports: [ModalidadPipe, CurrencyPipe, DatePipe, DecimalPipe, ElegirOrigen, FormsModule, LucideAngularModule, Ventana],
  template: `
    <h1>Ahorros</h1>
    <!-- Pedido del propietario (01/01/2027): las tres acciones quedan a la vista al bajar por la pantalla. -->
    <div class="acciones-principales acciones-fijas">
      <button type="button" (click)="abrirMovimiento('deposito')"><lucide-icon [img]="iconos.BanknoteArrowDown" [size]="18" aria-hidden="true" /> Depositar</button>
      <button type="button" class="secundario" (click)="abrirMovimiento('retiro')"><lucide-icon [img]="iconos.Banknote" [size]="18" aria-hidden="true" /> Retirar</button>
      <button type="button" class="secundario" (click)="abrirNuevo('NORMAL')"><lucide-icon [img]="iconos.Plus" [size]="18" aria-hidden="true" /> Crear ahorro</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }

    <section class="total">
      <div>
        <h2>Total en ahorros</h2>
        <p class="total-importe">{{ total() | currency: 'USD' }}</p>
      </div>
      <p class="total-partes">
        <span>Normales<strong>{{ totalDe('NORMAL') | currency: 'USD' }}</strong></span>
        <span>Plazo fijo<strong>{{ totalDe('PLAZO_FIJO') | currency: 'USD' }}</strong></span>
        <span>Ahorro letras<strong>{{ totalLetras() | currency: 'USD' }}</strong></span>
      </p>
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Ahorros normales @if (productos(); as p) { <span class="titulo-dato">{{ p.tasaNormal | number: '1.0-4' }} % anual</span> }</h2>
      <div class="rejilla-dos">
        @for (a of normales(); track a.id) {
          <details class="tarjeta plegable">
            <summary>
              <div class="plegable-resumen">
                <h3 class="m-0">{{ a.nombre }} <span class="codigo">{{ a.codigo }}</span></h3>
                <p class="plegable-letra"><strong>{{ a.saldo | currency: 'USD' }}</strong></p>
                <p [title]="'Este mes lleva ' + (a.interesAcumulado | currency: 'USD') + ', que se libera el ' + (a.proximaLiberacion | date: 'dd/MM/yyyy' : 'UTC')">Interés para retirar: <strong>{{ a.interesDisponible | currency: 'USD' }}</strong></p>
              </div>
            </summary>
            <div class="plegable-detalle">
              @if (a.interesDisponible > 0) {
                <button type="button" class="secundario" [disabled]="enviando()" (click)="retirarInteres(a)">Pasar el interés a mi cuenta</button>
              }
              <div class="acciones">
                <button type="button" (click)="abrirMovimiento('deposito', a.id)">Depositar</button>
                <button type="button" class="secundario" [disabled]="a.saldo <= 0" (click)="abrirMovimiento('retiro', a.id)">Retirar</button>
              </div>
              @if (a.saldo > 0 || a.interesDisponible > 0) {
                <p class="suave mb-0">Para eliminar este ahorro, primero pase todo su dinero a su cuenta principal.</p>
              } @else {
                <button type="button" class="enlace-discreto" [disabled]="enviando()" (click)="eliminar(a)">Eliminar este ahorro</button>
              }
              @if (renombrando() === a.id) {
                <form class="acciones" (ngSubmit)="renombrar(a)">
                  <label class="flex-1">Nombre <input name="n{{ a.id }}" maxlength="100" [(ngModel)]="nuevoNombre" /></label>
                  <button type="submit" [disabled]="enviando() || !nuevoNombre.trim()">Guardar</button>
                  <button type="button" class="secundario" (click)="renombrando.set(null)">Cancelar</button>
                </form>
              } @else {
                <p class="mt-3"><button type="button" class="enlace-boton" (click)="empezarRenombrar(a)">Cambiar nombre</button></p>
              }
            </div>
          </details>
        } @empty {
          <div class="vacio lg:col-span-2">
            <p>No tiene ahorros normales.</p>
            <button type="button" (click)="abrirNuevo('NORMAL')">Ahorrar</button>
          </div>
        }
      </div>
    </section>

    <section class="seccion seccion-dividida">
      <div class="seccion-cabeza">
        <h2 class="seccion-titulo">Plazo fijo</h2>
        <button type="button" class="enlace-boton" aria-controls="plazos" [attr.aria-expanded]="verPlazos()" (click)="verPlazos.set(!verPlazos())">
          {{ verPlazos() ? 'Ocultar plazos ▴' : 'Ver plazos ▾' }}
        </button>
      </div>
      <ul id="plazos" class="plazos" [hidden]="!verPlazos()">
        @for (o of productos()?.plazos; track o.meses) {
          <li>{{ nombrePlazo(o.meses) }} <strong>{{ o.tasaAnual | number: '1.0-4' }} % anual</strong></li>
        }
      </ul>
      <div class="rejilla-dos">
        @for (a of plazos(); track a.id) {
          <details class="tarjeta plegable">
            <summary>
              <div class="plegable-resumen">
                <h3 class="m-0">{{ a.nombre }} <span class="codigo">{{ a.codigo }}</span></h3>
                <p class="plegable-letra"><strong>{{ a.saldo | currency: 'USD' }}</strong></p>
                <p class="suave">Termina el {{ a.venceEn | date: 'dd/MM/yyyy' : 'UTC' }}</p>
              </div>
            </summary>
            <div class="plegable-detalle">
              <p class="suave">A {{ a.plazoMeses }} meses, al {{ a.tasaAnual | number: '1.0-4' }} % anual.</p>
              <div class="importes">
                <div>Interés a recibir<p class="importe">{{ a.interesAlVencimiento | currency: 'USD' }}</p></div>
                <div>Total al terminar<p class="importe">{{ a.saldo + (a.interesAlVencimiento ?? 0) | currency: 'USD' }}</p></div>
              </div>
              <button type="button" [disabled]="enviando() || !a.retirable" (click)="liquidar(a)">
                {{ a.retirable ? 'Retirar todo a mi cuenta' : 'Disponible al terminar el contrato' }}
              </button>
              @if (renombrando() === a.id) {
                <form class="acciones" (ngSubmit)="renombrar(a)">
                  <label class="flex-1">Nombre <input name="n{{ a.id }}" maxlength="100" [(ngModel)]="nuevoNombre" /></label>
                  <button type="submit" [disabled]="enviando() || !nuevoNombre.trim()">Guardar</button>
                  <button type="button" class="secundario" (click)="renombrando.set(null)">Cancelar</button>
                </form>
              } @else {
                <p class="mt-3"><button type="button" class="enlace-boton" (click)="empezarRenombrar(a)">Cambiar nombre</button></p>
              }
            </div>
          </details>
        } @empty {
          <div class="vacio lg:col-span-2">
            <p>No tiene ahorros a plazo fijo.</p>
            <button type="button" (click)="abrirNuevo('PLAZO_FIJO')">Ahorrar a plazo fijo</button>
          </div>
        }
      </div>
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Ahorro letras</h2>
      <div class="rejilla-dos">
        @for (c of ahorrosLetras(); track c.id) {
          <details class="tarjeta plegable">
            <summary>
              <div class="plegable-resumen">
                <h3 class="m-0">Crédito {{ c.modalidad | modalidad }} <span class="codigo">{{ c.codigo }}</span></h3>
                <p class="plegable-letra"><strong>{{ c.ahorroLetras | currency: 'USD' }}</strong></p>
              </div>
            </summary>
            <div class="plegable-detalle">
              <div class="tabla">
                <table>
                  <thead><tr><th scope="col">Letra</th><th scope="col">Vence</th><th scope="col" class="num">Ahorro</th><th scope="col">Estado</th></tr></thead>
                  <tbody>
                    @for (l of c.cuotas; track l.numero) {
                      <tr>
                        <td>{{ l.numero }}</td>
                        <td>{{ l.vencimiento | date: 'dd/MM/yyyy' : 'UTC' }}</td>
                        <td class="num">{{ l.ahorroLetras | currency: 'USD' }}</td>
                        <td>{{ c.cuotasPagadas.includes(l.numero) ? 'Pagada' : 'Pendiente' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        } @empty {
          <p class="vacio lg:col-span-2">No tiene ahorro letras.</p>
        }
      </div>
    </section>

    @if (movimiento(); as tipo) {
      <app-ventana [titulo]="tipo === 'deposito' ? 'Depositar en un ahorro' : 'Retirar de un ahorro'" [conDatos]="movimientoConDatos()" [ocupada]="enviando()" (cerrada)="movimiento.set(null)">
        @if (cuentasPara(tipo).length) {
          <form (ngSubmit)="continuar(tipo)">
            <label>{{ tipo === 'deposito' ? '¿En qué ahorro?' : '¿De qué ahorro sale?' }}
              <select name="cuenta" [(ngModel)]="cuentaElegida">
                <option [ngValue]="null" disabled>Elija un ahorro</option>
                @for (a of cuentasPara(tipo); track a.id) {
                  <option [ngValue]="a.id">{{ a.nombre }} ({{ a.saldo | currency: 'USD' }})</option>
                }
              </select>
            </label>
            <label>Importe (USD) <input type="number" min="0" step="any" name="importeMovimiento" placeholder="0" [(ngModel)]="importeMovimiento" /></label>
            @if (tipo === 'retiro') {
              <label>¿A dónde va?
                <select name="destinoRetiro" [(ngModel)]="destinoRetiro">
                  <option value="BANCO">A mi banco</option>
                  <option value="CUENTA">A mi cuenta principal, al momento</option>
                </select>
              </label>
            }
            @if (tipo === 'deposito') { <app-elegir-origen #origen [(valor)]="origenDinero" [importe]="importeMovimiento" [excluir]="cuentaElegida" /> }
            @if (superaSaldo(tipo)) { <p class="error" role="alert">Ese ahorro no tiene tanto saldo.</p> }
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <div class="dialogo-acciones">
              <button type="submit" [disabled]="enviando() || !puedeContinuar(tipo) || (tipo === 'deposito' && !origenListo())">{{ tipo === 'deposito' ? 'Continuar al pago' : destinoRetiro === 'BANCO' ? 'Continuar al retiro' : 'Pasar a mi cuenta' }}</button>
            </div>
          </form>
        } @else {
          <p>{{ tipo === 'deposito' ? 'Aún no tiene ahorros normales en los que depositar.' : 'No tiene ahorros normales con saldo para retirar.' }}</p>
          @if (tipo === 'deposito') {
            <div class="dialogo-acciones"><button type="button" (click)="abrirNuevo('NORMAL')">Crear ahorro</button></div>
          }
        }
      </app-ventana>
    }

    @if (creando()) {
      <app-ventana titulo="Crear ahorro" [conDatos]="nuevoConDatos()" [ocupada]="enviando()" (cerrada)="creando.set(false)">
        <!-- Tras abrir uno, se confirma aquí mismo y el formulario no vuelve solo: el 03/12/2026 una persona abrió cinco
             ahorros vacíos seguidos porque el aviso quedaba fuera de la vista y el botón seguía listo. -->
        @if (abierto(); as nombreAbierto) {
          <p class="exito" role="status">Ahorro «{{ nombreAbierto }}» creado. Ya aparece en su lista.</p>
          <div class="dialogo-acciones"><button type="button" (click)="creando.set(false)">Listo</button></div>
        } @else {
          @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
          <form (ngSubmit)="crear()">
            <label>Tipo
              <select name="tipo" [ngModel]="tipo" (ngModelChange)="cambiarTipo($event)">
                <option value="NORMAL">Ahorro normal</option>
                <option value="PLAZO_FIJO">Plazo fijo</option>
              </select>
            </label>
            <label>Nombre <input name="nombre" maxlength="100" [(ngModel)]="nombre" /></label>
            @if (tipo === 'PLAZO_FIJO') {
              <p class="suave">El dinero sale de su cuenta principal y no se puede retirar hasta terminar el plazo.</p>
              <label>Importe (USD) <input type="number" min="0" step="any" name="importe" [(ngModel)]="importe" /></label>
              <label>Plazo
                <select name="plazo" [(ngModel)]="plazo">
                  @for (o of productos()?.plazos; track o.meses) {
                    <option [ngValue]="o.meses">{{ nombrePlazo(o.meses) }}: {{ o.tasaAnual | number: '1.0-4' }} % anual</option>
                  }
                </select>
              </label>
            }
            <div class="dialogo-acciones">
              <button type="submit" [disabled]="enviando() || !nombre.trim() || (tipo === 'PLAZO_FIJO' && (!importe || !plazo))">{{ enviando() ? 'Creando…' : 'Crear ahorro' }}</button>
            </div>
          </form>
        }
      </app-ventana>
    }
  `,
})
export class Ahorros implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly dialogo = inject(DialogoService);

  protected readonly iconos = { Banknote, BanknoteArrowDown, Plus };
  protected readonly ahorros = signal<Ahorro[]>([]);
  protected readonly ahorrosLetras = signal<Credito[]>([]);
  protected readonly productos = signal<ProductosAhorro | null>(null);
  protected readonly activos = computed(() => this.ahorros().filter((a) => a.estado === 'ACTIVA'));
  protected readonly normales = computed(() => this.activos().filter((a) => a.tipo === 'NORMAL'));
  protected readonly plazos = computed(() => this.activos().filter((a) => a.tipo === 'PLAZO_FIJO'));
  protected readonly totalLetras = computed(() => this.ahorrosLetras().reduce((t, c) => t + (c.ahorroLetras ?? 0), 0));
  protected readonly total = computed(() => this.activos().reduce((t, a) => t + a.saldo, 0) + this.totalLetras());
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  /** Mientras una operación está en curso: evita el doble clic y deja ver que se está procesando. */
  protected readonly enviando = signal(false);
  protected readonly renombrando = signal<number | null>(null);
  /** Nombre del ahorro recién creado: mientras tanto, el formulario queda cerrado. */
  protected readonly abierto = signal<string | null>(null);
  protected readonly creando = signal(false);
  protected readonly movimiento = signal<'deposito' | 'retiro' | null>(null);
  protected readonly verPlazos = signal(false);

  protected cuentaElegida: number | null = null;
  protected importeMovimiento: number | null = null;
  protected destinoRetiro: 'BANCO' | 'CUENTA' = 'BANCO';
  private cuentaInicial: number | null = null;
  protected readonly origenDinero = signal<string | null>(null);
  private readonly origen = viewChild<ElegirOrigen>('origen');
  protected readonly origenListo = computed(() => this.origen()?.listo() ?? false);

  protected tipo = 'NORMAL';
  protected nombre = '';
  protected nuevoNombre = '';
  protected importe: number | null = null;
  protected plazo: number | null = null;

  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();

  constructor() {
    alCambiar(() => {
      this.cargar();
      this.cargarLetras();
    });
    // Las tasas y los plazos se cambian en Parámetros: se ven al momento.
    alCambiar(() => this.cargarProductos(), ['PARAMETROS']);
  }

  ngOnInit(): void {
    this.cargar();
    this.cargarLetras();
    this.cargarProductos();
  }

  private cargarProductos(): void {
    this.api.productosAhorro().subscribe({ next: (p) => this.productos.set(p), error: (e) => this.error.set(mensajeDeError(e)) });
  }

  /** Solo los créditos vigentes: al terminar, ese dinero ya volvió a la cuenta principal. */
  private cargarLetras(): void {
    this.api.misCreditos().subscribe({
      next: (c) => this.ahorrosLetras.set(c.filter((x) => x.familia === 'LETRAS' && x.estado === 'ACTIVO')),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected totalDe(tipo: string): number {
    return this.activos().filter((a) => a.tipo === tipo).reduce((t, a) => t + a.saldo, 0);
  }

  protected nombrePlazo(meses: number): string {
    return meses === 24 ? '2 años' : `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  }

  /** Desde un ahorro llega ya elegido; con uno solo no hay nada que elegir. */
  protected abrirMovimiento(tipo: 'deposito' | 'retiro', cuenta?: number): void {
    const cuentas = this.cuentasPara(tipo);
    this.cuentaInicial = cuenta ?? (cuentas.length === 1 ? cuentas[0].id : null);
    this.cuentaElegida = this.cuentaInicial;
    this.importeMovimiento = null;
    this.destinoRetiro = 'BANCO';
    this.origenDinero.set(null);
    this.error.set(null);
    this.movimiento.set(tipo);
  }

  /** Un plazo fijo no admite depósitos ni retiros parciales; solo se retira de donde hay saldo. */
  protected cuentasPara(tipo: 'deposito' | 'retiro'): Ahorro[] {
    return tipo === 'deposito' ? this.normales() : this.normales().filter((a) => a.saldo > 0);
  }

  protected movimientoConDatos(): boolean {
    return !!this.importeMovimiento || this.origenDinero() !== null || this.cuentaElegida !== this.cuentaInicial;
  }

  protected superaSaldo(tipo: 'deposito' | 'retiro'): boolean {
    const cuenta = this.normales().find((a) => a.id === this.cuentaElegida);
    return tipo === 'retiro' && !!cuenta && (this.importeMovimiento ?? 0) > cuenta.saldo;
  }

  protected puedeContinuar(tipo: 'deposito' | 'retiro'): boolean {
    return this.cuentasPara(tipo).some((a) => a.id === this.cuentaElegida) && (this.importeMovimiento ?? 0) > 0 && !this.superaSaldo(tipo);
  }

  /** La ventana recoge los datos: el dinero se paga en «Pagar» o se pide en «Retirar dinero». Solo pasarlo a la cuenta principal se hace aquí. */
  protected continuar(tipo: 'deposito' | 'retiro'): void {
    if (!this.puedeContinuar(tipo)) {
      return;
    }
    const [ahorro, importe] = [this.cuentaElegida!, this.importeMovimiento!];
    if (tipo === 'deposito') {
      this.router.navigateByUrl('/app/pagar', { state: { concepto: `A:${ahorro}`, importe, medio: this.origenDinero() } });
    } else if (this.destinoRetiro === 'BANCO') {
      this.router.navigateByUrl('/app/retiros', { state: { ahorro, importe } });
    } else {
      this.ejecutar(this.api.retirarAhorro(ahorro, importe, this.clave), 'Dinero enviado a su cuenta principal.', '', () => this.movimiento.set(null));
    }
  }

  /** Abre la ventana con el tipo elegido y un nombre propuesto. */
  protected abrirNuevo(tipo: string): void {
    this.movimiento.set(null);
    this.abierto.set(null);
    this.error.set(null);
    this.tipo = tipo;
    this.nombre = this.nombrePropuesto(tipo);
    this.importe = null;
    this.plazo = null;
    this.creando.set(true);
  }

  protected nuevoConDatos(): boolean {
    return !this.abierto() && (this.nombre !== this.nombrePropuesto(this.tipo) || !!this.importe || !!this.plazo);
  }

  protected cambiarTipo(tipo: string): void {
    const propuesto = this.nombrePropuesto(this.tipo);
    this.tipo = tipo;
    if (!this.nombre.trim() || this.nombre === propuesto) {
      this.nombre = this.nombrePropuesto(tipo);
    }
  }

  private nombrePropuesto(tipo: string): string {
    const cantidad = this.activos().filter((a) => a.tipo === tipo).length + 1;
    return tipo === 'NORMAL' ? `Mi ahorro ${cantidad}` : `Mi plazo fijo ${cantidad}`;
  }

  protected crear(): void {
    const nombre = this.nombre.trim();
    const tipo = this.tipo;
    const accion = tipo === 'NORMAL'
      ? this.api.crearAhorroNormal(nombre, this.clave)
      : this.api.crearPlazoFijo(nombre, this.importe!, this.plazo!, this.clave);
    this.ejecutar(accion, 'Ahorro creado.', 'abrir este plazo fijo', () => {
      this.abierto.set(nombre);
    });
  }

  protected empezarRenombrar(a: Ahorro): void {
    this.nuevoNombre = a.nombre;
    this.renombrando.set(a.id);
  }

  protected renombrar(a: Ahorro): void {
    this.ejecutar(this.api.renombrarAhorro(a.id, this.nuevoNombre.trim()), 'Nombre cambiado.', '', () => this.renombrando.set(null));
  }

  protected async eliminar(a: Ahorro): Promise<void> {
    const pendiente = a.interesAcumulado > 0 ? ` El interés de este mes (${a.interesAcumulado} USD) aún no se libera y se perderá.` : '';
    if (await this.dialogo.confirmar(`¿Eliminar el ahorro «${a.nombre}»?${pendiente}`, 'Eliminar ahorro', true)) {
      this.ejecutar(this.api.eliminarAhorro(a.id), 'Ahorro eliminado.', '');
    }
  }

  protected retirarInteres(a: Ahorro): void {
    this.ejecutar(this.api.retirarInteresAhorro(a.id, this.clave), 'Interés enviado a su cuenta principal.', '');
  }

  protected liquidar(a: Ahorro): void {
    this.ejecutar(this.api.retirarAhorro(a.id, null, this.clave), 'Plazo fijo liquidado en su cuenta principal.', '');
  }

  private ejecutar(accion: Observable<unknown>, aviso: string, para: string, alTerminar?: () => void): void {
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
        if (!para || !llevarADepositarSiFaltaSaldo(e, this.router, para)) {
          this.error.set(mensajeDeError(e));
        }
      },
    });
  }

  private cargar(): void {
    this.api.misAhorros().subscribe({
      next: (a) => this.ahorros.set(a),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
}
