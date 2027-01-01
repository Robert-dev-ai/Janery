import { CurrencyPipe, DatePipe, formatCurrency, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CalendarCheck, CircleCheck, HandCoins, LucideAngularModule, LucideIconData, PiggyBank, Receipt, TrendingUp, Wallet } from 'lucide-angular';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap } from 'rxjs';

import { AuthService } from '../../core/auth/auth';
import { Ahorro, ApiService, DestinoPago, MesAporte, OpcionesPago, PersonaPago, SolicitudDeposito } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { AdjuntarComprobante } from '../../shared/components/adjuntar-comprobante';
import { Ayuda } from '../../shared/components/ayuda';
import { DialogoService } from '../../shared/components/dialogo';
import { Estado } from '../../shared/components/estado';
import { Paginador } from '../../shared/components/paginador';
import { Ventana } from '../../shared/components/ventana';
import { nombreFamilia, nombreModalidad } from '../../shared/utils/etiquetas';
import { mensajeDeError } from '../../shared/utils/errores';
import { sumar } from '../socios/hojas';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const POR_PAGINA = 20;

interface Linea {
  /** Persona y concepto: cada cosa va una sola vez en la lista, y volver a elegirla la cambia. */
  clave: string;
  destino: DestinoPago;
  para: string;
  concepto: string;
  importe: number;
}

/** Algo que se puede pagar. Con `rapido`, entra a la lista con un solo toque. */
interface Opcion {
  /** «C:<id>» un crédito, «A:<id>» un ahorro, APORTE_OBLIGATORIO, APORTE_PERSONAL, CAJA_CHICA o CUENTA. */
  concepto: string;
  titulo: string;
  detalle: string;
  icono: LucideIconData;
  rapido: { importe: number; periodos?: string[] } | null;
  /** Ya no queda nada por pagar. */
  completo?: boolean;
}

interface Origen {
  valor: string;
  nombre: string;
  saldo: number;
  alcanza: boolean;
}

/**
 * Separa la lista en lo que se paga con saldo y lo que va por transferencia. Los aportes no se parten: primero los meses
 * completos que alcanzan, y lo que queda va a letras y depósitos, que sí admiten una parte. Cuenta en centavos.
 */
function repartir(lineas: Linea[], pagables: Linea[], pedido: number) {
  let queda = Math.round(pedido * 100);
  const desdeSaldo = new Map<string, DestinoPago>();
  for (const l of pagables) {
    const meses = l.destino.periodos;
    if (meses?.length) {
      const porMes = Math.round(l.importe * 100) / meses.length;
      const caben = Math.min(meses.length, Math.floor(queda / porMes));
      if (caben > 0) {
        desdeSaldo.set(l.clave, { ...l.destino, periodos: meses.slice(0, caben) });
        queda -= caben * porMes;
      }
    }
  }
  for (const l of pagables) {
    if (!l.destino.periodos?.length && queda > 0) {
      const parte = Math.min(queda, Math.round(l.importe * 100));
      desdeSaldo.set(l.clave, { ...l.destino, importe: parte / 100 });
      queda -= parte;
    }
  }
  const porTransferencia = lineas.flatMap((l): DestinoPago[] => {
    const pagado = desdeSaldo.get(l.clave);
    if (!pagado) {
      return [l.destino];
    }
    if (l.destino.periodos?.length) {
      const periodos = l.destino.periodos.filter((m) => !pagado.periodos!.includes(m));
      return periodos.length ? [{ ...l.destino, periodos }] : [];
    }
    const resto = Math.round(l.importe * 100) - Math.round(pagado.importe! * 100);
    return resto > 0 ? [{ ...l.destino, importe: resto / 100 }] : [];
  });
  const conSaldo = (Math.round(pedido * 100) - queda) / 100;
  return { desdeSaldo: [...desdeSaldo.values()], porTransferencia, conSaldo,
    transferencia: Math.round((sumar(lineas.map((l) => l.importe)) - conSaldo) * 100) / 100 };
}

const dinero = (v: number): string => formatCurrency(v, 'en-US', '$');

/**
 * Pagar de una vez cuotas, ahorros y aportes. Un cliente paga lo suyo; un socio también lo de otras personas. Son dos pasos
 * (pedido del propietario, 01/01/2027: la pantalla más sencilla posible): tocar lo que se paga y, en «Continuar», elegir con
 * qué dinero. Por transferencia el comprobante es obligatorio y se paga cuando el personal confirma; lo propio también se
 * paga al momento con el saldo. El efectivo se paga en la ventanilla (decisión del propietario, 06/12/2026).
 */
@Component({
  selector: 'app-pagar',
  imports: [AdjuntarComprobante, Ayuda, CurrencyPipe, DatePipe, Estado, FormsModule, LucideAngularModule, NgTemplateOutlet, Paginador, Ventana],
  template: `
    <h1>Pagar</h1>
    @if (error() && !ventana()) { <p class="error" role="alert">{{ error() }}</p> }

    <!-- Decisión del propietario: solo los socios pagan lo de otras personas. -->
    @if (esSocio()) {
      <div class="pestanas" role="tablist" aria-label="De quién es el pago">
        <button type="button" role="tab" [class.activo]="!paraOtra()" [attr.aria-selected]="!paraOtra()" (click)="paraMi()">Mis pagos</button>
        <button type="button" role="tab" [class.activo]="paraOtra()" [attr.aria-selected]="paraOtra()" (click)="paraOtraPersona()">De terceros</button>
      </div>
    }

    <section class="seccion seccion-dividida">
      <app-ayuda titulo="¿Qué va a pagar?" claseTitulo="seccion-titulo" [segundos]="20">
        Toque Agregar en todo lo que quiera pagar y luego Continuar. Con el saldo de su cuenta o de un ahorro se paga al momento;
        por transferencia, cuando tesorería confirme que recibió el dinero. También puede pagar una parte con su saldo y el resto
        por transferencia. En efectivo se paga en la ventanilla de tesorería.
      </app-ayuda>

      @if (paraOtra() && !opciones()) {
        <form (ngSubmit)="buscar()">
          <label>¿De quién? <input type="search" name="buscar" placeholder="Nombre (3 letras o más) o cédula" [(ngModel)]="texto" (ngModelChange)="alEscribir($event)" /></label>
        </form>
        @for (p of resultados(); track p.usuarioId) {
          <div class="opcion-pago">
            <span class="opcion-texto"><strong>{{ p.nombre }}</strong></span>
            <button type="button" (click)="elegirPersona(p)">Elegir</button>
          </div>
        } @empty {
          @if (buscado()) { <p class="vacio">Nadie con cuenta activa coincide con la búsqueda.</p> }
        }
      }

      @if (opciones(); as o) {
        @if (paraOtra()) {
          <div class="encabezado-tarjeta">
            <p class="m-0">Para <strong>{{ o.nombre }}</strong></p>
            <button type="button" class="enlace-boton" (click)="otraPersona()">Cambiar de persona</button>
          </div>
        }
        @for (x of disponibles(); track x.concepto) {
          @let puesta = enLista(x.concepto);
          <div class="opcion-pago" [class.elegida]="puesta">
            <lucide-icon [img]="puesta ? iconos.CircleCheck : x.icono" [size]="22" aria-hidden="true" />
            <span class="opcion-texto">
              <strong>{{ x.titulo }}</strong>
              <small>{{ x.detalle }}</small>
              @if (x.rapido && !puesta) {
                <button type="button" class="enlace-boton" [attr.aria-label]="(esPorMeses(x.concepto) ? 'Elegir meses: ' : 'Otro importe: ') + x.titulo" (click)="abrir(x)">{{ esPorMeses(x.concepto) ? 'Elegir meses' : 'Otro importe' }}</button>
              }
            </span>
            @if (puesta) {
              <button type="button" class="secundario" [attr.aria-label]="'Cambiar ' + x.titulo" (click)="abrir(x)">{{ puesta.importe | currency: 'USD' }}<small>Cambiar</small></button>
            } @else if (!x.completo) {
              <button type="button" [attr.aria-label]="'Agregar ' + x.titulo" (click)="x.rapido ? agregarRapido(x) : abrir(x)">Agregar@if (x.rapido) { <small>{{ x.rapido.importe | currency: 'USD' }}</small> }</button>
            }
          </div>
        }
      } @else if (cargandoOpciones()) {
        <p class="cargando" role="status">Cargando…</p>
      }
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Transferencias enviadas</h2>
      @if (pagos(); as lista) {
        @for (s of pagosVisibles(); track s.id) {
          <details class="tarjeta plegable">
            <summary>
              <div class="plegable-resumen">
                <div class="encabezado-tarjeta"><strong>{{ s.importe | currency: 'USD' }}</strong><app-estado [valor]="s.estado" /></div>
                <p class="suave">{{ s.fecha | date: 'dd/MM/yyyy HH:mm' : 'America/Guayaquil' }} · <span class="codigo">{{ s.codigo }}</span></p>
              </div>
            </summary>
            <div class="plegable-detalle">
              @for (d of s.destinos; track $index) {
                <div class="fila-dato"><span>{{ d.descripcion }}</span><strong class="num">{{ d.importe | currency: 'USD' }}</strong></div>
              }
              @if (s.motivo) { <p class="suave">{{ s.motivo }}</p> }
              @if (s.estado === 'PENDIENTE') {
                <button type="button" class="secundario" (click)="cancelar(s)">Cancelar pago</button>
              }
            </div>
          </details>
        } @empty {
          <p class="vacio">Aún no ha hecho pagos desde aquí.</p>
        }
        @if (lista.length > porPagina) {
          <app-paginador [pagina]="pagina()" [tamano]="porPagina" [total]="lista.length" (cambiar)="pagina.set($event)" />
        }
      } @else {
        <p class="cargando" role="status">Cargando…</p>
      }
    </section>

    <!-- Siempre a la vista: cuánto va y el único paso que falta. -->
    @if (lineas().length) {
      <div class="barra-pago">
        <p aria-live="polite">{{ lineas().length }} {{ lineas().length === 1 ? 'pago' : 'pagos' }}<strong>{{ total() | currency: 'USD' }}</strong></p>
        <button type="button" (click)="continuar()">Continuar</button>
      </div>
    }

    @switch (ventana()) {
      @case ('IMPORTE') {
        @if (editando(); as x) {
          <app-ventana [titulo]="x.titulo" (cerrada)="ventana.set(null)">
            <form (ngSubmit)="agregar()">
              @if (porMeses()) {
                <div class="meses" role="group" aria-label="Meses a pagar">
                  @for (m of opciones()?.meses; track m.periodo) {
                    <label [class.pagado]="mesPagado(m)">
                      <input type="checkbox" [disabled]="mesPagado(m)" [checked]="mesPagado(m) || meses().has(m.periodo)" (change)="alternarMes(m.periodo)" />
                      {{ etiquetaMes(m.periodo) }}@if (mesPagado(m)) { ✓ }
                    </label>
                  }
                </div>
                <button type="button" class="enlace-boton mb-3" (click)="elegirTodos()">Elegir todo el año</button>
              } @else {
                <label>Importe (USD) <input type="number" min="0" step="1" name="importe" placeholder="0" [(ngModel)]="importe" /></label>
                @if (creditoElegido(); as c) {
                  @if (excede()) {
                    <p class="error" role="alert">Es más de lo que debe: {{ c.totalPendiente | currency: 'USD' }}.</p>
                  } @else {
                    <p class="suave">{{ c.familia === 'EMERGENTE_CLIENTE' ? 'Si paga más que el interés, lo que sobra baja el capital.' : 'Si paga más que la letra, lo que sobra adelanta las siguientes.' }}</p>
                  }
                }
              }
              <div class="dialogo-acciones">
                @if (enLista(x.concepto); as l) { <button type="button" class="secundario" (click)="quitar(l); ventana.set(null)">Quitar</button> }
                <button type="submit" [disabled]="!puedeAgregar()">{{ enLista(x.concepto) ? 'Guardar' : 'Agregar' }}@if (puedeAgregar()) { {{ importeElegido() | currency: 'USD' }} }</button>
              </div>
            </form>
          </app-ventana>
        }
      }
      @case ('PAGO') {
        <app-ventana [titulo]="'Pagar ' + (total() | currency: 'USD')" [conDatos]="!!comprobante()" [ocupada]="enviando()" (cerrada)="cerrarPago()">
          <form (ngSubmit)="enviar()">
            <ng-container *ngTemplateOutlet="detalle; context: { $implicit: lineas(), quitar: !enviando() }" />
            <p class="mt-4 mb-2 font-semibold">¿Con qué dinero paga?</p>
            <div role="radiogroup" aria-label="Con qué dinero paga">
              <!-- Decisión del propietario: lo propio se paga también con el saldo; lo de otras personas, no. -->
              @for (f of origenes(); track f.valor) {
                <label class="opcion-pago" [class.elegida]="medio() === f.valor && f.alcanza" [class.apagada]="!f.alcanza">
                  <input type="radio" name="medio" [value]="f.valor" [disabled]="!f.alcanza || enviando()" [checked]="medio() === f.valor && f.alcanza" (change)="medio.set(f.valor)" />
                  <span class="opcion-texto"><strong>{{ f.nombre }}</strong><small>{{ f.saldo | currency: 'USD' }} · {{ f.alcanza ? 'se paga al momento' : 'no alcanza' }}</small></span>
                </label>
              }
              <label class="opcion-pago" [class.elegida]="porTransferencia()">
                <input type="radio" name="medio" value="TRANSFERENCIA" [disabled]="enviando()" [checked]="porTransferencia()" (change)="medio.set('TRANSFERENCIA')" />
                <span class="opcion-texto"><strong>Transferencia</strong><small>Con la foto o el PDF del comprobante</small></span>
              </label>
              @if (fuentes().length) {
                <label class="opcion-pago" [class.elegida]="enDosPartes()">
                  <input type="radio" name="medio" value="MIXTO" [disabled]="enviando()" [checked]="enDosPartes()" (change)="elegirDosPartes()" />
                  <span class="opcion-texto"><strong>Mi saldo y transferencia</strong><small>Una parte ahora y el resto por transferencia</small></span>
                </label>
              }
            </div>
            @if (enDosPartes()) {
              @if (fuentes().length > 1) {
                <label>¿De dónde sale la primera parte?
                  <select name="fuente" [ngModel]="fuente().valor" (ngModelChange)="elegirFuente($event)">
                    @for (f of fuentes(); track f.valor) { <option [value]="f.valor">{{ f.nombre }} ({{ f.saldo | currency: 'USD' }})</option> }
                  </select>
                </label>
              }
              <label>¿Cuánto de {{ fuente().nombre.replace('Mi', 'su') }}? (USD)
                <input type="number" min="0" step="1" name="deSaldo" placeholder="0" [ngModel]="deSaldo()" (ngModelChange)="deSaldo.set($event)" />
              </label>
              @if (reparto(); as r) {
                <div class="fila-dato fila-pago"><div><strong>Con su saldo</strong><small class="suave">Se paga ahora</small></div><strong class="num">{{ r.conSaldo | currency: 'USD' }}</strong></div>
                <div class="fila-dato fila-pago mb-3"><div><strong>Por transferencia</strong><small class="suave">Cuando tesorería confirme</small></div><strong class="num">{{ r.transferencia | currency: 'USD' }}</strong></div>
                @if (r.conSaldo < (deSaldo() ?? 0)) { <p class="suave">Los aportes se pagan por meses completos; por eso se usa un poco menos.</p> }
              } @else if (deSaldo()) {
                <p class="error" role="alert">{{ avisoReparto() }}</p>
              }
            }
            @if (porTransferencia() || reparto()) {
              <app-adjuntar-comprobante [etiqueta]="'Comprobante' + (reparto() ? ' de ' + (reparto()!.transferencia | currency: 'USD') : '') + ' (obligatorio)'" [(archivo)]="comprobante" [ocupado]="enviando()" />
            }
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button type="submit" class="boton-pagar" [disabled]="!listoParaEnviar() || enviando()">
              {{ enviando() ? 'Un momento…' : (porTransferencia() || enDosPartes() ? 'Enviar pago de ' : 'Pagar ') + (total() | currency: 'USD') }}
            </button>
          </form>
        </app-ventana>
      }
      @case ('LISTO') {
        @if (hecho(); as h) {
          <app-ventana [titulo]="h.titulo" (cerrada)="ventana.set(null)">
            <div class="pago-hecho" role="status">
              <lucide-icon [img]="iconos.CircleCheck" [size]="56" aria-hidden="true" />
              <p class="importe">{{ h.total | currency: 'USD' }}</p>
              <p>{{ h.texto }}</p>
            </div>
            <ng-container *ngTemplateOutlet="detalle; context: { $implicit: h.lineas, quitar: false }" />
          </app-ventana>
        }
      }
    }

    <ng-template #detalle let-lista let-quitar="quitar">
      @for (l of lista; track l.clave) {
        <div class="fila-dato fila-pago">
          <div><strong>{{ l.concepto }}</strong>@if (l.para !== 'Yo') { <small class="suave">Para {{ l.para }}</small> }</div>
          <span class="num">{{ l.importe | currency: 'USD' }}
            @if (quitar) { <button type="button" class="enlace-boton" [attr.aria-label]="'Quitar ' + l.concepto" (click)="quitarDelPago(l)">Quitar</button> }
          </span>
        </div>
      }
    </ng-template>
  `,
})
export class Pagar implements OnInit {
  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);
  private readonly busquedas = new Subject<string>();
  /** Lo que se le puede pagar a cada persona ya consultada: no cambia hasta que el personal confirme un pago. */
  private readonly cache = new Map<number | 'yo', OpcionesPago>();

  private readonly auth = inject(AuthService);
  protected readonly esSocio = computed(() => !!this.auth.yo()?.esSocio);
  protected readonly paraOtra = signal(false);
  protected readonly resultados = signal<PersonaPago[]>([]);
  protected readonly buscado = signal(false);
  protected readonly opciones = signal<OpcionesPago | null>(null);
  protected readonly cargandoOpciones = signal(false);
  protected readonly concepto = signal('');
  protected readonly meses = signal(new Set<string>());
  protected readonly lineas = signal<Linea[]>([]);
  protected readonly pagos = signal<SolicitudDeposito[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly iconos = { CircleCheck };
  protected readonly ventana = signal<'IMPORTE' | 'PAGO' | 'LISTO' | null>(null);
  protected readonly editando = signal<Opcion | null>(null);
  protected readonly hecho = signal<{ titulo: string; texto: string; total: number; lineas: Linea[] } | null>(null);
  protected readonly porPagina = POR_PAGINA;
  protected readonly pagina = signal(0);
  protected readonly pagosVisibles = computed(() => (this.pagos() ?? []).slice(this.pagina() * POR_PAGINA, (this.pagina() + 1) * POR_PAGINA));

  protected readonly total = computed(() => sumar(this.lineas().map((l) => l.importe)));
  protected readonly porMeses = computed(() => this.esPorMeses(this.concepto()));
  protected readonly importeMeses = computed(() => this.meses().size * this.porMes(this.concepto()));
  protected readonly creditoElegido = computed(() =>
    this.concepto().startsWith('C:') ? this.opciones()?.creditos.find((c) => c.id === Number(this.concepto().slice(2))) ?? null : null);

  /** Todo lo que se le puede pagar a la persona, lo más común primero. */
  protected readonly disponibles = computed<Opcion[]>(() => {
    const o = this.opciones();
    if (!o) {
      return [];
    }
    const porMes = (concepto: string, titulo: string, icono: LucideIconData): Opcion => {
      const mes = o.meses.find((m) => !(concepto === 'CAJA_CHICA' ? m.cajaChicaPagado : m.obligatorioPagado));
      const importe = this.porMes(concepto);
      return { concepto, titulo, icono, completo: !mes, detalle: mes ? `${this.etiquetaMes(mes.periodo)} · ${dinero(importe)} por mes` : 'Todo el año está pagado',
        rapido: mes ? { importe, periodos: [mes.periodo] } : null };
    };
    return [
      ...o.creditos.map((c): Opcion => ({
        concepto: `C:${c.id}`,
        titulo: `${nombreFamilia(c.familia)}${c.modalidad ? ' ' + nombreModalidad(c.modalidad).toLowerCase() : ''}`,
        detalle: `${c.codigo} · ${c.valorLetra && c.proximaLetra && c.proximaLetra !== c.valorLetra
          ? `Faltan ${dinero(c.proximaLetra)} de la letra de ${dinero(c.valorLetra)}` : `Debe ${dinero(c.totalPendiente)}`}`,
        icono: HandCoins,
        rapido: c.proximaLetra ? { importe: c.proximaLetra } : null,
      })),
      ...(o.socio ? [
        porMes('APORTE_OBLIGATORIO', 'Aporte mensual', CalendarCheck),
        porMes('CAJA_CHICA', 'Caja chica', Receipt),
        { concepto: 'APORTE_PERSONAL', titulo: 'Aporte personal', detalle: 'Invertir en el fondo', icono: TrendingUp, rapido: null },
      ] : []),
      ...o.ahorros.map((a): Opcion => ({ concepto: `A:${a.id}`, titulo: `Ahorro «${a.nombre}»`, detalle: 'Depositar al ahorro', icono: PiggyBank, rapido: null })),
      { concepto: 'CUENTA', titulo: 'Cuenta principal', detalle: 'Depositar a la cuenta', icono: Wallet, rapido: null },
    ];
  });

  protected texto = '';
  protected importe: number | null = null;
  /** TRANSFERENCIA, CUENTA o AHORRO:<id>; null hasta que se elige. */
  protected readonly medio = signal<string | null>(null);
  private readonly saldoCuenta = signal(0);
  private readonly ahorrosNormales = signal<Ahorro[]>([]);
  protected readonly soloMio = computed(() => this.lineas().length > 0 && this.lineas().every((l) => l.para === 'Yo'));
  /** Lo propio se puede pagar con saldo, pero no con el de la misma cuenta o ahorro en que se deposita. */
  protected readonly origenes = computed<Origen[]>(() => {
    if (!this.soloMio()) {
      return [];
    }
    const destinos = this.lineas().map((l) => l.destino);
    const origen = (valor: string, nombre: string, saldo: number): Origen => ({ valor, nombre, saldo, alcanza: saldo >= this.total() });
    return [
      ...(destinos.some((d) => d.tipo === 'CUENTA') ? [] : [origen('CUENTA', 'Mi cuenta principal', this.saldoCuenta())]),
      ...this.ahorrosNormales().filter((a) => !destinos.some((d) => d.tipo === 'AHORRO' && d.referenciaId === a.id))
        .map((a) => origen(`AHORRO:${a.id}`, `Mi ahorro «${a.nombre}»`, a.saldo)),
    ];
  });
  /** Para lo de otras personas no hay más opción. */
  protected readonly porTransferencia = computed(() => !this.enDosPartes() && (this.medio() === 'TRANSFERENCIA' || !this.soloMio()));

  /** De dónde puede salir una parte: con saldo, y con algo propio en la lista que se pueda pagar desde ahí. */
  protected readonly fuentes = computed<Origen[]>(() => [
    { valor: 'CUENTA', nombre: 'Mi cuenta principal', saldo: this.saldoCuenta(), alcanza: true },
    ...this.ahorrosNormales().map((a) => ({ valor: `AHORRO:${a.id}`, nombre: `Mi ahorro «${a.nombre}»`, saldo: a.saldo, alcanza: true })),
  ].filter((f) => f.saldo > 0 && this.pagablesDesde(f.valor).length > 0));
  protected readonly enDosPartes = computed(() => this.medio() === 'MIXTO' && this.fuentes().length > 0);
  private readonly fuenteElegida = signal<string | null>(null);
  protected readonly fuente = computed(() => this.fuentes().find((f) => f.valor === this.fuenteElegida()) ?? this.fuentes()[0] ?? null);
  protected readonly deSaldo = signal<number | null>(null);
  /** Lo que se paga con saldo y lo que queda por transferencia; null si con ese importe no hay dos partes. */
  protected readonly reparto = computed(() => {
    const fuente = this.fuente();
    const pedido = this.deSaldo() ?? 0;
    if (!this.enDosPartes() || !fuente || pedido <= 0 || pedido > fuente.saldo) {
      return null;
    }
    const partes = repartir(this.lineas(), this.pagablesDesde(fuente.valor), pedido);
    return partes.conSaldo > 0 && partes.transferencia > 0 ? partes : null;
  });
  private readonly origenElegido = computed(() => this.origenes().find((f) => f.valor === this.medio() && f.alcanza) ?? null);
  protected readonly comprobante = signal<File | null>(null);
  /** Desde otra pantalla se llega con lo que se paga ya elegido (concepto como en la lista, e importe o meses): entra a la lista al cargar lo que se puede pagar. */
  private pedido = inject(Router).getCurrentNavigation()?.extras.state as { concepto?: string; importe?: number; periodos?: string[]; medio?: string | null } | undefined;
  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();

  constructor() {
    alCambiar(() => {
      this.cache.clear();
      this.cargarPagos();
      this.cargarSaldos();
    });
    this.busquedas.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((t) => (t.length < 3 ? of(null) : this.api.buscarPersonasPago(t).pipe(catchError((e) => {
        this.error.set(mensajeDeError(e));
        return of(null);
      })))),
      takeUntilDestroyed(),
    ).subscribe((r) => {
      this.resultados.set(r ?? []);
      this.buscado.set(r !== null);
    });
  }

  ngOnInit(): void {
    this.paraMi();
    this.cargarPagos();
    this.cargarSaldos();
  }

  protected paraMi(): void {
    this.paraOtra.set(false);
    this.cargarOpciones(null);
  }

  protected paraOtraPersona(): void {
    this.paraOtra.set(true);
    this.otraPersona();
  }

  protected otraPersona(): void {
    this.opciones.set(null);
    this.limpiarConcepto();
    this.resultados.set([]);
    this.buscado.set(false);
  }

  /** Busca al escribir, con una pausa corta; una búsqueda nueva descarta la anterior. */
  protected alEscribir(texto: string): void {
    this.busquedas.next(texto.trim());
  }

  protected buscar(): void {
    this.busquedas.next(this.texto.trim());
  }

  protected elegirPersona(p: PersonaPago): void {
    this.cargarOpciones(p.usuarioId);
  }

  private cargarOpciones(usuarioId: number | null): void {
    this.error.set(null);
    this.limpiarConcepto();
    const guardadas = this.cache.get(usuarioId ?? 'yo');
    this.opciones.set(guardadas ?? null);
    if (guardadas) {
      return;
    }
    this.cargandoOpciones.set(true);
    this.api.opcionesPago(usuarioId).subscribe({
      next: (o) => {
        this.cache.set(usuarioId ?? 'yo', o);
        this.opciones.set(o);
        this.cargandoOpciones.set(false);
        if (usuarioId === null) {
          this.agregarPedido(o);
        }
      },
      error: (e) => {
        this.cargandoOpciones.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  private agregarPedido(o: OpcionesPago): void {
    const { concepto, importe, periodos, medio } = this.pedido ?? {};
    this.pedido = undefined;
    const id = Number(concepto?.slice(2));
    const existe = concepto?.startsWith('A:') ? o.ahorros.some((a) => a.id === id)
      : concepto?.startsWith('C:') ? o.creditos.some((c) => c.id === id)
      : o.socio && ['APORTE_OBLIGATORIO', 'CAJA_CHICA', 'APORTE_PERSONAL'].includes(concepto ?? '');
    if (concepto && existe) {
      this.concepto.set(concepto);
      this.importe = importe ?? null;
      this.meses.set(new Set(o.meses.filter((m) => periodos?.includes(m.periodo) && !this.mesPagado(m)).map((m) => m.periodo)));
      this.agregar();
      this.medio.set(medio ?? null);
      // Todo lo demás ya está puesto: se abre lo único que falta, el comprobante o el botón de pagar.
      if (this.lineas().length) {
        this.ventana.set('PAGO');
      }
    }
  }

  protected esPorMeses(concepto: string): boolean {
    return concepto === 'APORTE_OBLIGATORIO' || concepto === 'CAJA_CHICA';
  }

  private porMes(concepto: string): number {
    const o = this.opciones();
    return (concepto === 'CAJA_CHICA' ? o?.aporteCajaChica : o?.aporteMensual) ?? 0;
  }

  private claveDe(concepto: string): string {
    return `${this.opciones()?.usuarioId}|${concepto}`;
  }

  protected enLista(concepto: string): Linea | undefined {
    return this.lineas().find((l) => l.clave === this.claveDe(concepto));
  }

  /** Un toque: la letra que toca o el mes que sigue. */
  protected agregarRapido(x: Opcion): void {
    this.elegir(x);
    this.agregar();
  }

  /** Con lo que ya está en la lista o, si no, con lo que se propone. */
  protected abrir(x: Opcion): void {
    this.elegir(x);
    this.editando.set(x);
    this.ventana.set('IMPORTE');
  }

  private elegir(x: Opcion): void {
    const puesta = this.enLista(x.concepto);
    this.error.set(null);
    this.concepto.set(x.concepto);
    this.meses.set(new Set(puesta?.destino.periodos ?? x.rapido?.periodos ?? []));
    this.importe = puesta?.importe ?? x.rapido?.importe ?? null;
  }

  protected continuar(): void {
    this.error.set(null);
    this.ventana.set('PAGO');
  }

  /** Con saldo se paga lo propio, menos un depósito a esa misma cuenta o ahorro. */
  private pagablesDesde(origen: string): Linea[] {
    return this.lineas().filter((l) => l.para === 'Yo'
      && (origen === 'CUENTA' ? l.destino.tipo !== 'CUENTA' : !(l.destino.tipo === 'AHORRO' && `AHORRO:${l.destino.referenciaId}` === origen)));
  }

  protected elegirDosPartes(): void {
    this.medio.set('MIXTO');
    this.proponerParte();
  }

  protected elegirFuente(valor: string): void {
    this.fuenteElegida.set(valor);
    this.proponerParte();
  }

  /** Todo el saldo, si no alcanza para el total; si alcanza, la persona dice cuánto. */
  private proponerParte(): void {
    const f = this.fuente();
    const maximo = f ? Math.min(f.saldo, sumar(this.pagablesDesde(f.valor).map((l) => l.importe))) : 0;
    this.deSaldo.set(maximo > 0 && maximo < this.total() ? maximo : null);
  }

  protected avisoReparto(): string {
    const f = this.fuente();
    return f && (this.deSaldo() ?? 0) > f.saldo ? `Ahí solo hay ${dinero(f.saldo)}.`
      : (this.deSaldo() ?? 0) >= this.total() ? 'Con eso se paga todo: elija esa cuenta arriba, sin transferencia.'
      : 'Los aportes se pagan por meses completos: ponga al menos lo de un mes.';
  }

  protected cerrarPago(): void {
    this.comprobante.set(null);
    this.ventana.set(null);
  }

  private limpiarConcepto(): void {
    this.concepto.set('');
    this.meses.set(new Set());
    this.importe = null;
  }

  protected etiquetaMes(periodo: string): string {
    return MESES[Number(periodo.slice(5, 7)) - 1];
  }

  protected mesPagado(m: MesAporte): boolean {
    return this.concepto() === 'CAJA_CHICA' ? m.cajaChicaPagado : m.obligatorioPagado;
  }

  protected alternarMes(periodo: string): void {
    const nuevos = new Set(this.meses());
    if (nuevos.has(periodo)) {
      nuevos.delete(periodo);
    } else {
      nuevos.add(periodo);
    }
    this.meses.set(nuevos);
  }

  protected elegirTodos(): void {
    this.meses.set(new Set((this.opciones()?.meses ?? []).filter((m) => !this.mesPagado(m)).map((m) => m.periodo)));
  }

  protected importeElegido(): number {
    return this.porMeses() ? this.importeMeses() : this.importe ?? 0;
  }

  /** El servidor rechaza pagar a un crédito más de lo que debe. */
  protected excede(): boolean {
    return (this.importe ?? 0) > (this.creditoElegido()?.totalPendiente ?? Infinity);
  }

  protected puedeAgregar(): boolean {
    if (!this.concepto()) {
      return false;
    }
    return this.porMeses() ? this.meses().size > 0 : !!this.importe && this.importe > 0 && !this.excede();
  }

  protected agregar(): void {
    const o = this.opciones();
    if (!o || !this.puedeAgregar()) {
      return;
    }
    const valor = this.concepto();
    const para = this.paraOtra() ? o.nombre : 'Yo';
    const clave = this.claveDe(valor);
    let linea: Linea;
    if (valor.startsWith('C:')) {
      const c = this.creditoElegido()!;
      linea = { clave, destino: { usuarioId: o.usuarioId, tipo: 'CUOTA_CREDITO', referenciaId: c.id, importe: this.importe! }, para,
        concepto: `${nombreFamilia(c.familia)} ${c.codigo}`, importe: this.importe! };
    } else if (valor.startsWith('A:')) {
      const a = o.ahorros.find((x) => x.id === Number(valor.slice(2)))!;
      linea = { clave, destino: { usuarioId: o.usuarioId, tipo: 'AHORRO', referenciaId: a.id, importe: this.importe! }, para,
        concepto: `Ahorro «${a.nombre}»`, importe: this.importe! };
    } else if (this.porMeses()) {
      const periodos = [...this.meses()].sort();
      const tipo = valor as 'APORTE_OBLIGATORIO' | 'CAJA_CHICA';
      linea = { clave, destino: { usuarioId: o.usuarioId, tipo, periodos }, para,
        concepto: `${tipo === 'CAJA_CHICA' ? 'Caja chica' : 'Aporte mensual'}: ${periodos.map((p) => this.etiquetaMes(p)).join(', ')}`,
        importe: this.importeMeses() };
    } else {
      const tipo = valor as 'APORTE_PERSONAL' | 'CUENTA';
      linea = { clave, destino: { usuarioId: o.usuarioId, tipo, importe: this.importe! }, para,
        concepto: tipo === 'CUENTA' ? 'Depósito a la cuenta principal' : 'Aporte personal', importe: this.importe! };
    }
    // Si ya estaba, cambia en su sitio.
    this.lineas.update((l) => l.some((x) => x.clave === clave) ? l.map((x) => (x.clave === clave ? linea : x)) : [...l, linea]);
    this.ventana.set(null);
    this.limpiarConcepto();
  }

  protected quitar(linea: Linea): void {
    this.lineas.update((l) => l.filter((x) => x.clave !== linea.clave));
  }

  protected quitarDelPago(linea: Linea): void {
    this.quitar(linea);
    if (!this.lineas().length) {
      this.cerrarPago();
    }
  }

  protected listoParaEnviar(): boolean {
    return this.lineas().length > 0 && (this.enDosPartes() ? !!this.reparto() && !!this.comprobante()
      : this.porTransferencia() ? !!this.comprobante() : !!this.origenElegido());
  }

  /** Saldos de lo que se puede usar para pagar lo propio: la cuenta principal y los ahorros normales. */
  private cargarSaldos(): void {
    this.api.miCuenta().subscribe({ next: (c) => this.saldoCuenta.set(c.saldoDisponible), error: () => undefined });
    this.api.misAhorros().subscribe({
      next: (a) => this.ahorrosNormales.set(a.filter((x) => x.tipo === 'NORMAL' && x.estado === 'ACTIVA' && x.saldo > 0)),
      error: () => undefined,
    });
  }

  /** La ventana ya muestra qué se paga, cuánto y con qué: no se pregunta otra vez. */
  protected enviar(): void {
    if (!this.listoParaEnviar() || this.enviando()) {
      return;
    }
    this.error.set(null);
    this.enviando.set(true);
    const destinos = this.lineas().map((l) => l.destino);
    const fallo = (e: unknown) => {
      this.enviando.set(false);
      this.error.set(mensajeDeError(e));
    };
    const partes = this.reparto();
    if (partes) {
      const fuente = this.fuente()!;
      const [tipo, ahorro] = fuente.valor.split(':') as ['CUENTA' | 'AHORRO', string | undefined];
      this.api.pagar(partes.porTransferencia, 'TRANSFERENCIA', [this.comprobante()!], this.clave,
        { destinos: partes.desdeSaldo, origen: tipo, ahorroId: ahorro ? Number(ahorro) : null }).subscribe({
        next: (r) => this.terminar('Pago enviado', `Ya se pagaron ${dinero(partes.conSaldo)} con ${fuente.nombre.replace('Mi', 'su')}. Los ${dinero(partes.transferencia)} de la transferencia (${r.codigo}) se aplicarán cuando tesorería confirme que recibió el dinero.`),
        error: fallo,
      });
      return;
    }
    if (this.porTransferencia()) {
      this.api.pagar(destinos, 'TRANSFERENCIA', [this.comprobante()!], this.clave).subscribe({
        next: (r) => this.terminar('Pago enviado', `Su pago ${r.codigo} se aplicará cuando tesorería confirme que recibió el dinero.`),
        error: fallo,
      });
      return;
    }
    const origen = this.origenElegido()!;
    const [tipo, ahorro] = origen.valor.split(':') as ['CUENTA' | 'AHORRO', string | undefined];
    this.api.pagarConSaldo(destinos, tipo, ahorro ? Number(ahorro) : null, this.clave).subscribe({
      next: () => this.terminar('Pago hecho', `Pagado con ${origen.nombre.replace('Mi', 'su')}.`),
      error: fallo,
    });
  }

  private terminar(titulo: string, texto: string): void {
    this.hecho.set({ titulo, texto, total: this.total(), lineas: this.lineas() });
    this.clave = crypto.randomUUID();
    this.enviando.set(false);
    this.lineas.set([]);
    this.comprobante.set(null);
    this.medio.set(null);
    this.deSaldo.set(null);
    this.fuenteElegida.set(null);
    this.ventana.set('LISTO');
    this.cache.clear();
    this.paraMi();
    this.cargarSaldos();
    this.cargarPagos();
  }

  private cargarPagos(): void {
    this.api.misDepositos().subscribe({
      next: (s) => this.pagos.set(s.filter((x) => x.pago)),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected async cancelar(s: SolicitudDeposito): Promise<void> {
    if (await this.dialogo.confirmar(`¿Cancelar el pago ${s.codigo}?`, 'Cancelar pago', true)) {
      this.error.set(null);
      this.api.cancelarDeposito(s.id).subscribe({ next: () => this.cargarPagos(), error: (e) => this.error.set(mensajeDeError(e)) });
    }
  }
}
