import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CalendarCheck, HandCoins, LucideAngularModule, Plus } from 'lucide-angular';
import { Observable, of, switchMap } from 'rxjs';

import { Ahorro, ApiService, Credito, Perfil, ProductosCredito, Simulacion, SolicitudCupo, VotoCredito } from '../../core/services/api';
import { alCambiar } from '../../core/services/tiempo-real';
import { ElegirModalidad } from '../../shared/components/elegir-modalidad';
import { ElegirMeses } from '../../shared/components/elegir-meses';
import { Estado } from '../../shared/components/estado';
import { ElegirOrigen } from '../../shared/components/elegir-origen';
import { Ventana } from '../../shared/components/ventana';
import { DocumentosCredito } from './documentos-credito';
import { AREAS_APROBACION, nombreArea, nombreFamilia } from '../../shared/utils/etiquetas';
import { DialogoService } from '../../shared/components/dialogo';
import { llevarADepositarSiFaltaSaldo, mensajeDeError } from '../../shared/utils/errores';
import { FormDatosCredito } from '../configuracion/form-datos-credito';
import { ModalidadPipe } from '../../shared/utils/modalidad.pipe';

@Component({
  selector: 'app-creditos',
  imports: [ModalidadPipe, CurrencyPipe, DatePipe, DecimalPipe, DocumentosCredito, ElegirMeses, ElegirModalidad, ElegirOrigen, Estado, FormDatosCredito, FormsModule, LucideAngularModule, NgTemplateOutlet, Ventana],
  template: `
    <h1>Créditos</h1>
    <!-- Pedido del propietario (01/01/2027): las tres acciones quedan a la vista al bajar, como en Ahorros. -->
    <div class="acciones-principales acciones-fijas">
      <button type="button" (click)="abrirPago('EMERGENTE')"><lucide-icon [img]="iconos.HandCoins" [size]="18" aria-hidden="true" /> Pagar emergente</button>
      <button type="button" (click)="abrirPago('LETRAS')"><lucide-icon [img]="iconos.CalendarCheck" [size]="18" aria-hidden="true" /> Pagar letras</button>
      <button type="button" class="secundario" (click)="abrirSolicitud()"><lucide-icon [img]="iconos.Plus" [size]="18" aria-hidden="true" /> Solicitar crédito</button>
    </div>
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (aviso()) { <p class="exito" role="status">{{ aviso() }}</p> }

    @if (atrasadas() > 0) {
      <p class="alerta-atraso" role="alert">Tiene {{ atrasadas() }} {{ atrasadas() === 1 ? 'letra atrasada' : 'letras atrasadas' }}.
        @if (mora() > 0) { La mora acumulada es de {{ mora() | currency: 'USD' }} y sube cada día hasta que pague la letra. }</p>
    }

    <section class="total">
      <div>
        <h2>Total que debe</h2>
        <p class="total-importe">{{ totalDeuda() | currency: 'USD' }}</p>
      </div>
      <p class="total-partes">
        <span>Capital<strong>{{ totalCapital() | currency: 'USD' }}</strong></span>
        <span>Créditos activos<strong>{{ activos().length }}</strong></span>
        @if (mora() > 0) { <span>Mora<strong>{{ mora() | currency: 'USD' }}</strong></span> }
      </p>
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Créditos a letras</h2>
      @for (c of deLetras(); track c.id) {
        <ng-container *ngTemplateOutlet="tarjetaCredito; context: { $implicit: c }" />
      } @empty {
        <p class="vacio">No tiene créditos a letras vigentes.</p>
      }
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Créditos emergentes</h2>
      @for (c of emergentes(); track c.id) {
        <ng-container *ngTemplateOutlet="tarjetaCredito; context: { $implicit: c }" />
      } @empty {
        <p class="vacio">No tiene créditos emergentes vigentes.</p>
      }
    </section>

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Solicitudes en trámite</h2>
      @for (c of solicitados(); track c.id) {
        <section class="tarjeta">
          <div class="encabezado-tarjeta">
            <h2>{{ familia(c.familia) }} {{ c.modalidad | modalidad }} <span class="codigo">{{ c.codigo }}</span></h2>
            <app-estado [valor]="c.estado" />
          </div>
          <p>Solicitud de {{ c.importe | currency: 'USD' }}@if (c.plazoMeses) { a {{ c.plazoMeses }} {{ c.familia === 'EMERGENTE_CLIENTE' ? (c.plazoMeses === 1 ? 'mes' : 'meses') : (c.plazoMeses === 1 ? 'letra' : 'letras') }} }, enviada el {{ c.creadoEn | date: 'dd/MM/yyyy' : 'America/Guayaquil' }}.</p>
          @if (c.origenEncaje) { <p class="suave"><strong>Encaje:</strong> {{ origen(c.origenEncaje) }}.</p> }
          <ng-container *ngTemplateOutlet="votos; context: { $implicit: c.aprobaciones, vice: c.votaVicepresidencia }" />
          @if (exigeFirmada(c)) {
            @if (c.documentos === 0) {
              <p class="alerta-atraso mt-3">Falta al menos un documento PDF: sin él no se puede aprobar.</p>
            }
            <app-documentos-credito [creditoId]="c.id" />
          }
        </section>
      }
      @for (s of cupoPendiente(); track s.id) {
        <section class="tarjeta">
          <div class="encabezado-tarjeta">
            <h2>Retiro de cupo emergente <span class="codigo">{{ s.codigo }}</span></h2>
            <app-estado [valor]="s.estado" />
          </div>
          <p>{{ s.importe | currency: 'USD' }}, pedido el {{ s.creadoEn | date: 'dd/MM/yyyy' : 'America/Guayaquil' }}.</p>
          <ng-container *ngTemplateOutlet="votos; context: { $implicit: s.aprobaciones, vice: s.votaVicepresidencia }" />
        </section>
      }
      @if (!solicitados().length && !cupoPendiente().length) {
        <p class="vacio">No tiene solicitudes en trámite.</p>
      }
      @if (ultimoRechazo(); as r) {
        <p class="suave mt-3"><strong>Último retiro de cupo rechazado:</strong> {{ r.importe | currency: 'USD' }}. {{ r.motivo }}</p>
      }
    </section>

    @if (cargando()) { <p class="cargando" role="status">Cargando…</p> }

    <section class="seccion seccion-dividida">
      <h2 class="seccion-titulo">Historial de créditos</h2>
      @if (historial().length) {
        <div class="tabla">
          <table>
            <thead><tr><th scope="col">Código</th><th scope="col">Crédito</th><th scope="col">Solicitado</th><th scope="col">Terminado</th><th scope="col" class="num">Importe</th><th scope="col" class="num">Letras</th><th scope="col" class="num">Pendiente</th><th scope="col">Estado</th></tr></thead>
            <tbody>
              @for (c of historial(); track c.id) {
                <tr>
                  <td class="codigo">{{ c.codigo }}</td>
                  <td>{{ familia(c.familia) }} <strong>{{ c.modalidad | modalidad }}</strong>
                    @if (c.motivoRechazo) { <br /><small class="suave">{{ c.motivoRechazo }}</small> }
                    @if (c.precanceladoEn) { <br /><small class="suave">Pagado por adelantado</small> }
                  </td>
                  <td>{{ c.creadoEn | date: 'dd/MM/yyyy' : 'America/Guayaquil' }}</td>
                  <td>{{ c.finalizadoEn ? (c.finalizadoEn | date: 'dd/MM/yyyy' : 'America/Guayaquil') : '—' }}</td>
                  <td class="num">{{ c.importe | currency: 'USD' }}</td>
                  <td class="num">{{ c.plazoMeses ?? '—' }}</td>
                  <td class="num">{{ c.totalPendiente | currency: 'USD' }}</td>
                  <td><app-estado [valor]="c.estado" /></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="vacio">Aún no tiene créditos.</p>
      }
    </section>

    @if (pagando(); as tipo) {
      <app-ventana [titulo]="tipo === 'LETRAS' ? 'Pagar letras' : 'Pagar emergente'" [conDatos]="pagoConDatos()" (cerrada)="pagando.set(null)">
        @if (creditosPara(tipo).length) {
          <form (ngSubmit)="continuarPago(tipo)">
            <label>¿Qué crédito?
              <select name="creditoPago" [ngModel]="creditoPago" (ngModelChange)="elegirCredito($event)">
                <option [ngValue]="null" disabled>Elija un crédito</option>
                @for (c of creditosPara(tipo); track c.id) {
                  <option [ngValue]="c.id">{{ c.codigo }}: {{ familia(c.familia) }} {{ c.modalidad | modalidad }}</option>
                }
              </select>
            </label>
            @if (creditoDelPago(); as c) {
              <p>
                @if (siguiente(c); as q) { {{ nombreCuota(c, q.numero) }}: <strong>{{ pendienteSiguiente(c) | currency: 'USD' }}</strong> · }
                Debe en total <strong>{{ c.totalPendiente | currency: 'USD' }}</strong>
              </p>
            }
            <label>Importe (USD) <input type="number" min="0" step="any" name="importeDelPago" placeholder="0" [(ngModel)]="importeDelPago" /></label>
            <app-elegir-origen #origen [(valor)]="origenDinero" [importe]="importeDelPago" />
            @if (superaDeuda()) { <p class="error" role="alert">Es más de lo que debe en este crédito.</p> }
            <div class="dialogo-acciones"><button type="submit" [disabled]="!puedePagar() || !origen.listo()">Continuar al pago</button></div>
          </form>
        } @else {
          <p>{{ tipo === 'LETRAS' ? 'No tiene créditos a letras por pagar.' : 'No tiene créditos emergentes por pagar.' }}</p>
        }
      </app-ventana>
    }

    @if (solicitando()) {
      <app-ventana titulo="Solicitar crédito" [ancha]="tipoSolicitud() === 'LETRAS' && !enviada()" [conDatos]="solicitudConDatos()" [ocupada]="enviando()" (cerrada)="solicitando.set(false)">
        @if (enviada()) {
          <!-- Se confirma aquí y el formulario no vuelve solo: así nadie la envía dos veces por no ver el aviso. -->
          <p class="exito" role="status">Solicitud enviada. El dinero llega a su cuenta cuando la aprueben las tres áreas.</p>
          <div class="dialogo-acciones"><button type="button" (click)="solicitando.set(false)">Listo</button></div>
        } @else if (productos(); as p) {
          <label>¿Qué crédito quiere?
            <select name="tipoSolicitud" [ngModel]="tipoSolicitud()" (ngModelChange)="tipoSolicitud.set($event)">
              <option [ngValue]="null" disabled>Elija una opción</option>
              <option value="EMERGENTE">{{ p.perfil === 'SOCIO' ? 'Cupo emergente' : 'Crédito emergente' }}</option>
              <option value="LETRAS">Crédito a letras</option>
            </select>
          </label>
          @if (tipoSolicitud() === 'EMERGENTE') {
            @if (p.perfil === 'SOCIO') {
              <p>Utilizado: {{ p.cupoUtilizado | currency: 'USD' }} · Disponible: <strong>{{ p.cupoDisponible | currency: 'USD' }}</strong></p>
              <p class="suave">Interés {{ p.emergenteInteres | number: '1.0-4' }} % y desgravamen {{ p.emergenteDesgravamen | number: '1.0-4' }} % diarios.</p>
              @if (p.promocionAbierta) {
                <label>Destino
                  <select name="destino" [(ngModel)]="promocion">
                    <option [ngValue]="null">Cupo general</option>
                    <option [ngValue]="p.promocionAbierta">Promoción {{ p.promocionAbierta }} (hasta {{ p.promocionLimite | currency: 'USD' }}, {{ p.promocionTasa | number: '1.0-4' }} % diario)</option>
                  </select>
                </label>
              }
            } @else {
              <p>Hasta {{ p.emergenteLimite | currency: 'USD' }}, una vez al mes, a pagar en 1, 2 o 3 meses.</p>
              <p class="suave">Interés {{ p.emergenteInteres | number: '1.0-4' }} % y desgravamen {{ p.emergenteDesgravamen | number: '1.0-4' }} % mensuales.</p>
            }
            <form (ngSubmit)="pedirEmergente(p)">
              <label>Importe (USD)
                <input type="number" min="0" step="1" name="emergente" [(ngModel)]="importeEmergente" />
              </label>
              @if (p.perfil === 'CLIENTE') {
                <app-elegir-meses [(valor)]="mesesEmergente" [importe]="importeEmergente" [interes]="p.emergenteInteres" [desgravamen]="p.emergenteDesgravamen" />
                <label>Solicitud firmada en PDF (obligatoria)
                  <input type="file" accept="application/pdf,.pdf" multiple (change)="elegirFirmadaEmergente($event)" />
                </label>
                <p class="suave">Imprima la solicitud de crédito, fírmela y súbala escaneada o fotografiada como PDF.</p>
              }
              <button type="submit" [disabled]="enviando() || !importeEmergente || importeEmergente <= 0 || (p.perfil === 'CLIENTE' && (!mesesEmergente || !firmadaEmergente.length))">{{ enviando() ? 'Enviando…' : 'Solicitar' }}</button>
            </form>
          } @else if (tipoSolicitud() === 'LETRAS') {
            <form (ngSubmit)="simular()">
              <app-elegir-modalidad [letras]="p.letras" [(valor)]="modalidad" />
              <label>Importe (USD, de {{ p.importeMinimo | number }} a {{ p.importeMaximo | number }})
                <input type="number" min="0" name="importe" step="1" [(ngModel)]="importe" />
              </label>
              <label>Plazo (de {{ p.plazoMinimo }} a {{ p.plazoMaximo }} meses)
                <input type="number" name="plazo" step="1" [(ngModel)]="plazo" />
              </label>
              <button type="submit" class="secundario" [disabled]="!importe || !plazo">Simular</button>
            </form>
            @if (simulacion(); as s) {
              <p class="mt-4">Al inicio: encaje <strong>{{ s.encaje | currency: 'USD' }}</strong> (se devuelve al terminar) y suministros <strong>{{ s.suministros | currency: 'USD' }}</strong> (no se devuelven).</p>
              <div class="tabla">
                <table>
                  <thead><tr><th scope="col">N.º</th><th scope="col" class="num">Capital</th><th scope="col" class="num">Interés</th><th scope="col" class="num">Desgravamen</th><th scope="col" class="num">Ahorro letras</th><th scope="col" class="num">Total</th></tr></thead>
                  <tbody>
                    @for (l of s.cuotas; track l.numero) {
                      <tr>
                        <td>{{ l.numero }}</td>
                        <td class="num">{{ l.capital | currency: 'USD' }}</td>
                        <td class="num">{{ l.interes | currency: 'USD' }}</td>
                        <td class="num">{{ l.fondoDesgravamen | currency: 'USD' }}</td>
                        <td class="num">{{ l.ahorroLetras | currency: 'USD' }}</td>
                        <td class="num">{{ l.total | currency: 'USD' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="tarjeta mt-4">
                <h3>Solicitar este crédito</h3>
                @if (!datosConfirmados()) {
                  <p><strong>Paso 1 de 2.</strong> Revise sus datos para el crédito.</p>
                  @if (perfil(); as pf) {
                    <app-form-datos-credito [perfil]="pf" textoBoton="Mis datos son correctos, continuar" (guardado)="datosListos($event)" />
                  }
                } @else {
                  <p><strong>Paso 2 de 2.</strong> Encaje, suministros y solicitud firmada. <button type="button" class="enlace-boton" (click)="datosConfirmados.set(false)">Volver a mis datos</button></p>
                  <label>¿De dónde pagará el encaje y los suministros, {{ s.encaje + s.suministros | currency: 'USD' }} en total?
                    <select name="origenEncaje" [(ngModel)]="origenEncaje">
                      <option value="">Elija una opción</option>
                      <option value="EFECTIVO">En efectivo, al aprobarse</option>
                      <option value="CUENTA">De mi cuenta principal</option>
                      <option value="AHORROS">De mis ahorros</option>
                      <option value="CREDITO">Descontado del crédito</option>
                    </select>
                  </label>
                  @if (origenEncaje === 'AHORROS') {
                    <label>Ahorro del que se descuenta
                      <select name="ahorroEncaje" [(ngModel)]="ahorroEncaje">
                        @for (a of ahorrosNormales(); track a.id) { <option [ngValue]="a.id">{{ a.nombre }}: {{ a.saldo | currency: 'USD' }}</option> }
                      </select>
                    </label>
                  }
                  @if (origenEncaje === 'CREDITO') {
                    <p class="suave"><strong>Descontado del crédito:</strong> recibirá {{ s.importe - s.encaje - s.suministros | currency: 'USD' }} en su cuenta.</p>
                  }
                  <label>{{ p.perfil === 'CLIENTE' ? 'Solicitud firmada en PDF (obligatoria)' : 'Documentos en PDF (puede subirlos después, pero sin al menos uno no se aprueba)' }}, puede elegir varios
                    <input type="file" accept="application/pdf,.pdf" multiple (change)="elegirDocumentos($event)" />
                  </label>
                  @if (documentos.length) { <p class="suave">{{ documentos.length }} {{ documentos.length === 1 ? 'documento elegido' : 'documentos elegidos' }}.</p> }
                  <button type="button" [disabled]="enviando() || !origenEncaje || (origenEncaje === 'AHORROS' && !ahorroEncaje) || (p.perfil === 'CLIENTE' && !documentos.length)" (click)="solicitar()">{{ enviando() ? 'Enviando…' : 'Solicitar este crédito' }}</button>
                }
              </div>
            }
          }
          @if (error()) { <p class="error mt-3" role="alert">{{ error() }}</p> }
        } @else {
          <p class="cargando" role="status">Cargando…</p>
        }
      </app-ventana>
    }

    <ng-template #votos let-lista let-vice="vice">
      <ul class="votos" aria-label="Aprobaciones">
        @for (a of areas; track a) {
          @if (votoDe(lista, a); as v) {
            <li [class.aprueba]="v.decision === 'APROBAR'" [class.rechaza]="v.decision === 'RECHAZAR'">
              {{ area(a, vice) }}: {{ v.decision === 'APROBAR' ? 'aprobó' : 'rechazó' }}
            </li>
          } @else {
            <li>{{ area(a, vice) }}: pendiente</li>
          }
        }
      </ul>
    </ng-template>

    <!-- Plegado al abrir (pedido del propietario, 26/12/2026): con varios créditos había que bajar mucho para hallar uno. -->
    <ng-template #tarjetaCredito let-c>
      <details class="tarjeta plegable">
        <summary>
          <div class="plegable-resumen">
            <div class="encabezado-tarjeta">
              <h2>{{ familia(c.familia) }} {{ c.modalidad | modalidad }} <span class="codigo">{{ c.codigo }}</span></h2>
              @if (c.letrasAtrasadas > 0) {
                <span class="estado estado-peligro">{{ c.letrasAtrasadas }} {{ c.letrasAtrasadas === 1 ? 'atrasada' : 'atrasadas' }}</span>
              }
            </div>
            @if (siguiente(c); as q) {
              <p class="plegable-letra">{{ nombreCuota(c, q.numero) }}: <strong>{{ pendienteSiguiente(c) | currency: 'USD' }}</strong></p>
              <p>{{ q.diasAtraso > 0 ? 'Venció' : 'Vence' }} el {{ q.vencimiento | date: 'dd/MM/yyyy' : 'UTC' }}</p>
              <p class="suave">{{ porMeses(c) ? 'Si paga todo hoy:' : 'Debe en total' }} {{ c.totalPendiente | currency: 'USD' }}</p>
            } @else {
              <p>Debe <strong>{{ c.totalPendiente | currency: 'USD' }}</strong></p>
            }
          </div>
        </summary>
        <div class="plegable-detalle">
        @if (esCupo(c)) {
          <ng-container *ngTemplateOutlet="datosCredito" />
          <div class="acciones"><button type="button" (click)="abrirPago('EMERGENTE', c.id)">Pagar</button></div>
        } @else {
          <div class="tabla">
            <table>
              <thead><tr><th scope="col">N.º</th><th scope="col">Vence</th><th scope="col" class="num">{{ c.familia === 'LETRAS' ? 'Letra' : 'Pago' }}</th><th scope="col" class="num">Capital</th><th scope="col" class="num">Interés</th><th scope="col" class="num">Desgravamen</th><th scope="col" class="num">Ahorro letras</th>@if (c.tasaMora > 0) { <th scope="col" class="num">Mora</th> }<th scope="col">Estado</th></tr></thead>
              <tbody>
                @for (l of c.cuotas; track l.numero) {
                  <tr>
                    <td>{{ l.numero }}</td>
                    <td>{{ l.vencimiento | date: 'dd/MM/yyyy' : 'UTC' }}</td>
                    <td class="num"><strong>{{ l.total | currency: 'USD' }}</strong></td>
                    <td class="num">{{ l.capital | currency: 'USD' }}</td>
                    <td class="num">{{ l.interes | currency: 'USD' }}</td>
                    <td class="num">{{ l.fondoDesgravamen | currency: 'USD' }}</td>
                    <td class="num">{{ l.ahorroLetras | currency: 'USD' }}</td>
                    @if (c.tasaMora > 0) { <td class="num">{{ l.mora | currency: 'USD' }}</td> }
                    <td>
                      @if (c.cuotasPagadas.includes(l.numero)) {
                        <span class="estado estado-exito">Pagada</span>
                      } @else if (l.diasAtraso > 0) {
                        <span class="estado estado-peligro">Atrasada {{ l.diasAtraso }} {{ l.diasAtraso === 1 ? 'día' : 'días' }}</span>
                      } @else if (l.pagado > 0) {
                        <span class="estado estado-informacion">Pagado {{ l.pagado | currency: 'USD' }}</span>
                      } @else {
                        <span class="estado estado-neutro">Pendiente</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (esUltima(c) && c.familia === 'LETRAS') {
            <!-- «Pagar» no usa el ahorro letras ni el encaje: con ellos, la última letra se paga aquí mismo. -->
            <label><input type="checkbox" [(ngModel)]="usarAhorro" /> Usar ahorro letras en esta última letra</label>
            <label><input type="checkbox" [(ngModel)]="usarEncaje" /> Usar encaje en esta última letra</label>
          }
          @if (alDia(c)) {
            <p>Está al día con el interés. Lo que pague ahora baja el capital.</p>
          } @else {
            <p>Falta de {{ c.familia === 'LETRAS' ? 'la siguiente letra' : 'este mes' }}: <strong>{{ pendienteSiguiente(c) | currency: 'USD' }}</strong></p>
          }
          @if (porMeses(c)) {
            <p class="suave">Cada mes paga el interés y, en el último, también el capital. Si paga todo hoy son <strong>{{ c.totalPendiente | currency: 'USD' }}</strong>: no se cobran los meses que aún no empiezan.</p>
          }
          @if (c.familia === 'LETRAS') { <p class="suave">Puede pagar más: lo que exceda pasa a las siguientes letras.</p> }
          <div class="acciones">
            @if (esUltima(c) && c.familia === 'LETRAS' && (usarAhorro || usarEncaje)) {
              <button type="button" [disabled]="enviando()" (click)="pagarUltima(c)">{{ enviando() ? 'Pagando…' : 'Pagar ahora; lo que falte sale de mi cuenta principal' }}</button>
            } @else {
              <button type="button" (click)="abrirPago(c.familia === 'LETRAS' ? 'LETRAS' : 'EMERGENTE', c.id)">Pagar</button>
            }
          </div>
          <p class="suave">Si paga solo una parte, se cobra en este orden: {{ c.familia === 'LETRAS' ? 'capital, desgravamen, interés, ahorro letras y mora' : 'interés, desgravamen, capital y mora' }}.</p>
          <ng-container *ngTemplateOutlet="datosCredito" />
          @if (c.familia === 'LETRAS') {
            @if (c.precancelable) {
              <div class="tarjeta mt-4">
                <h3>Pagar todo el crédito</h3>
                <p>Ya puede terminar el crédito pagando todo el capital pendiente@if (c.moraPendiente > 0) { y su mora }: <strong>{{ c.capitalPendiente + c.moraPendiente | currency: 'USD' }}</strong>. Sin interés, desgravamen ni ahorro letras de las letras que faltan. Su encaje y ahorro letras vuelven a su cuenta.</p>
                <button type="button" [disabled]="enviando()" (click)="precancelar(c)">Pagar todo el crédito</button>
              </div>
            } @else {
              <p class="suave">Podrá pagar todo el crédito, solo con su capital, cuando tenga {{ c.letrasParaPrecancelar }} letras pagadas. Lleva {{ c.cuotasPagadas.length }}.</p>
            }
          }
        }
        </div>
        <!-- La letra va primero (pedido del propietario, 26/12/2026): tasas y totales, después de las letras y el pago. -->
        <ng-template #datosCredito>
          <p class="suave">
            Interés {{ c.tasaInteres | number: '1.0-4' }} %{{ c.unidadTasa === 'PCT_DIARIO' ? ' diario' : ' mensual' }}
            @if (c.tasaDesgravamen > 0) { · desgravamen {{ c.tasaDesgravamen | number: '1.0-4' }} % }
          </p>
          <div class="importes">
            <div>Capital pendiente<p class="importe">{{ c.capitalPendiente | currency: 'USD' }}</p></div>
            <div>{{ esCupo(c) ? 'Total a pagar con interés' : 'Total pendiente' }}<p class="importe">{{ c.totalPendiente | currency: 'USD' }}</p></div>
            @if (c.tasaMora > 0) { <div>Mora ({{ c.tasaMora | currency: 'USD' }} por día)<p class="importe">{{ c.moraPendiente | currency: 'USD' }}</p></div> }
            @if (c.familia === 'LETRAS') {
              <div>Encaje<p class="importe">{{ c.encaje | currency: 'USD' }}</p></div>
              @if (c.suministros !== null) { <div>Suministros (al inicio, no se devuelven)<p class="importe">{{ c.suministros | currency: 'USD' }}</p></div> }
              <div>Ahorro letras<p class="importe">{{ c.ahorroLetras | currency: 'USD' }}</p></div>
            }
          </div>
        </ng-template>
      </details>
    </ng-template>
  `,
})
export class Creditos implements OnInit {
  private readonly api = inject(ApiService);
  private readonly dialogo = inject(DialogoService);
  private readonly router = inject(Router);

  protected readonly iconos = { CalendarCheck, HandCoins, Plus };
  protected readonly areas = AREAS_APROBACION;
  protected readonly area = nombreArea;
  protected readonly creditos = signal<Credito[]>([]);
  private readonly vigentes = computed(() => this.creditos().filter((c) =>
    c.estado === 'ACTIVO' && !(this.esCupo(c) && c.totalPendiente === 0)));
  protected readonly deLetras = computed(() => this.vigentes().filter((c) => c.familia === 'LETRAS'));
  protected readonly emergentes = computed(() => this.vigentes().filter((c) => c.familia !== 'LETRAS'));
  protected readonly solicitados = computed(() => this.creditos().filter((c) => c.estado === 'SOLICITADO'));
  protected readonly activos = this.vigentes;
  protected readonly totalDeuda = computed(() => this.activos().reduce((t, c) => t + c.totalPendiente, 0));
  protected readonly totalCapital = computed(() => this.activos().reduce((t, c) => t + c.capitalPendiente, 0));
  /** Todos los créditos, el más reciente primero. */
  protected readonly historial = computed(() => [...this.creditos()].sort((a, b) => b.id - a.id));
  protected readonly atrasadas = computed(() => this.creditos().reduce((t, c) => t + c.letrasAtrasadas, 0));
  protected readonly mora = computed(() => this.creditos().reduce((t, c) => t + c.moraPendiente, 0));
  protected readonly solicitudesCupo = signal<SolicitudCupo[]>([]);
  protected readonly cupoPendiente = computed(() => this.solicitudesCupo().filter((s) => s.estado === 'PENDIENTE'));
  protected readonly ultimoRechazo = computed(() => this.solicitudesCupo().find((s) => s.estado === 'RECHAZADA') ?? null);
  protected readonly ahorrosNormales = signal<Ahorro[]>([]);
  protected readonly perfil = signal<Perfil | null>(null);
  protected readonly datosConfirmados = signal(false);
  protected readonly productos = signal<ProductosCredito | null>(null);
  protected readonly cargando = signal(true);
  protected readonly simulacion = signal<Simulacion | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  /** Mientras una operación está en curso: evita el doble clic y deja ver que se está procesando. */
  protected readonly enviando = signal(false);

  protected modalidad = 'NORMAL';
  protected importe: number | null = null;
  protected plazo: number | null = null;
  protected importeEmergente: number | null = null;
  protected mesesEmergente: number | null = null;
  protected promocion: string | null = null;
  protected usarAhorro = false;
  protected usarEncaje = false;
  protected origenEncaje = '';
  protected ahorroEncaje: number | null = null;
  protected documentos: File[] = [];
  protected firmadaEmergente: File[] = [];

  protected readonly pagando = signal<'EMERGENTE' | 'LETRAS' | null>(null);
  protected creditoPago: number | null = null;
  protected importeDelPago: number | null = null;
  /** Lo que se propuso al elegir el crédito: mientras no se cambie, no hay nada escrito que perder. */
  private importePropuesto: number | null = null;
  private creditoInicial: number | null = null;
  protected readonly origenDinero = signal<string | null>(null);
  protected readonly solicitando = signal(false);
  protected readonly tipoSolicitud = signal<'EMERGENTE' | 'LETRAS' | null>(null);
  protected readonly enviada = signal(false);

  // Una clave por intento: se renueva solo tras un éxito, para que reintentar no duplique.
  private clave: string = crypto.randomUUID();

  constructor() {
    alCambiar(() => this.cargar());
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected familia(codigo: string): string {
    return nombreFamilia(codigo);
  }

  protected creditosPara(tipo: 'EMERGENTE' | 'LETRAS'): Credito[] {
    return tipo === 'LETRAS' ? this.deLetras() : this.emergentes();
  }

  /** Desde un crédito llega ya elegido; con uno solo no hay nada que elegir. */
  protected abrirPago(tipo: 'EMERGENTE' | 'LETRAS', credito?: number): void {
    const creditos = this.creditosPara(tipo);
    this.creditoInicial = credito ?? (creditos.length === 1 ? creditos[0].id : null);
    this.elegirCredito(this.creditoInicial);
    this.origenDinero.set(null);
    this.pagando.set(tipo);
  }

  protected creditoDelPago(): Credito | undefined {
    return this.activos().find((c) => c.id === this.creditoPago);
  }

  /** Propone lo que falta de la próxima letra; en un cupo, todo lo que debe. Se puede cambiar. */
  protected elegirCredito(id: number | null): void {
    this.creditoPago = id;
    const c = this.creditoDelPago();
    const propuesto = c ? (this.esCupo(c) ? c.totalPendiente : this.pendienteSiguiente(c)) : 0;
    this.importePropuesto = propuesto > 0 ? Math.round(propuesto * 100) / 100 : null;
    this.importeDelPago = this.importePropuesto;
  }

  protected pagoConDatos(): boolean {
    return this.importeDelPago !== this.importePropuesto || this.creditoPago !== this.creditoInicial || this.origenDinero() !== null;
  }

  protected superaDeuda(): boolean {
    const c = this.creditoDelPago();
    return !!c && (this.importeDelPago ?? 0) > c.totalPendiente;
  }

  protected puedePagar(): boolean {
    return !!this.creditoDelPago() && (this.importeDelPago ?? 0) > 0 && !this.superaDeuda();
  }

  /** La ventana solo recoge los datos: se paga en «Pagar». */
  protected continuarPago(tipo: 'EMERGENTE' | 'LETRAS'): void {
    if (this.puedePagar() && this.creditosPara(tipo).some((c) => c.id === this.creditoPago)) {
      this.router.navigateByUrl('/app/pagar', { state: { concepto: `C:${this.creditoPago}`, importe: this.importeDelPago, medio: this.origenDinero() } });
    }
  }

  protected abrirSolicitud(): void {
    this.error.set(null);
    this.enviada.set(false);
    this.tipoSolicitud.set(null);
    this.modalidad = 'NORMAL';
    this.importe = null;
    this.plazo = null;
    this.simulacion.set(null);
    this.datosConfirmados.set(false);
    this.origenEncaje = '';
    this.ahorroEncaje = null;
    this.documentos = [];
    this.importeEmergente = null;
    this.mesesEmergente = null;
    this.promocion = null;
    this.firmadaEmergente = [];
    this.solicitando.set(true);
  }

  protected solicitudConDatos(): boolean {
    return !this.enviada() && !!(this.importe || this.plazo || this.simulacion() || this.documentos.length
      || this.importeEmergente || this.mesesEmergente || this.firmadaEmergente.length);
  }

  protected votoDe(lista: VotoCredito[], area: string): VotoCredito | undefined {
    return lista?.find((v) => v.area === area);
  }

  /** Decisión del propietario: sin al menos un PDF no se aprueba, sea cliente o socio (11/12/2026). */
  protected exigeFirmada(c: Credito): boolean {
    return c.familia === 'LETRAS' || c.familia === 'EMERGENTE_CLIENTE';
  }

  protected esCupo(c: Credito): boolean {
    return c.familia === 'EMERGENTE_SOCIO' || c.familia === 'EMERGENTE_ESTACIONAL';
  }

  /** La próxima cuota sin pagar; los cupos no tienen. */
  protected siguiente(c: Credito) {
    return c.cuotas.find((q) => !c.cuotasPagadas.includes(q.numero));
  }

  /** Emergente de cliente pedido a 2 o 3 meses. */
  protected porMeses(c: Credito): boolean {
    return c.familia === 'EMERGENTE_CLIENTE' && c.cuotas.length > 1;
  }

  /** Emergente por meses sin interés por pagar hoy: el mes siguiente aún no empieza. */
  protected alDia(c: Credito): boolean {
    return this.porMeses(c) && c.cuotasPagadas.length > 0 && c.totalPendiente <= c.capitalPendiente;
  }

  protected nombreCuota(c: Credito, numero: number): string {
    return c.familia === 'LETRAS' ? `Letra ${numero} de ${c.cuotas.length}` : this.porMeses(c) ? `Mes ${numero} de ${c.cuotas.length}` : 'Pago';
  }

  protected esUltima(c: Credito): boolean {
    return c.cuotasPagadas.length === c.cuotas.length - 1;
  }

  protected simular(): void {
    this.error.set(null);
    this.datosConfirmados.set(false);
    this.api.simularLetras(this.modalidad, this.importe!, this.plazo!).subscribe({
      next: (s) => this.simulacion.set(s),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected datosListos(p: Perfil): void {
    this.perfil.set(p);
    this.datosConfirmados.set(true);
  }

  protected origen(codigo: string): string {
    return ({ EFECTIVO: 'en efectivo, al aprobarse', CUENTA: 'de su cuenta principal', AHORROS: 'de sus ahorros', CREDITO: 'descontado del crédito' } as Record<string, string>)[codigo] ?? codigo;
  }

  protected elegirDocumentos(evento: Event): void {
    this.documentos = Array.from((evento.target as HTMLInputElement).files ?? []);
  }

  protected elegirFirmadaEmergente(evento: Event): void {
    this.firmadaEmergente = Array.from((evento.target as HTMLInputElement).files ?? []);
  }

  protected solicitar(): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    this.aviso.set(null);
    const ahorro = this.origenEncaje === 'AHORROS' ? this.ahorroEncaje : null;
    const archivos = this.documentos;
    this.api.solicitarLetras(this.modalidad, this.importe!, this.plazo!, this.origenEncaje, ahorro, this.clave).pipe(
      // La solicitud ya existe: si falla la subida, se reintenta desde «Solicitudes en trámite».
      switchMap(({ id }) => (archivos.length ? this.api.subirDocumentosCredito(id, archivos) : of(null))),
    ).subscribe({
      next: () => {
        this.clave = crypto.randomUUID();
        this.enviando.set(false);
        this.simulacion.set(null);
        this.datosConfirmados.set(false);
        this.origenEncaje = '';
        this.ahorroEncaje = null;
        this.documentos = [];
        this.enviada.set(true);
        this.cargar();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
        this.cargar();
      },
    });
  }

  protected pedirEmergente(p: ProductosCredito): void {
    const archivos = this.firmadaEmergente;
    const accion = p.perfil === 'SOCIO'
      ? this.api.disponerCupo(this.importeEmergente!, this.promocion, this.clave)
      : this.api.solicitarEmergente(this.importeEmergente!, this.mesesEmergente!, this.clave).pipe(
        switchMap((r) => {
          const id = (r as { id?: number } | null)?.id;
          return id && archivos.length ? this.api.subirDocumentosCredito(id, archivos) : of(null);
        }),
      );
    this.ejecutar(accion, null, () => {
      this.enviada.set(true);
      this.importeEmergente = null;
      this.mesesEmergente = null;
      this.firmadaEmergente = [];
    });
  }

  /** La última letra con su ahorro letras o su encaje: se cobra justo lo que falta. */
  protected pagarUltima(c: Credito): void {
    const cuerpo = { importe: null, usarAhorroLetras: this.usarAhorro, usarEncaje: this.usarEncaje };
    this.ejecutar(this.api.pagarCredito(c.id, cuerpo, this.clave), 'Pago registrado.', undefined, 'pagar esta letra');
  }

  protected async precancelar(c: Credito): Promise<void> {
    if (await this.dialogo.confirmar(`¿Pagar todo el crédito con ${c.capitalPendiente + c.moraPendiente} USD? El crédito terminará.`, 'Pagar todo el crédito')) {
      this.ejecutar(this.api.precancelarCredito(c.id, this.clave), 'Crédito pagado por completo.', undefined, 'pagar todo el crédito');
    }
  }

  protected pendienteSiguiente(c: Credito): number {
    const siguiente = c.cuotas.find((l) => !c.cuotasPagadas.includes(l.numero));
    return siguiente ? siguiente.total - siguiente.pagado + siguiente.mora : 0;
  }

  private ejecutar(accion: Observable<unknown>, aviso: string | null, alTerminar?: () => void, para?: string): void {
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
        this.cargar();
      },
    });
  }

  private cargar(): void {
    // Por separado: cada parte aparece en cuanto llega, sin esperar a la otra.
    this.api.misCreditos().subscribe({
      next: (creditos) => this.creditos.set(creditos),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
    const fallo = (e: unknown) => this.error.set(mensajeDeError(e));
    this.api.misSolicitudesCupo().subscribe({ next: (s) => this.solicitudesCupo.set(s), error: fallo });
    this.api.misAhorros().subscribe({ next: (a) => this.ahorrosNormales.set(a.filter((x) => x.tipo === 'NORMAL' && x.estado === 'ACTIVA')), error: fallo });
    this.api.miPerfil().subscribe({ next: (p) => this.perfil.set(p), error: fallo });
    this.api.productosCredito().subscribe({
      next: (productos) => {
        this.productos.set(productos);
        this.cargando.set(false);
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.cargando.set(false);
      },
    });
  }
}
