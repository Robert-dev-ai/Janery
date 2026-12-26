import { CurrencyPipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap, timer } from 'rxjs';

import { AuthService } from '../../core/auth/auth';
import { Ahorro, ApiService, CobroVentanilla, DestinoPago, FichaVentanilla, MesAporte, OrigenCobro, PartePago, PersonaTramite, PersonaVentanilla, ProductosAhorro, SolicitudRetiro } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { DialogoService } from '../../shared/components/dialogo';
import { nombreFamilia } from '../../shared/utils/etiquetas';
import { mensajeDeError } from '../../shared/utils/errores';
import { TramiteCredito } from './tramite-credito';
import { ElegirConcepto } from '../../shared/components/elegir-concepto';
import { EnviarComprobante } from '../../shared/components/enviar-comprobante';
import { comprobanteRetiro } from '../../shared/utils/comprobantes';
import { DatosRecibo } from '../../shared/utils/recibo';
import { avisoAhorroAbierto, enlaceWhatsapp, estadoDeCuenta, primerNombre, textoRecibo } from '../../shared/utils/whatsapp';
import { RegistroManual } from '../contabilidad/registro-manual';

/** El último cobro, con lo necesario para su recibo: quién pagó, cómo, cuándo y su celular. */
type Recibo = CobroVentanilla & { origen: string; pagador: string; forma: string; fecha: Date; telefono: string | null };

type Modo = 'cobrar' | 'entregar' | 'credito' | 'ahorro' | 'registro';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const redondear = (importe: number) => Math.round(importe * 100) / 100;

interface Linea {
  destino: DestinoPago;
  para: string;
  concepto: string;
  importe: number;
  /** En qué se irá el pago a un crédito, según el servidor. */
  partes?: PartePago[];
}

/**
 * Ventanilla de tesorería. Decisión del propietario: cada persona puede hacer sus movimientos, pero lo común es que se
 * lo pida al tesorero, que cobra y entrega dinero por cualquiera. Todo se aplica al momento. El comprobante es
 * opcional, en efectivo y en transferencia: el tesorero recibe el pago en persona. Desde el 06/12/2026 aquí se hacen
 * todos los trámites de la persona atendida: cobros y depósitos, retiros, solicitudes de crédito y apertura de ahorros.
 */
@Component({
  selector: 'app-ventanilla',
  imports: [ElegirConcepto, EnviarComprobante, CurrencyPipe, DecimalPipe, FormsModule, NgTemplateOutlet, RegistroManual, TramiteCredito],
  template: `
    <ng-template #desglose let-partes>
      @for (p of partes; track $index) { <small class="suave block">{{ textoParte(p) }}</small> }
    </ng-template>

    <!-- El total del cobro en curso, siempre a la vista junto al título (pedido del propietario, 06/12/2026). -->
    <div class="encabezado-pagina">
      <h1>Ventanilla</h1>
      <p class="saldo-titulo" aria-live="polite">Por cobrar<strong>{{ total() | currency: 'USD' }}</strong></p>
    </div>
    <p class="suave">Todos los trámites de cualquier persona con cuenta activa: cobros y depósitos, entrega de dinero, créditos y ahorros. El dinero se aplica en el momento: hágalo cuando ya lo recibió o lo entregó.</p>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

    <section class="tarjeta">
      <h2>Persona</h2>
      @if (ficha(); as f) {
        <div class="encabezado-tarjeta">
          <div>
            <p class="m-0"><strong>{{ f.persona.nombre }}</strong>@if (f.persona.socio) { · socio }</p>
            <p class="m-0 suave">Cédula {{ f.persona.identificacion }} · cuenta <span class="codigo">{{ f.persona.numeroCuenta }}</span></p>
          </div>
          <button type="button" class="secundario" (click)="cambiarPersona()">Atender a otra persona</button>
        </div>
        <div class="fila-dato"><span>Saldo de la cuenta principal</span><strong class="num">{{ f.saldoCuenta | currency: 'USD' }}</strong></div>
        @for (a of f.ahorros; track a.id) {
          <div class="fila-dato"><span>Ahorro «{{ a.nombre }}» <span class="codigo">{{ a.codigo }}</span></span><strong class="num">{{ a.saldo | currency: 'USD' }}</strong></div>
        }
        <!-- Informe por WhatsApp (06/12/2026): su estado de cuenta de hoy, a un clic. -->
        @if (estadoWhatsapp(f); as enlace) {
          <a class="boton boton-whatsapp mt-2" [href]="enlace" target="_blank" rel="noopener">Enviar estado de cuenta</a>
        }
      } @else {
        <form class="herramientas" (ngSubmit)="buscar()">
          <label>Buscar <input type="search" name="buscar" placeholder="Nombre, cédula o número de cuenta (mínimo 3 caracteres)" [(ngModel)]="texto" (ngModelChange)="alEscribir($event)" /></label>
        </form>
        @for (p of resultados(); track p.usuarioId) {
          <div class="fila-dato">
            <span><strong>{{ p.nombre }}</strong>@if (p.socio) { · socio } <span class="suave">· {{ p.identificacion }} · {{ p.numeroCuenta }}</span></span>
            <button type="button" (click)="atender(p.usuarioId)">Atender</button>
          </div>
        } @empty {
          @if (buscado()) { <p class="vacio">Nadie con cuenta activa coincide con la búsqueda.</p> }
        }
        @if (cargandoFicha()) { <p class="cargando" role="status">Cargando…</p> }
      }
    </section>

    <div class="acciones mb-2" role="tablist" aria-label="Trámite">
      @for (t of tramites; track t.modo) {
        <button type="button" role="tab" [attr.aria-selected]="modo() === t.modo" [class.secundario]="modo() !== t.modo" (click)="modo.set(t.modo)">{{ t.titulo }}</button>
      }
    </div>

    @if (modo() === 'cobrar') {
      @if (recibo(); as r) {
        <section class="tarjeta">
          <h2>Cobro registrado</h2>
          <p class="exito" role="status">{{ r.codigo ? 'Pago ' + r.codigo + ' aplicado.' : 'Pagado con el saldo de ' + r.origen + '.' }}</p>
          @for (d of r.repartos; track $index) {
            <div class="fila-dato">
              <span>{{ d.descripcion }}<ng-container [ngTemplateOutlet]="desglose" [ngTemplateOutletContext]="{ $implicit: d.partes }" /></span>
              <span class="num">{{ d.importe | currency: 'USD' }}</span>
            </div>
          }
          <div class="fila-dato"><strong>Total</strong><strong class="num">{{ r.importe | currency: 'USD' }}</strong></div>
          <app-enviar-comprobante [datos]="datosRecibo(r)" [texto]="textoRecibo(r)" [telefono]="r.telefono" [nombre]="r.pagador || 'quien pagó'" />
          <button type="button" class="secundario" (click)="recibo.set(null)">Nuevo cobro</button>
        </section>
      } @else {
        @if (ficha(); as f) {
          <section class="tarjeta">
            <h2>1. ¿Qué paga {{ f.persona.nombre }}?</h2>
            <form class="estrecho" (ngSubmit)="agregar()">
              <app-elegir-concepto [opciones]="f.opciones" [valor]="concepto()" (valorChange)="elegirConcepto($event)" titulo="Qué va a cobrar" />

              @if (porMeses()) {
                <div class="meses" role="group" aria-label="Meses a cobrar">
                  @for (m of f.opciones.meses; track m.periodo) {
                    <label [class.pagado]="mesNoDisponible(m)">
                      <input type="checkbox" [disabled]="mesNoDisponible(m)" [checked]="mesNoDisponible(m) || meses().has(m.periodo)" (change)="alternarMes(m.periodo)" />
                      {{ etiquetaMes(m.periodo) }}@if (mesPagado(m)) { ✓ }
                    </label>
                  }
                </div>
                <p class="suave">{{ meses().size }} {{ meses().size === 1 ? 'mes' : 'meses' }}: {{ importeMeses() | currency: 'USD' }}</p>
              } @else if (concepto()) {
                <label>Importe (USD) <input type="number" min="0" step="any" name="importe" placeholder="0" [(ngModel)]="importe" (ngModelChange)="consultarDesglose()" /></label>
                @if (creditoElegido(); as c) {
                  @if (c.mesSiguiente && c.cargoMes) {
                    <p class="suave">El mes {{ c.mesSiguiente - 1 }} de este emergente ya terminó. Si la persona sigue otro mes, agréguelo para cobrar su interés.</p>
                    <button type="button" class="secundario" [disabled]="enviando()" (click)="agregarMes(c.id, c.mesSiguiente, c.cargoMes)">
                      Agregar mes {{ c.mesSiguiente }} ({{ c.cargoMes | currency: 'USD' }})
                    </button>
                  }
                  @if (vistaPrevia(); as partes) {
                    <div role="status">
                      <strong>{{ yaAgregado() ? 'Junto con lo ya agregado a este crédito, se reparte así:' : 'Este pago se reparte así:' }}</strong>
                      <ng-container [ngTemplateOutlet]="desglose" [ngTemplateOutletContext]="{ $implicit: partes }" />
                    </div>
                  }
                  @if (errorDesglose(); as e) { <p class="error" role="alert">{{ e }}</p> }
                  <p class="suave">Falta en total {{ c.totalPendiente | currency: 'USD' }}. {{ c.familia === 'EMERGENTE_CLIENTE' ? 'Si paga más que el interés, lo que sobra baja el capital.' : 'Si paga más que la letra, lo que sobra adelanta las siguientes.' }}</p>
                }
              }
              <button type="submit" [disabled]="!puedeAgregar()">Agregar al cobro</button>
            </form>
            <p class="suave">Para cobrar también lo de otra persona en el mismo cobro, use «Atender a otra persona»: la lista se conserva.</p>
          </section>
        } @else if (!lineas().length) {
          <p class="vacio">Busque a la persona que va a atender.</p>
        }

        @if (lineas().length) {
          <section class="tarjeta">
            <h2>2. Lo que se cobra</h2>
            <div class="tabla">
              <table>
                <thead><tr><th scope="col">Para</th><th scope="col">Concepto</th><th scope="col" class="num">Importe</th><th scope="col"></th></tr></thead>
                <tbody>
                  @for (l of lineas(); track $index) {
                    <tr>
                      <td>{{ l.para }}</td>
                      <td>{{ l.concepto }}<ng-container [ngTemplateOutlet]="desglose" [ngTemplateOutletContext]="{ $implicit: l.partes ?? [] }" /></td>
                      <td class="num">{{ l.importe | currency: 'USD' }}</td>
                      <td><button type="button" class="enlace-boton" (click)="quitar($index)">Quitar</button></td>
                    </tr>
                  }
                </tbody>
                <tfoot><tr><th scope="row" colspan="2">Total</th><td class="num font-semibold">{{ total() | currency: 'USD' }}</td><td></td></tr></tfoot>
              </table>
            </div>
          </section>

          <form class="tarjeta estrecho" (ngSubmit)="cobrar()">
            <h2>3. ¿Cómo paga?</h2>
            <label>Quién entrega el dinero
              <select name="pagador" [ngModel]="pagadorId()" (ngModelChange)="elegirPagador($event)">
                @for (p of personasDelCobro(); track p.usuarioId) {
                  <option [ngValue]="p.usuarioId">{{ p.nombre }}</option>
                }
              </select>
            </label>
            <label>Forma de pago
              <select name="origen" [ngModel]="origen()" (ngModelChange)="origen.set($event)">
                <option value="EFECTIVO">En efectivo</option>
                <option value="TRANSFERENCIA">Por transferencia</option>
                @if (fichaPagador(); as fp) {
                  <option value="CUENTA">Con el saldo de su cuenta principal ({{ fp.saldoCuenta | currency: 'USD' }})</option>
                  @for (a of fp.ahorros; track a.id) {
                    <option [value]="'AHORRO:' + a.id">Con su ahorro «{{ a.nombre }}» ({{ a.saldo | currency: 'USD' }})</option>
                  }
                }
              </select>
            </label>
            @if (conSaldo()) {
              <p class="suave">Con el saldo de una cuenta o de un ahorro solo se paga lo de esa misma persona, y no entra dinero a la caja.</p>
              @if (saldoOrigen() < total()) {
                <p class="error" role="alert">El saldo ({{ saldoOrigen() | currency: 'USD' }}) no alcanza para el total.</p>
              }
            } @else {
              <label>Comprobante (opcional)
                <input #archivo type="file" accept="application/pdf,image/jpeg,image/png,image/webp" (change)="elegirArchivos($event)" />
              </label>
              <p class="suave">Una foto o un PDF, hasta 10 MB. No es obligatorio: usted recibe el pago en persona.</p>
            }
            <button type="submit" [disabled]="!listoParaCobrar() || enviando()">Cobrar {{ total() | currency: 'USD' }}</button>
          </form>
        }
      }
    } @else if (modo() === 'entregar') {
      @if (ficha(); as f) {
        <form class="tarjeta estrecho" (ngSubmit)="entregar()">
          <h2>Entregar dinero a {{ f.persona.nombre }}</h2>
          @if (entregado(); as e) {
            <p class="exito" role="status">Retiro {{ e.codigo }} entregado: {{ e.importe | currency: 'USD' }}{{ e.costo > 0 ? ' más ' + (e.costo | currency: 'USD') + ' de costo de transferencia' : '' }}.</p>
            @let c = comprobanteRetiro(e);
            <app-enviar-comprobante [datos]="c.datos" [texto]="c.texto" [telefono]="e.telefono" [nombre]="e.titular" />
          }
          <label>Sale de
            <select name="origenRetiro" [(ngModel)]="origenRetiro">
              <option value="CUENTA">Cuenta principal ({{ f.saldoCuenta | currency: 'USD' }})</option>
              @for (a of f.ahorros; track a.id) {
                <option [value]="'AHORRO:' + a.id">Ahorro «{{ a.nombre }}» ({{ a.saldo | currency: 'USD' }})</option>
              }
            </select>
          </label>
          <label>Importe (USD) <input type="number" min="0" step="any" name="importeRetiro" placeholder="0" [(ngModel)]="importeRetiro" /></label>
          <label>¿Cómo lo entrega?
            <select name="medioRetiro" [(ngModel)]="medioRetiro">
              <option value="EFECTIVO">En efectivo</option>
              <option value="TRANSFERENCIA">Por transferencia</option>
            </select>
          </label>
          @if (medioRetiro === 'TRANSFERENCIA') {
            <label>Banco o cooperativa <input name="banco" maxlength="100" [(ngModel)]="banco" /></label>
            <label>Tipo de cuenta
              <select name="tipoCuenta" [(ngModel)]="tipoCuenta">
                <option value="AHORROS">Ahorros</option>
                <option value="CORRIENTE">Corriente</option>
              </select>
            </label>
            <label>Número de cuenta <input name="numeroCuenta" maxlength="40" [(ngModel)]="numeroCuenta" /></label>
            <label>Titular <input name="titular" maxlength="150" [(ngModel)]="titular" /></label>
            <p class="suave">A Pichincha y Guayaquil no cuesta. A otro banco o cooperativa se suma el costo de la transferencia, que sale de la misma cuenta o ahorro.</p>
          }
          <button type="submit" [disabled]="!listoParaEntregar() || enviando()">Entregar dinero</button>
        </form>
      } @else {
        <p class="vacio">Busque a la persona a la que va a entregar dinero.</p>
      }
    } @else if (modo() === 'credito') {
      @if (personaCredito(); as p) {
        <app-tramite-credito [fija]="p" [telefono]="ficha()?.persona?.telefono ?? null" (registrado)="refrescarFichas()" />
      } @else {
        <p class="vacio">Busque a la persona que solicita el crédito.</p>
      }
    } @else if (modo() === 'registro') {
      <!-- El registro manual vive aquí desde el 06/12/2026: gastos, ingresos y bienes, sin elegir persona. -->
      <app-registro-manual [incrustado]="true" />
    } @else {
      @if (ficha(); as f) {
        <form class="tarjeta estrecho" (ngSubmit)="abrirAhorro()">
          <h2>Abrir un ahorro a {{ f.persona.nombre }}</h2>
          @if (abierto(); as a) {
            <div class="exito" role="status">
              <p class="m-0">Ahorro «{{ a.nombre }}» <span class="codigo">{{ a.codigo }}</span> abierto{{ a.tipo === 'PLAZO_FIJO' ? ' con ' + (a.saldo | currency: 'USD') + ' de su cuenta principal' : '' }}.</p>
              @if (a.tipo === 'NORMAL') {
                <button type="button" class="enlace-boton" (click)="depositarEn(a.id)">Depositar en este ahorro ahora</button>
              }
            </div>
            @if (avisoAhorro(f, a); as enlace) {
              <a class="boton boton-whatsapp" [href]="enlace" target="_blank" rel="noopener">Avisar por WhatsApp</a>
            }
          }
          <label>Tipo
            <select name="tipoAhorro" [(ngModel)]="tipoAhorro">
              <option value="NORMAL">Ahorro normal</option>
              <option value="PLAZO_FIJO">Plazo fijo</option>
            </select>
          </label>
          @if (tipoAhorro === 'NORMAL') {
            <p class="suave"><strong>Ahorro normal:</strong> deposita y retira cuando quiera. Gana {{ productosAhorro()?.tasaNormal | number: '1.0-4' }} % anual; el interés se libera el día 1 de cada mes. Se abre vacío: después cobre el depósito en «Cobrar y depositar».</p>
          } @else {
            <p class="suave"><strong>Plazo fijo:</strong> mayor interés, sin retiros hasta terminar el contrato. El dinero sale de su cuenta principal ({{ f.saldoCuenta | currency: 'USD' }}); si lo trae en efectivo, cóbrelo antes como depósito a la cuenta principal.</p>
          }
          <label>Nombre (la persona puede cambiarlo) <input name="nombreAhorro" maxlength="100" [(ngModel)]="nombreAhorro" /></label>
          @if (tipoAhorro === 'PLAZO_FIJO') {
            <label>Importe (USD) <input type="number" min="0" step="any" name="importePlazo" placeholder="0" [(ngModel)]="importePlazo" /></label>
            @if (importePlazo && importePlazo > f.saldoCuenta) {
              <p class="error" role="alert">La cuenta principal tiene {{ f.saldoCuenta | currency: 'USD' }}: no alcanza.</p>
            }
            <label>Plazo
              <select name="plazoAhorro" [(ngModel)]="plazoAhorro">
                @for (o of productosAhorro()?.plazos; track o.meses) {
                  <option [ngValue]="o.meses">{{ o.meses === 24 ? '2 años' : o.meses + ' meses' }}: {{ o.tasaAnual | number: '1.0-4' }} % anual</option>
                }
              </select>
            </label>
          }
          <button type="submit" [disabled]="!listoParaAbrir() || enviando()">{{ enviando() ? 'Abriendo…' : 'Abrir ahorro' }}</button>
        </form>
      } @else {
        <p class="vacio">Busque a la persona a la que va a abrir un ahorro.</p>
      }
    }
  `,
})
export class Ventanilla {
  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);
  private readonly archivo = viewChild<ElementRef<HTMLInputElement>>('archivo');
  private readonly busquedas = new Subject<string>();
  private readonly consultas = new Subject<{ usuarioId: number; creditoId: number; importe: number } | null>();
  /** Fichas de las personas de este cobro: de ahí salen el nombre y los saldos de quien paga. */
  private readonly fichas = signal(new Map<number, FichaVentanilla>());

  /** Tramitar créditos pide además el permiso de créditos; tesorería tiene los dos. */
  protected readonly tramites: { modo: Modo; titulo: string }[] = [
    { modo: 'cobrar', titulo: 'Cobrar y depositar' },
    { modo: 'entregar', titulo: 'Entregar dinero' },
    ...(inject(AuthService).tienePermiso('APROBAR_CREDITOS') ? [{ modo: 'credito' as Modo, titulo: 'Solicitar crédito' }] : []),
    { modo: 'ahorro', titulo: 'Abrir ahorro' },
    ...(inject(AuthService).tienePermiso('REGISTRAR_ASIENTOS') ? [{ modo: 'registro' as Modo, titulo: 'Registro manual' }] : []),
  ];
  /** Se puede abrir en una pestaña con ?tramite=registro (por ejemplo, desde Mis áreas). */
  protected readonly modo = signal<Modo>(this.tramiteInicial());
  /**
   * La misma persona mientras no se cambie: los saldos se refrescan solos y eso no debe borrar la solicitud de crédito
   * a medio llenar.
   */
  protected readonly personaCredito = computed<PersonaTramite | null>(() => {
    const p = this.ficha()?.persona;
    return p ? { usuarioId: p.usuarioId, nombre: p.nombre, identificacion: p.identificacion, socio: p.socio, cuenta: p.numeroCuenta } : null;
  }, { equal: (a, b) => a?.usuarioId === b?.usuarioId });
  protected readonly productosAhorro = signal<ProductosAhorro | null>(null);
  protected readonly abierto = signal<Ahorro | null>(null);
  protected readonly resultados = signal<PersonaVentanilla[]>([]);
  protected readonly buscado = signal(false);
  protected readonly ficha = signal<FichaVentanilla | null>(null);
  protected readonly cargandoFicha = signal(false);
  protected readonly concepto = signal('');
  protected readonly meses = signal(new Set<string>());
  protected readonly lineas = signal<Linea[]>([]);
  protected readonly pagadorId = signal<number | null>(null);
  /** EFECTIVO, TRANSFERENCIA, CUENTA o AHORRO:<id>. */
  protected readonly origen = signal('EFECTIVO');
  protected readonly recibo = signal<Recibo | null>(null);
  protected readonly comprobanteRetiro = comprobanteRetiro;

  protected readonly entregado = signal<SolicitudRetiro | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly enviando = signal(false);

  protected readonly vistaPrevia = signal<PartePago[] | null>(null);
  protected readonly errorDesglose = signal<string | null>(null);
  /** Lo que ya está en la lista para el crédito elegido: se cobra junto, así que se reparte junto. */
  protected readonly yaAgregado = computed(() => {
    const id = this.creditoElegido()?.id;
    return this.lineas().find((l) => l.destino.tipo === 'CUOTA_CREDITO' && l.destino.referenciaId === id)?.importe ?? 0;
  });

  protected readonly total = computed(() => this.lineas().reduce((s, l) => s + l.importe, 0));
  protected readonly porMeses = computed(() => this.concepto() === 'APORTE_OBLIGATORIO' || this.concepto() === 'CAJA_CHICA');
  protected readonly importeMeses = computed(() => {
    const o = this.ficha()?.opciones;
    const porMes = (this.concepto() === 'CAJA_CHICA' ? o?.aporteCajaChica : o?.aporteMensual) ?? 0;
    return this.meses().size * porMes;
  });
  protected readonly creditoElegido = computed(() =>
    this.concepto().startsWith('C:') ? this.ficha()?.opciones.creditos.find((c) => c.id === Number(this.concepto().slice(2))) ?? null : null);
  protected readonly personasDelCobro = computed(() => {
    const vistas = new Map<number, { usuarioId: number; nombre: string }>();
    this.lineas().forEach((l) => vistas.set(l.destino.usuarioId, { usuarioId: l.destino.usuarioId, nombre: l.para }));
    return [...vistas.values()];
  });
  protected readonly fichaPagador = computed(() => {
    const id = this.pagadorId();
    return id === null ? null : this.fichas().get(id) ?? null;
  });
  protected readonly conSaldo = computed(() => this.origen() === 'CUENTA' || this.origen().startsWith('AHORRO:'));
  protected readonly saldoOrigen = computed(() => {
    const f = this.fichaPagador();
    if (!f) {
      return 0;
    }
    return this.origen() === 'CUENTA' ? f.saldoCuenta : f.ahorros.find((a) => `AHORRO:${a.id}` === this.origen())?.saldo ?? 0;
  });

  protected texto = '';

  private tramiteInicial(): Modo {
    const pedido = inject(ActivatedRoute).snapshot.queryParamMap.get('tramite') as Modo | null;
    return pedido && this.tramites.some((t) => t.modo === pedido) ? pedido : 'cobrar';
  }
  protected importe: number | null = null;
  private archivos: File[] = [];
  protected origenRetiro = 'CUENTA';
  protected importeRetiro: number | null = null;
  protected medioRetiro: 'EFECTIVO' | 'TRANSFERENCIA' = 'EFECTIVO';
  protected banco = '';
  protected tipoCuenta = 'AHORROS';
  protected numeroCuenta = '';
  protected titular = '';
  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no cobre ni entregue dos veces.
  private claveCobro: string = crypto.randomUUID();
  private claveRetiro: string = crypto.randomUUID();
  protected tipoAhorro: 'NORMAL' | 'PLAZO_FIJO' = 'NORMAL';
  protected nombreAhorro = '';
  protected importePlazo: number | null = null;
  protected plazoAhorro: number | null = null;
  private claveAhorro: string = crypto.randomUUID();

  constructor() {
    this.api.productosAhorro().subscribe({ next: (p) => this.productosAhorro.set(p), error: () => undefined });
    // Otro cambio (por ejemplo, un pago confirmado en otra pantalla) deja viejos los saldos: se vuelven a leer.
    alCambiar(() => {
      this.refrescarFichas();
      this.lineas().filter((l) => l.destino.tipo === 'CUOTA_CREDITO').forEach((l) => this.desglosarLinea(l));
      this.consultarDesglose();
    });
    // La espera va dentro: al cambiar el importe se descarta enseguida la respuesta del anterior.
    this.consultas.pipe(
      switchMap((c) => (c === null ? of(null) : timer(300).pipe(
        switchMap(() => this.api.desglosarPago(c.usuarioId, c.creditoId, c.importe)),
        catchError((e) => {
          this.errorDesglose.set(mensajeDeError(e));
          return of(null);
        })))),
      takeUntilDestroyed(),
    ).subscribe((partes) => this.vistaPrevia.set(partes));
    this.busquedas.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap((t) => (t.length < 3 ? of(null) : this.api.buscarEnVentanilla(t).pipe(catchError((e) => {
        this.error.set(mensajeDeError(e));
        return of(null);
      })))),
      takeUntilDestroyed(),
    ).subscribe((r) => {
      this.resultados.set(r ?? []);
      this.buscado.set(r !== null);
    });
  }

  protected familia(codigo: string): string {
    return nombreFamilia(codigo);
  }

  protected alEscribir(texto: string): void {
    this.busquedas.next(texto.trim());
  }

  protected buscar(): void {
    this.busquedas.next(this.texto.trim());
  }

  protected atender(usuarioId: number): void {
    this.error.set(null);
    this.cargandoFicha.set(true);
    this.api.fichaVentanilla(usuarioId).subscribe({
      next: (f) => {
        this.cargandoFicha.set(false);
        this.guardarFicha(f);
        this.ficha.set(f);
        this.limpiarConcepto();
        this.entregado.set(null);
        this.limpiarAhorro();
        // El recibo del cobro anterior ya se vio: al atender a otra persona, se empieza de nuevo.
        if (!this.lineas().length) {
          this.recibo.set(null);
        }
      },
      error: (e) => {
        this.cargandoFicha.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected cambiarPersona(): void {
    this.ficha.set(null);
    this.texto = '';
    this.resultados.set([]);
    this.buscado.set(false);
    this.limpiarConcepto();
    this.entregado.set(null);
    this.limpiarAhorro();
  }

  private guardarFicha(f: FichaVentanilla): void {
    const nuevas = new Map(this.fichas());
    nuevas.set(f.persona.usuarioId, f);
    this.fichas.set(nuevas);
  }

  protected refrescarFichas(): void {
    const actual = this.ficha()?.persona.usuarioId;
    for (const id of this.fichas().keys()) {
      this.api.fichaVentanilla(id).subscribe({
        next: (f) => {
          this.guardarFicha(f);
          if (f.persona.usuarioId === actual) {
            this.ficha.set(f);
          }
        },
        error: () => undefined,
      });
    }
  }

  // --- Cobrar

  protected elegirConcepto(valor: string): void {
    this.concepto.set(valor);
    this.meses.set(new Set());
    this.importe = this.creditoElegido()?.proximaLetra ?? null;
    this.consultarDesglose();
  }

  /** El mes queda en el crédito aunque no se cobre ahora; por eso se confirma. Deja listo el importe de ese mes. */
  protected async agregarMes(creditoId: number, mes: number, cargo: number): Promise<void> {
    const f = this.ficha();
    if (!f || !await this.dialogo.confirmar(
      `¿Agregar el mes ${mes} al emergente de ${f.persona.nombre}? Su deuda sube ${cargo.toFixed(2)} USD de interés y desgravamen. No se puede deshacer.`,
      'Agregar mes')) {
      return;
    }
    const usuarioId = f.persona.usuarioId;
    this.error.set(null);
    this.enviando.set(true);
    this.api.agregarMesEmergente(usuarioId, creditoId, mes).pipe(
      switchMap(() => this.api.fichaVentanilla(usuarioId)),
    ).subscribe({
      next: (nueva) => {
        this.enviando.set(false);
        this.guardarFicha(nueva);
        if (this.ficha()?.persona.usuarioId === usuarioId) {
          this.ficha.set(nueva);
          if (this.creditoElegido()?.id === creditoId) {
            this.importe = cargo;
            this.consultarDesglose();
          }
        }
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
        this.refrescarFichas();
      },
    });
  }

  /** Pregunta al servidor en qué se irá el pago: es el mismo cálculo con el que se cobra. */
  protected consultarDesglose(): void {
    this.vistaPrevia.set(null);
    this.errorDesglose.set(null);
    const c = this.creditoElegido();
    const f = this.ficha();
    this.consultas.next(c && f && this.importe && this.importe > 0
      ? { usuarioId: f.persona.usuarioId, creditoId: c.id, importe: redondear(this.importe + this.yaAgregado()) } : null);
  }

  /** Su estado de cuenta por WhatsApp; null si la persona no tiene celular. */
  protected estadoWhatsapp(f: FichaVentanilla): string | null {
    return enlaceWhatsapp(f.persona.telefono, estadoDeCuenta(f));
  }

  /** Aviso por WhatsApp del ahorro recién abierto; null si la persona no tiene celular. */
  protected avisoAhorro(f: FichaVentanilla, a: Ahorro): string | null {
    return enlaceWhatsapp(f.persona.telefono, avisoAhorroAbierto(f.persona.nombre, a.nombre, a.codigo, a.tipo === 'PLAZO_FIJO', a.saldo));
  }

  protected textoRecibo(r: Recibo): string {
    return textoRecibo(this.datosRecibo(r), primerNombre(r.pagador));
  }

  protected datosRecibo(r: Recibo): DatosRecibo {
    return {
      codigo: r.codigo, fecha: r.fecha, pagador: r.pagador, forma: r.forma, total: r.importe,
      lineas: r.repartos.map((d) => ({ descripcion: d.descripcion, importe: d.importe, detalles: d.partes.map((p) => this.textoParte(p)) })),
    };
  }

  protected textoParte(p: PartePago): string {
    const montos: [string, number][] = [['capital', p.capital], ['interés', p.interes], ['desgravamen', p.desgravamen],
      ['ahorro letras', p.ahorroLetras], ['mora', p.mora]];
    const texto = montos.filter(([, v]) => v > 0).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' · ');
    return p.letra === null ? texto : `Letra ${p.letra}: ${texto}`;
  }

  private desglosarLinea(linea: Linea): void {
    this.api.desglosarPago(linea.destino.usuarioId, linea.destino.referenciaId!, linea.importe).subscribe({
      next: (partes) => this.lineas.update((l) => l.map((x) => (x.destino === linea.destino ? { ...x, partes } : x))),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  private limpiarConcepto(): void {
    this.concepto.set('');
    this.meses.set(new Set());
    this.importe = null;
    this.consultarDesglose();
  }

  protected etiquetaMes(periodo: string): string {
    return MESES[Number(periodo.slice(5, 7)) - 1];
  }

  protected mesPagado(m: MesAporte): boolean {
    return this.concepto() === 'CAJA_CHICA' ? m.cajaChicaPagado : m.obligatorioPagado;
  }

  protected mesNoDisponible(m: MesAporte): boolean {
    const id = this.ficha()?.persona.usuarioId;
    const tipo = this.concepto();
    return this.mesPagado(m) || this.lineas().some((l) => l.destino.usuarioId === id && l.destino.tipo === tipo
      && !!l.destino.periodos?.includes(m.periodo));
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

  protected puedeAgregar(): boolean {
    if (!this.concepto()) {
      return false;
    }
    return this.porMeses() ? this.meses().size > 0 : !!this.importe && this.importe > 0;
  }

  protected agregar(): void {
    const f = this.ficha();
    if (!f || !this.puedeAgregar()) {
      return;
    }
    const o = f.opciones;
    const valor = this.concepto();
    const para = f.persona.nombre;
    let linea: Linea;
    if (valor.startsWith('C:')) {
      const c = this.creditoElegido()!;
      // Una sola línea por crédito: dos se cobrarían una después de otra y su reparto no sería el mostrado.
      const importe = redondear(this.importe! + this.yaAgregado());
      linea = { destino: { usuarioId: o.usuarioId, tipo: 'CUOTA_CREDITO', referenciaId: c.id, importe }, para,
        concepto: `Crédito ${c.codigo}`, importe };
    } else if (valor.startsWith('A:')) {
      const a = o.ahorros.find((x) => x.id === Number(valor.slice(2)))!;
      linea = { destino: { usuarioId: o.usuarioId, tipo: 'AHORRO', referenciaId: a.id, importe: this.importe! }, para,
        concepto: `Ahorro «${a.nombre}»`, importe: this.importe! };
    } else if (this.porMeses()) {
      const periodos = [...this.meses()].sort();
      const tipo = valor as 'APORTE_OBLIGATORIO' | 'CAJA_CHICA';
      linea = { destino: { usuarioId: o.usuarioId, tipo, periodos }, para,
        concepto: `${tipo === 'CAJA_CHICA' ? 'Caja chica' : 'Aporte mensual'}: ${periodos.map((p) => this.etiquetaMes(p)).join(', ')}`,
        importe: this.importeMeses() };
    } else {
      const tipo = valor as 'APORTE_PERSONAL' | 'CUENTA';
      linea = { destino: { usuarioId: o.usuarioId, tipo, importe: this.importe! }, para,
        concepto: tipo === 'CUENTA' ? 'Depósito a la cuenta principal' : 'Aporte personal', importe: this.importe! };
    }
    const mismoCredito = (l: Linea) => linea.destino.tipo === 'CUOTA_CREDITO' && l.destino.tipo === 'CUOTA_CREDITO'
      && l.destino.referenciaId === linea.destino.referenciaId;
    this.lineas.update((l) => (l.some(mismoCredito) ? l.map((x) => (mismoCredito(x) ? linea : x)) : [...l, linea]));
    if (linea.destino.tipo === 'CUOTA_CREDITO') {
      this.desglosarLinea(linea);
    }
    // Por defecto paga la primera persona de la lista; el tesorero puede cambiarla.
    if (this.pagadorId() === null) {
      this.pagadorId.set(o.usuarioId);
    }
    this.limpiarConcepto();
  }

  protected quitar(indice: number): void {
    this.lineas.update((l) => l.filter((_, i) => i !== indice));
    this.consultarDesglose();
    const personas = this.personasDelCobro();
    if (!personas.some((p) => p.usuarioId === this.pagadorId())) {
      this.pagadorId.set(personas[0]?.usuarioId ?? null);
      this.origen.set('EFECTIVO');
    }
  }

  protected elegirPagador(id: number): void {
    this.pagadorId.set(id);
    // Los saldos son de cada persona: al cambiar quién paga, se vuelve a efectivo.
    if (this.conSaldo()) {
      this.origen.set('EFECTIVO');
    }
  }

  protected elegirArchivos(evento: Event): void {
    this.archivos = Array.from((evento.target as HTMLInputElement).files ?? []).slice(0, 1);
  }

  protected listoParaCobrar(): boolean {
    if (!this.lineas().length || this.pagadorId() === null) {
      return false;
    }
    if (this.conSaldo()) {
      return this.saldoOrigen() >= this.total() && this.lineas().every((l) => l.destino.usuarioId === this.pagadorId());
    }
    return true;
  }

  protected async cobrar(): Promise<void> {
    const pagador = this.personasDelCobro().find((p) => p.usuarioId === this.pagadorId());
    const forma = this.origen() === 'EFECTIVO' ? 'en efectivo' : this.origen() === 'TRANSFERENCIA' ? 'por transferencia'
      : this.origen() === 'CUENTA' ? 'con el saldo de su cuenta principal' : 'con su ahorro';
    const ok = await this.dialogo.confirmar(
      `¿Cobrar ${this.total().toFixed(2)} USD ${forma}, pagados por ${pagador?.nombre}? Se aplica en este momento.`, 'Cobrar');
    if (!ok) {
      return;
    }
    const [origen, ahorro] = this.origen().split(':') as [OrigenCobro, string | undefined];
    const archivos = this.conSaldo() ? [] : this.archivos;
    const nombreOrigen = origen === 'CUENTA' ? 'la cuenta principal'
      : `el ahorro «${this.fichaPagador()?.ahorros.find((a) => a.id === Number(ahorro))?.nombre ?? ''}»`;
    this.error.set(null);
    this.enviando.set(true);
    this.api.cobrarEnVentanilla(this.pagadorId()!, this.lineas().map((l) => l.destino), origen, ahorro ? Number(ahorro) : null,
      archivos, this.claveCobro).subscribe({
      next: (r) => {
        this.claveCobro = crypto.randomUUID();
        this.enviando.set(false);
        this.recibo.set({ ...r, origen: nombreOrigen, pagador: pagador?.nombre ?? '', fecha: new Date(),
          telefono: this.fichas().get(this.pagadorId()!)?.persona.telefono ?? null,
          forma: origen === 'EFECTIVO' ? 'Efectivo' : origen === 'TRANSFERENCIA' ? 'Transferencia'
            : origen === 'CUENTA' ? 'Saldo de su cuenta principal' : 'Saldo de ' + nombreOrigen });
        this.lineas.set([]);
        this.pagadorId.set(null);
        this.origen.set('EFECTIVO');
        this.archivos = [];
        const entrada = this.archivo()?.nativeElement;
        if (entrada) {
          entrada.value = '';
        }
        // Cobrado: la ventanilla queda lista para la siguiente persona (06/12/2026). Solo queda el recibo a la vista.
        this.cambiarPersona();
        this.fichas.set(new Map());
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  // --- Entregar

  protected listoParaEntregar(): boolean {
    if (!this.importeRetiro || this.importeRetiro <= 0) {
      return false;
    }
    return this.medioRetiro === 'EFECTIVO'
      || (!!this.banco.trim() && !!this.numeroCuenta.trim() && !!this.titular.trim());
  }

  protected async entregar(): Promise<void> {
    const f = this.ficha();
    if (!f || !this.listoParaEntregar()) {
      return;
    }
    const [origen, ahorro] = this.origenRetiro.split(':') as ['CUENTA' | 'AHORRO', string | undefined];
    const ok = await this.dialogo.confirmar(
      `¿Entregar ${this.importeRetiro!.toFixed(2)} USD ${this.medioRetiro === 'EFECTIVO' ? 'en efectivo' : 'por transferencia'} a ${f.persona.nombre}? Sale de la caja en este momento.`,
      'Entregar dinero');
    if (!ok) {
      return;
    }
    const aBanco = this.medioRetiro === 'TRANSFERENCIA';
    this.error.set(null);
    this.enviando.set(true);
    this.api.entregarEnVentanilla({
      usuarioId: f.persona.usuarioId, origen, ahorroId: ahorro ? Number(ahorro) : null, importe: this.importeRetiro!,
      medio: this.medioRetiro, banco: aBanco ? this.banco.trim() : null, tipoCuenta: aBanco ? this.tipoCuenta : null,
      numeroCuenta: aBanco ? this.numeroCuenta.trim() : null, titularCuenta: aBanco ? this.titular.trim() : null,
    }, this.claveRetiro).subscribe({
      next: (r) => {
        this.claveRetiro = crypto.randomUUID();
        this.enviando.set(false);
        this.entregado.set(r);
        this.importeRetiro = null;
        this.refrescarFichas();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  // --- Abrir ahorro

  private limpiarAhorro(): void {
    this.abierto.set(null);
    this.tipoAhorro = 'NORMAL';
    this.nombreAhorro = '';
    this.importePlazo = null;
    this.plazoAhorro = null;
  }

  protected listoParaAbrir(): boolean {
    if (!this.nombreAhorro.trim()) {
      return false;
    }
    return this.tipoAhorro === 'NORMAL'
      || (!!this.importePlazo && this.importePlazo > 0 && this.importePlazo <= (this.ficha()?.saldoCuenta ?? 0) && !!this.plazoAhorro);
  }

  protected async abrirAhorro(): Promise<void> {
    const f = this.ficha();
    if (!f || !this.listoParaAbrir()) {
      return;
    }
    const plazo = this.tipoAhorro === 'PLAZO_FIJO';
    if (plazo) {
      const ok = await this.dialogo.confirmar(
        `¿Abrir un plazo fijo de ${this.importePlazo!.toFixed(2)} USD a ${this.plazoAhorro} meses para ${f.persona.nombre}? Sale de su cuenta principal y no se puede retirar hasta que termine.`,
        'Abrir plazo fijo');
      if (!ok) {
        return;
      }
    }
    this.error.set(null);
    this.enviando.set(true);
    const cuerpo = plazo ? { nombre: this.nombreAhorro.trim(), importe: this.importePlazo!, plazoMeses: this.plazoAhorro! }
      : { nombre: this.nombreAhorro.trim() };
    this.api.abrirAhorroEnVentanilla(f.persona.usuarioId, cuerpo, this.claveAhorro).subscribe({
      next: (a) => {
        this.claveAhorro = crypto.randomUUID();
        this.enviando.set(false);
        this.limpiarAhorro();
        this.abierto.set(a);
        this.refrescarFichas();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  /** Lleva al cobro con el ahorro recién abierto ya elegido, cuando la ficha ya lo incluye. */
  protected depositarEn(ahorroId: number): void {
    const f = this.ficha();
    if (!f) {
      return;
    }
    this.api.fichaVentanilla(f.persona.usuarioId).subscribe({
      next: (nueva) => {
        this.guardarFicha(nueva);
        this.ficha.set(nueva);
        this.modo.set('cobrar');
        this.recibo.set(null);
        this.elegirConcepto(`A:${ahorroId}`);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
}
