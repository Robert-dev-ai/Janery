import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface Pagina<T> {
  contenido: T[];
  pagina: number;
  tamano: number;
  total: number;
}


/** Variación de la caja principal en un mes. Mientras el mes corre, cerrado es false y el porcentaje cambia. */
export interface MesCaja {
  periodo: string;
  saldoInicial: number;
  saldoFinal: number;
  variacion: number;
  porcentaje: number | null;
  cerrado: boolean;
}

/** Números de la campana; lo que el cargo no puede atender llega en cero. */
export interface PendientesGestion {
  aperturas: number;
  cierres: number;
  retiros: number;
  depositos: number;
  creditos: number;
  cupos: number;
}

/** Cantidad por estado; un estado sin registros no aparece. */
export interface ConteosPanel {
  creditos: Record<string, number>;
  cuentas: Record<string, number>;
  retiros: number;
  depositos: number;
}

export interface PendientesPersonales {
  letrasAtrasadas: number;
  retiros: number;
  depositos: number;
}

export interface InfoApp {
  version: string;
  telefono: string;
  whatsapp: string;
  direccion: string;
  simuladorUrl: string | null;
  esSimulador: boolean;
}

export interface Anuncio {
  texto: string | null;
  fecha: string | null;
}

export interface UsoApp {
  desde: string;
  hasta: string;
  visitas: number;
  personas: number;
  pantallas: { ruta: string; visitas: number; personas: number }[];
  dias: { dia: string; visitas: number; personas: number }[];
  grupos: { grupo: string; visitas: number; personas: number }[];
}

export interface PersonaTramite {
  usuarioId: number;
  nombre: string;
  identificacion: string;
  socio: boolean;
  cuenta: string;
}

export interface PersonaPrueba {
  correo: string;
  contrasena: string;
  nombre: string;
  cuenta: string;
}

/** Estado del simulador. activa: hay una copia de los datos reales en uso. */
export interface EstadoSimulacion {
  fecha: string;
  ahora: string;
  diasAdelantados: number;
  activa: boolean;
  iniciadaEn: string | null;
  iniciadaPor: string | null;
}

export interface DatosCredito {
  lugarTrabajo: string;
  ocupacion: string;
  antiguedadTrabajo: string;
  ingresosMensuales: number;
  fechaNacimiento: string;
  estadoCivil: string;
  referenciaNombre: string;
  referenciaTelefono: string;
  banco: string;
  tipoCuentaBanco: string;
  numeroCuentaBanco: string;
}

export interface Perfil extends Partial<{ [K in keyof DatosCredito]: DatosCredito[K] | null }> {
  nombres: string;
  apellidos: string;
  identificacion: string;
  telefono: string;
  direccion: string | null;
  datosCreditoCompletos?: boolean;
}

export type Solicitante = Omit<Perfil, 'nombres' | 'apellidos' | 'datosCreditoCompletos'> & { nombre: string };

export interface Cuenta {
  id: number;
  numero: string;
  titular: string;
  estado: string;
  saldoDisponible: number;
  depositoReembolsable: number | null;
  moneda: string;
  metodoPago: string;
  referenciaPago: string | null;
  abiertaEn: string | null;
}

export interface MovimientoCuenta {
  id: number;
  sentido: string;
  importe: number;
  concepto: string;
  detalle: string | null;
  saldoResultante: number;
  fecha: string;
}

export interface ValorParametro {
  valor: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
}

export interface Parametro {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  unidad: string;
  vigente: ValorParametro | null;
  programado: ValorParametro | null;
}

export interface HistorialParametro {
  valorAnterior: number | null;
  valorNuevo: number;
  vigenteDesde: string;
  actorId: number | null;
  motivo: string;
  fecha: string;
}

export interface UsuarioResumen {
  id: number;
  correo: string;
  estado: string;
  creadoEn: string;
  cargos: string[];
  socio: boolean;
  nombre: string | null;
  identificacion: string | null;
  pideRestablecer: boolean;
  nombres: string | null;
  apellidos: string | null;
}

export interface Letra {
  numero: number;
  vencimiento: string;
  capital: number;
  ahorroLetras: number;
  fondoDesgravamen: number;
  interes: number;
  total: number;
}

export interface Credito {
  id: number;
  familia: string;
  modalidad: string | null;
  perfil: string;
  estado: string;
  importe: number;
  plazoMeses: number | null;
  tasaInteres: number;
  tasaDesgravamen: number;
  unidadTasa: string;
  capitalPendiente: number;
  interes: number;
  desgravamen: number;
  totalPendiente: number;
  encaje: number | null;
  encajeDevuelto: boolean;
  ahorroLetras: number | null;
  titular: string;
  motivoRechazo: string | null;
  cuotas: (Letra & { pagado: number; diasAtraso: number; mora: number })[];
  cuotasPagadas: number[];
  letrasParaPrecancelar: number;
  precancelable: boolean;
  precanceladoEn: string | null;
  creadoEn: string;
  finalizadoEn: string | null;
  origenEncaje: string | null;
  tasaMora: number;
  moraPendiente: number;
  letrasAtrasadas: number;
  codigo: string;
  aprobaciones: VotoCredito[];
  documentos: number;
  /** Ya existía antes de usar Janery: se registró con sus condiciones originales. */
  existente: boolean;
  /** Cobro de suministros al inicio; null si el crédito no lo lleva. */
  suministros: number | null;
}

export interface NuevoUsuario {
  correo: string;
  nombres: string;
  apellidos: string;
  identificacion: string;
  telefono: string;
  direccion: string;
}

export interface UsuarioCreado {
  usuarioId: number;
  /** Número de su cuenta principal, ya activa. */
  cuenta: string;
  /** Solo se recibe esta vez. */
  contrasenaTemporal: string;
}

/** Emergente de cliente anterior a Janery: tasas en % mensual sobre el importe. */
export interface EmergenteAnterior {
  importe: number;
  fechaInicio: string;
  tasaInteres: number;
  tasaDesgravamen: number;
  /** Capital que debe hoy; null si debe todo el importe. */
  capitalDebe: number | null;
  cargosPagados: boolean;
  nota: string;
}

export interface CupoAnterior {
  capitalDebe: number;
  interesPendiente: number | null;
  desgravamenPendiente: number | null;
  nota: string;
}

/** Plazo fijo: fecha de apertura, plazo y tasa en % anual. */
export interface AhorroAnterior {
  tipo: 'NORMAL' | 'PLAZO_FIJO';
  nombre: string;
  saldo: number;
  fechaApertura: string | null;
  plazoMeses: number | null;
  tasaAnual: number | null;
}

/** Meses en formato AAAA-MM. Lo vacío no se registra. */
export interface AportesAnteriores {
  socioDesde: string | null;
  aporteInicial: number | null;
  mensualesHasta: string | null;
  importeMensual: number | null;
  personales: number | null;
  cajaChicaHasta: string | null;
}

/** Lo que el socio ya tiene registrado; meses en formato AAAA-MM. */
export interface EstadoAportes {
  socio: boolean;
  socioDesde: string | null;
  aporteInicial: boolean;
  mesesAporte: string[];
  mesesCajaChica: string[];
}

export interface AportesRegistrados {
  socioId: number;
  socioDesde: string;
  aporteInicial: number;
  mesesAporte: number;
  totalMensual: number;
  personales: number;
  mesesCajaChica: number;
  totalCajaChica: number;
}

/** Tasas en % mensual sobre el importe; el encaje, en dólares; la fecha, AAAA-MM-DD. */
export interface CreditoExistente {
  modalidad: string;
  importe: number;
  plazoMeses: number;
  tasaInteres: number;
  tasaDesgravamen: number;
  conAhorroLetras: boolean;
  fechaInicio: string;
  letrasPagadas: number;
  encaje: number;
  /** Capital que debe hoy; null si es justo el de sus letras pendientes. */
  capitalDebe: number | null;
  nota: string;
}

export interface VistaCreditoExistente {
  perfil: string;
  cuotas: Letra[];
  letrasPagadas: number;
  letrasAtrasadas: number;
  capitalPendiente: number;
  /** Capital que ya abonó además de sus letras completas. */
  abonoCapital: number;
  ahorroAcumulado: number;
  encaje: number;
  tasaMora: number;
  totalPendiente: number;
}

export interface SolicitudCupo {
  id: number;
  titular: string;
  importe: number;
  promocion: string | null;
  estado: string;
  motivo: string | null;
  creadoEn: string;
  codigo: string;
  aprobaciones: VotoCredito[];
}

/** Voto de un área: DIRECCION (presidencia o vicepresidencia), TESORERIA o COMITE_CREDITO. */
export interface VotoCredito {
  area: string;
  nombre: string;
  decision: 'APROBAR' | 'RECHAZAR';
  motivo: string | null;
  fecha: string;
}

export interface Comprobante {
  id: number;
  nombre: string;
  tipoContenido: string;
  tamano: number;
  creadoEn: string;
}

export interface MesAporte {
  periodo: string;
  obligatorioPagado: boolean;
  cajaChicaPagado: boolean;
}

export interface SocioCajaChica {
  socioId: number;
  nombre: string;
  meses: MesAporte[];
}

export interface CondicionesSocio {
  aporteInicial: number;
  aporteObligatorio: number;
  aporteCajaChica: number;
  cupoEmergente: number;
}

export interface DocumentoCredito {
  id: number;
  nombre: string;
  tamano: number;
  creadoEn: string;
}

export interface ProductosAhorro {
  tasaNormal: number;
  plazos: { meses: number; tasaAnual: number }[];
}

export interface ProductosCredito {
  perfil: string;
  letras: { modalidad: string; tasaInteres: number; porcentajeEncaje: number; porcentajeSuministros: number }[];
  tasaDesgravamen: number;
  importeMinimo: number;
  importeMaximo: number;
  plazoMinimo: number;
  plazoMaximo: number;
  emergenteLimite: number;
  cupoUtilizado: number;
  cupoDisponible: number;
  emergenteInteres: number;
  emergenteDesgravamen: number;
  emergenteUnidad: string;
  promocionAbierta: string | null;
  promocionLimite: number;
  promocionTasa: number;
}

export interface Simulacion {
  importe: number;
  plazoMeses: number;
  tasaInteres: number;
  tasaDesgravamen: number;
  encaje: number;
  /** Se paga al inicio, como el encaje, pero no se devuelve. */
  suministros: number;
  cuotas: Letra[];
}

export interface Ahorro {
  id: number;
  tipo: string;
  nombre: string;
  estado: string;
  saldo: number;
  tasaAnual: number;
  plazoMeses: number | null;
  venceEn: string | null;
  interesAlVencimiento: number | null;
  retirable: boolean;
  interesAcumulado: number;
  interesDisponible: number;
  proximaLiberacion: string | null;
  codigo: string;
}

export interface EventoAuditoria {
  id: number;
  actorId: number | null;
  accion: string;
  modulo: string;
  entidad: string | null;
  entidadId: string | null;
  antes: string | null;
  despues: string | null;
  motivo: string | null;
  fecha: string;
  quien: string | null;
  cargos: string | null;
  descripcion: string;
  afectado: string | null;
  codigo: string | null;
}

export interface EstadoCajaRespuesta {
  caja: {
    saldos: { codigo: string; saldo: number }[];
    meses: { periodo: string; entradas: number; salidas: number }[];
    resultados: { periodo: string; ganancias: number; perdidas: number }[];
    entradas: { concepto: string; importe: number }[];
    salidas: { concepto: string; importe: number }[];
    duenos: DuenoDinero[];
  };
  enEspera: ResultadosEnEspera;
}

export interface DuenoDinero {
  nombre: string;
  apertura: number;
  cuenta: number;
  ahorrosNormales: number;
  plazosFijos: number;
  encajes: number;
  ahorroLetras: number;
}

export interface ResultadosEnEspera {
  ganancia: number;
  perdida: number;
}

/** Caja principal: saldo, movimientos con de quién son, y la variación de cada mes. */
export interface Tesoreria {
  saldo: number;
  moneda: string;
  movimientos: Pagina<{ id: number; sentido: string; importe: number; concepto: string; fecha: string; quien: string }>;
  meses: MesCaja[];
}

export interface ResumenSocio {
  socioId: number;
  nombre: string;
  desde: string;
  totalInicial: number;
  totalObligatorio: number;
  totalPersonal: number;
  compraventas: number;
  ganancias: number;
  gananciasDisponibles: number;
  obligacionesPendientes: number;
  retiroAutorizado: boolean;
  totalCajaChica: number;
  valorActual: number;
  porcentaje: number;
  aporteObligatorio: number;
  aporteCajaChica: number;
  periodoActual: string;
  obligatorioDelMesPagado: boolean;
  cajaChicaDelMesPagado: boolean;
  rendimientoMes: number | null;
  variacionMes: number;
}

export interface Obligacion {
  tipo: string;
  periodo: string | null;
  cuotaId: number | null;
  descripcion: string;
  importe: number;
}

export interface MenuObligaciones {
  socioId: number;
  nombre: string;
  gananciasDisponibles: number;
  retiroAutorizado: boolean;
  obligaciones: Obligacion[];
  total: number;
}

export interface Aporte {
  id: number;
  tipo: string;
  importe: number;
  periodo: string;
  fecha: string;
}

export interface PeriodoParticipacion {
  periodo: string;
  valorInicial: number;
  variaciones: { tipo: string; importe: number; fecha: string }[];
  valorFinal: number;
  rendimiento: number | null;
}

export interface Resultado {
  id: number;
  tipo: string;
  importe: number;
  reserva: number;
  concepto: string;
  fecha: string;
}

export interface CierreAnual {
  anio: number;
  resultadoNeto: number;
  porcentajeReserva: number;
  reserva: number;
  distribuido: number;
  fecha: string;
}

export interface CajaChica {
  saldo: number;
  moneda: string;
  movimientos: Pagina<{ id: number; sentido: string; importe: number; concepto: string; detalle: string | null; fecha: string; quien: string }>;
}

export interface CargoVista {
  codigo: string;
  nombre: string;
  permisos: string[];
}

export interface PermisoVista {
  codigo: string;
  descripcion: string;
}

export interface DefinicionInforme {
  codigo: string;
  titulo: string;
  descripcion: string;
  usaFechas: boolean;
}

export interface TablaInforme {
  columnas: string[];
  numericas: boolean[];
  filas: (string | null)[][];
  truncado: boolean;
}

export interface DatosBanco {
  banco: string;
  tipoCuenta: string;
  numeroCuenta: string;
  titularCuenta: string;
}

export interface SolicitudRetiro {
  id: number;
  numeroCuenta: string;
  titular: string;
  importe: number;
  medio: string;
  banco: DatosBanco | null;
  estado: string;
  motivo: string | null;
  referencia: string | null;
  fecha: string;
  resueltaEn: string | null;
  costo: number;
  codigo: string;
}

export interface SolicitudDeposito {
  id: number;
  numeroCuenta: string;
  titular: string;
  importe: number;
  medio: string;
  referencia: string | null;
  estado: string;
  motivo: string | null;
  fecha: string;
  resueltaEn: string | null;
  codigo: string;
  comprobantes: number;
  pago: boolean;
  destinos: { descripcion: string; importe: number }[];
}


export interface PersonaPago {
  usuarioId: number;
  nombre: string;
}

export interface OpcionesPago {
  usuarioId: number;
  nombre: string;
  socio: boolean;
  /** proximaLetra: lo que falta de la letra en curso; valorLetra: la letra completa, en dólares enteros. */
  creditos: { id: number; codigo: string; familia: string; modalidad: string | null; proximaLetra: number | null; totalPendiente: number; valorLetra: number | null }[];
  ahorros: { id: number; codigo: string; nombre: string }[];
  aporteMensual: number | null;
  aporteCajaChica: number | null;
  meses: MesAporte[];
}

export interface InteresPrincipal {
  tasaAnual: number;
  /** Corre este mes; pasa a disponible el día de proximaLiberacion. */
  acumulado: number;
  disponible: number;
  proximaLiberacion: string;
}

/** Ventanilla: el personal ve la cédula y el número de cuenta para reconocer a quien atiende. */
export interface PersonaVentanilla {
  usuarioId: number;
  nombre: string;
  identificacion: string;
  numeroCuenta: string;
  socio: boolean;
}

export interface FichaVentanilla {
  persona: PersonaVentanilla;
  saldoCuenta: number;
  ahorros: { id: number; codigo: string; nombre: string; saldo: number }[];
  opciones: OpcionesPago;
}

/** EFECTIVO y TRANSFERENCIA meten dinero a la caja; CUENTA y AHORRO pagan con el saldo de quien paga. */
export type OrigenCobro = 'EFECTIVO' | 'TRANSFERENCIA' | 'CUENTA' | 'AHORRO';

/** En qué se va un pago a un crédito. letra: null en emergentes y cupos. */
export interface PartePago {
  creditoId: number;
  letra: number | null;
  capital: number;
  interes: number;
  desgravamen: number;
  ahorroLetras: number;
  mora: number;
}

export interface CobroVentanilla {
  id: number | null;
  codigo: string | null;
  importe: number;
  detalle: string[];
  /** Los mismos destinos, con lo que se aplicó de verdad a cada crédito. */
  repartos: { descripcion: string; importe: number; partes: PartePago[] }[];
}

export interface RetiroVentanilla {
  usuarioId: number;
  origen: 'CUENTA' | 'AHORRO';
  ahorroId: number | null;
  importe: number;
  medio: 'EFECTIVO' | 'TRANSFERENCIA';
  banco: string | null;
  tipoCuenta: string | null;
  numeroCuenta: string | null;
  titularCuenta: string | null;
}

export type TipoDestinoPago ='CUENTA' | 'CUOTA_CREDITO' | 'AHORRO' | 'APORTE_OBLIGATORIO' | 'APORTE_PERSONAL' | 'CAJA_CHICA';

export interface DestinoPago {
  usuarioId: number;
  tipo: TipoDestinoPago;
  referenciaId?: number;
  periodos?: string[];
  importe?: number;
}
export interface ResumenGeneral {
  cajaPrincipal: number;
  fondoReserva: number;
  personasConCuenta: number;
  creditosActivos: number;
  capitalPrestado: number;
  saldosEnCuentas: number;
  ahorros: number;
}

/** En los créditos a letras, letra y su desglose son de la próxima letra por pagar; en los emergentes van en null. */
export interface CreditoCartera {
  id: number;
  codigo: string;
  familia: string;
  modalidad: string | null;
  existente: boolean;
  saldoInicial: number;
  saldoActual: number;
  plazoMeses: number | null;
  letra: number | null;
  letraCapital: number | null;
  letraInteres: number | null;
  letraDesgravamen: number | null;
  letraAhorro: number | null;
  /** Interés y desgravamen corridos en los emergentes; mora en los créditos a letras. */
  cargosPorPagar: number;
  letrasPagadas: number;
  letras: number;
  letrasAtrasadas: number;
  ahorroLetras: number | null;
  encaje: number | null;
  totalDeuda: number;
}

export interface PersonaCartera {
  id: number;
  nombre: string;
  socio: boolean;
  creditos: CreditoCartera[];
  saldoActual: number;
  cargosPorPagar: number;
  totalDeuda: number;
  letrasAtrasadas: number;
}

export interface PersonaAhorros {
  id: number;
  nombre: string;
  socio: boolean;
  cuenta: number;
  apertura: number;
  ahorrosNormales: number;
  plazosFijos: number;
  ahorroLetras: number;
  encajes: number;
  totalAhorros: number;
  aporteInicial: number;
  aportesMensuales: number;
  mesesAportados: number;
  aportesPersonales: number;
  compraventas: number;
  ganancias: number;
  fondoPersonal: number;
  cajaChica: number;
}

export interface PersonaFinanciera {
  id: number;
  nombre: string;
  cuenta: string;
  saldoCuenta: number;
  ahorros: number;
  creditosActivos: number;
  capitalPendiente: number;
  cuotasVencidas: number;
  socio: boolean;
}

export interface CreditoDetalle {
  id: number;
  familia: string;
  modalidad: string | null;
  estado: string;
  importe: number;
  capitalPendiente: number;
  solicitadoEn: string;
  finalizadoEn: string | null;
  motivoRechazo: string | null;
  cuotas: { numero: number; vencimiento: string; total: number; pagado: number; pagadaEn: string | null }[];
}

export interface MovimientoGeneral {
  id: number;
  fecha: string;
  persona: string;
  concepto: string;
  sentido: string;
  importe: number;
}

export interface DetalleFinanciero {
  persona: PersonaFinanciera;
  creditos: CreditoDetalle[];
  ahorros: { id: number; nombre: string; tipo: string; estado: string; saldo: number }[];
  movimientos: MovimientoGeneral[];
}

export interface PersonaContacto {
  id: number;
  nombres: string;
  apellidos: string;
  identificacion: string;
  telefono: string;
  direccion: string;
  correo: string;
  estadoCuenta: string | null;
  socio: boolean;
  registradaEn: string;
}

export interface HistorialCrediticio {
  id: number;
  nombre: string;
  total: number;
  activos: number;
  finalizados: number;
  rechazados: number;
  capitalPendiente: number;
  cuotasVencidas: number;
  cuotasPagadasConRetraso: number;
}

export interface LineaValor {
  codigo: string;
  nombre: string;
  valor: number;
  detalle: boolean;
}

export interface SeccionContable {
  titulo: string;
  lineas: LineaValor[];
  total: number;
}

export interface EstadoContable {
  periodo: string;
  ganancias: SeccionContable;
  gastos: SeccionContable;
  resultadoMes: number;
  activoCorriente: SeccionContable;
  activosFijos: SeccionContable;
  pasivos: SeccionContable;
  capital: SeccionContable;
  totalActivos: number;
  totalPasivoCapital: number;
  diferencia: number;
  indicadores: { nombre: string; valor: number | null; explicacion: string }[];
}

export interface MesResultado {
  periodo: string;
  ganancias: number;
  gastos: number;
  resultado: number;
}

/** Una línea del libro. sube y baja: lo que el rubro aumentó o disminuyó. */
export interface FilaLibro {
  fecha: string;
  operacionId: number | null;
  linea: string;
  nombre: string;
  concepto: string;
  debe: number;
  haber: number;
  saldo: number | null;
  sube: number;
  baja: number;
  /** De quién es el movimiento: una persona, «Socios» o «Janery». */
  quien: string;
  /** Solo en movimientos de la caja: cuánto queda en ella después de este. */
  cajaDespues: number | null;
}

export interface LibroDiario {
  totalDebe: number;
  totalHaber: number;
  movimientos: Pagina<FilaLibro>;
  entradasCaja: number;
  salidasCaja: number;
  /** Dinero en la caja principal hoy. */
  saldoCaja: number;
}

/** Una operación en una sola fila: la caja y cuánto subió (+) o bajó (−) cada otra línea del balance. */
export interface FilaHoja {
  fecha: string;
  operacionId: number | null;
  concepto: string;
  quien: string;
  entra: number;
  sale: number;
  /** Lo que quedó en la caja después de esta operación. */
  caja: number;
  cuentas: Record<string, number>;
}

/** El libro diario del mes como la hoja de Excel de la caja. */
export interface HojaDiario {
  periodo: string;
  columnas: { linea: string; nombre: string }[];
  cajaInicial: number;
  saldosIniciales: Record<string, number>;
  filas: FilaHoja[];
  entradas: number;
  salidas: number;
  movimientosMes: Record<string, number>;
  cajaFinal: number;
  saldosFinales: Record<string, number>;
}

export interface LibroMayor {
  linea: string;
  nombre: string;
  saldoInicial: number;
  saldoFinal: number;
  movimientos: Pagina<FilaLibro>;
}

export interface LineaManual {
  codigo: string;
  nombre: string;
  admiteDisminuir: boolean;
}

export interface AsientoManual {
  id: number;
  linea: string;
  nombre: string;
  importe: number;
  descripcion: string;
  reversoDe: number | null;
  revertido: boolean;
  fecha: string;
}

function consulta(valores: Record<string, string | number | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor !== null && valor !== undefined && valor !== '') {
      params = params.set(clave, valor);
    }
  }
  return params;
}

function fechas(desde: string | null, hasta: string | null): HttpParams {
  let params = new HttpParams();
  if (desde) {
    params = params.set('desde', desde);
  }
  return hasta ? params.set('hasta', hasta) : params;
}

function conClave(clave: string) {
  return { headers: { 'Idempotency-Key': clave } };
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  miPerfil(): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.base}/personas/me`);
  }

  completarPerfil(perfil: Pick<Perfil, 'nombres' | 'apellidos' | 'identificacion' | 'telefono'>): Observable<Perfil> {
    return this.http.post<Perfil>(`${this.base}/personas/perfil`, perfil);
  }

  /** Nombres y cédula no se envían: no se pueden cambiar. */
  actualizarContacto(contacto: { telefono: string; direccion: string }): Observable<Perfil> {
    return this.http.put<Perfil>(`${this.base}/personas/me`, contacto);
  }

  actualizarDatosCredito(datos: DatosCredito): Observable<Perfil> {
    return this.http.put<Perfil>(`${this.base}/personas/me/datos-credito`, datos);
  }

  solicitante(creditoId: number): Observable<Solicitante> {
    return this.http.get<Solicitante>(`${this.base}/admin/creditos/${creditoId}/solicitante`);
  }

  precancelarCredito(id: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/creditos/${id}/precancelacion`, null, conClave(clave));
  }

  miCuenta(): Observable<Cuenta> {
    return this.http.get<Cuenta>(`${this.base}/cuentas-principales/me`);
  }

  solicitarApertura(metodoPago: string): Observable<Cuenta> {
    return this.http.post<Cuenta>(`${this.base}/cuentas-principales/apertura`, { metodoPago });
  }

  solicitarCierre(): Observable<void> {
    return this.http.post<void>(`${this.base}/cuentas-principales/me/cierre`, null);
  }

  misMovimientos(pagina: number): Observable<Pagina<MovimientoCuenta>> {
    return this.http.get<Pagina<MovimientoCuenta>>(`${this.base}/cuentas-principales/me/movimientos`, {
      params: new HttpParams().set('pagina', pagina),
    });
  }

  cuentas(estado: string | null, pagina: number): Observable<Pagina<Cuenta>> {
    let params = new HttpParams().set('pagina', pagina);
    if (estado) {
      params = params.set('estado', estado);
    }
    return this.http.get<Pagina<Cuenta>>(`${this.base}/admin/cuentas`, { params });
  }

  confirmarApertura(id: number): Observable<Cuenta> {
    return this.http.post<Cuenta>(`${this.base}/admin/cuentas/${id}/confirmar-apertura`, null);
  }

  rechazarApertura(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/cuentas/${id}/rechazar-apertura`, { motivo });
  }

  confirmarCierre(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/cuentas/${id}/confirmar-cierre`, null);
  }

  /** La clave la genera quien llama por cada intento del usuario, para que un reintento no duplique. */
  movimiento(id: number, tipo: 'depositos' | 'retiros', importe: number, metodoPago: string,
      clave: string): Observable<{ operacionId: number }> {
    return this.http.post<{ operacionId: number }>(`${this.base}/admin/cuentas/${id}/${tipo}`,
      { importe, metodoPago }, { headers: { 'Idempotency-Key': clave } });
  }

  parametros(): Observable<Parametro[]> {
    return this.http.get<Parametro[]>(`${this.base}/admin/parametros`);
  }

  cambiarParametro(id: number, valor: number, vigenteDesde: string | null, motivo: string): Observable<void> {
    return this.http.put<void>(`${this.base}/admin/parametros/${id}`, { valor, vigenteDesde, motivo });
  }

  historialParametro(id: number): Observable<HistorialParametro[]> {
    return this.http.get<HistorialParametro[]>(`${this.base}/admin/parametros/${id}/historial`);
  }

  usuarios(pagina: number): Observable<Pagina<UsuarioResumen>> {
    return this.http.get<Pagina<UsuarioResumen>>(`${this.base}/admin/usuarios`, {
      params: new HttpParams().set('pagina', pagina),
    });
  }

  asignarCargo(id: number, cargo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/usuarios/${id}/cargos/${cargo}`, null);
  }

  revocarCargo(id: number, cargo: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/usuarios/${id}/cargos/${cargo}`);
  }

  auditoria(pagina: number): Observable<Pagina<EventoAuditoria>> {
    return this.http.get<Pagina<EventoAuditoria>>(`${this.base}/admin/auditoria`, {
      params: new HttpParams().set('pagina', pagina),
    });
  }

  tesoreria(): Observable<Tesoreria> {
    return this.http.get<Tesoreria>(`${this.base}/tesoreria`);
  }

  estadoCaja(): Observable<EstadoCajaRespuesta> {
    return this.http.get<EstadoCajaRespuesta>(`${this.base}/tesoreria/estado`);
  }

  resultadosEnEspera(): Observable<ResultadosEnEspera> {
    return this.http.get<ResultadosEnEspera>(`${this.base}/admin/resultados/en-espera`);
  }

  misAreas(): Observable<CargoVista[]> {
    return this.http.get<CargoVista[]>(`${this.base}/areas/me`);
  }

  cargos(): Observable<CargoVista[]> {
    return this.http.get<CargoVista[]>(`${this.base}/admin/cargos`);
  }

  permisos(): Observable<PermisoVista[]> {
    return this.http.get<PermisoVista[]>(`${this.base}/admin/permisos`);
  }

  concederPermiso(cargo: string, permiso: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/cargos/${cargo}/permisos/${permiso}`, null);
  }

  retirarPermiso(cargo: string, permiso: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/cargos/${cargo}/permisos/${permiso}`);
  }

  informes(): Observable<DefinicionInforme[]> {
    return this.http.get<DefinicionInforme[]>(`${this.base}/admin/reportes`);
  }

  informe(codigo: string, desde: string | null, hasta: string | null): Observable<TablaInforme> {
    return this.http.get<TablaInforme>(`${this.base}/admin/reportes/${codigo}`, { params: fechas(desde, hasta) });
  }

  informeCsv(codigo: string, desde: string | null, hasta: string | null): Observable<Blob> {
    return this.http.get(`${this.base}/admin/reportes/${codigo}/csv`, { params: fechas(desde, hasta), responseType: 'blob' });
  }

  /** Foto de la caja en este momento, en Excel. Solo para quien tiene CONSULTAR_CAJA. */
  estadoCajaExcel(): Observable<Blob> {
    return this.http.get(`${this.base}/tesoreria/estado.xlsx`, { responseType: 'blob' });
  }

  miEstadoDeCuentaCsv(): Observable<Blob> {
    return this.http.get(`${this.base}/cuentas-principales/me/estado-de-cuenta.csv`, { responseType: 'blob' });
  }

  miResumenSocio(): Observable<ResumenSocio> {
    return this.http.get<ResumenSocio>(`${this.base}/socios/me`);
  }

  misAportes(): Observable<Aporte[]> {
    return this.http.get<Aporte[]>(`${this.base}/socios/me/aportes`);
  }

  miParticipacion(): Observable<PeriodoParticipacion[]> {
    return this.http.get<PeriodoParticipacion[]>(`${this.base}/socios/me/participacion`);
  }

  aportar(tipo: string, importe: number | null, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/socios/me/aportes`, { tipo, importe }, conClave(clave));
  }

  aportarCajaChica(clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/socios/me/aportes-caja-chica`, {}, conClave(clave));
  }

  cajaChica(pagina: number): Observable<CajaChica> {
    return this.http.get<CajaChica>(`${this.base}/caja-chica`, { params: new HttpParams().set('pagina', pagina) });
  }

  gastoCajaChica(importe: number, detalle: string, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/caja-chica/gastos`, { importe, detalle }, conClave(clave));
  }

  socios(): Observable<ResumenSocio[]> {
    return this.http.get<ResumenSocio[]>(`${this.base}/admin/socios`);
  }

  obligaciones(socioId: number): Observable<MenuObligaciones> {
    return this.http.get<MenuObligaciones>(`${this.base}/admin/socios/${socioId}/obligaciones`);
  }

  descontarObligaciones(socioId: number, descuentos: { tipo: string; periodo: string | null; cuotaId: number | null; importe: number | null }[],
      clave: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/socios/${socioId}/descuentos`, { descuentos }, conClave(clave));
  }

  autorizarRetiro(socioId: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/socios/${socioId}/autorizacion-retiro`, null);
  }

  revocarRetiro(socioId: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/admin/socios/${socioId}/autorizacion-retiro`);
  }

  retirarGanancias(importe: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/socios/me/retiro-ganancias`, { importe }, conClave(clave));
  }

  registrarCompraventa(vendedorId: number, compradorId: number, capital: number, precio: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/socios/compraventas`, { vendedorId, compradorId, capital, precio }, conClave(clave));
  }

  /** Capital que pasa de un socio a otro sin pago dentro de Janery: no mueve cuentas ni caja. */
  registrarTransferencia(origenId: number, destinoId: number, capital: number, motivo: string, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/socios/transferencias`, { origenId, destinoId, capital, motivo }, conClave(clave));
  }

  registrarAporteInicial(socioId: number, importe: number, metodoPago: string,
      clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/socios/${socioId}/aporte-inicial`, { importe, metodoPago }, conClave(clave));
  }

  resultados(pagina: number): Observable<Pagina<Resultado>> {
    return this.http.get<Pagina<Resultado>>(`${this.base}/admin/resultados`, { params: new HttpParams().set('pagina', pagina) });
  }

  registrarResultado(tipo: string, importe: number, concepto: string, fecha: string | null): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/resultados`, { tipo, importe, concepto, fecha });
  }

  cierres(): Observable<CierreAnual[]> {
    return this.http.get<CierreAnual[]>(`${this.base}/admin/cierres`);
  }

  cerrarAnio(anio: number): Observable<CierreAnual> {
    return this.http.post<CierreAnual>(`${this.base}/admin/cierres`, { anio });
  }

  registrarSocio(usuarioId: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/usuarios/${usuarioId}/socio`, null);
  }

  productosCredito(): Observable<ProductosCredito> {
    return this.http.get<ProductosCredito>(`${this.base}/creditos/productos`);
  }

  simularLetras(modalidad: string, importe: number, plazoMeses: number): Observable<Simulacion> {
    return this.http.post<Simulacion>(`${this.base}/creditos/letras/simulacion`, { modalidad, importe, plazoMeses });
  }

  solicitarLetras(modalidad: string, importe: number, plazoMeses: number, origenEncaje: string, ahorroEncajeId: number | null,
      clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/creditos/letras/solicitudes`, { modalidad, importe, plazoMeses, origenEncaje, ahorroEncajeId },
      conClave(clave));
  }

  /** tipo: APERTURA (id de la cuenta) o DEPOSITO (id del aviso). */
  subirComprobantes(tipo: 'APERTURA' | 'DEPOSITO', id: number, archivos: File[]): Observable<Comprobante[]> {
    const datos = new FormData();
    archivos.forEach((a) => datos.append('archivos', a, a.name));
    return this.http.post<Comprobante[]>(`${this.base}/comprobantes/${tipo}/${id}`, datos);
  }

  misComprobantes(tipo: 'APERTURA' | 'DEPOSITO', id: number): Observable<Comprobante[]> {
    return this.http.get<Comprobante[]>(`${this.base}/comprobantes/${tipo}/${id}`);
  }

  comprobantesAdmin(tipo: 'APERTURA' | 'DEPOSITO', id: number): Observable<Comprobante[]> {
    return this.http.get<Comprobante[]>(`${this.base}/admin/comprobantes/${tipo}/${id}`);
  }

  descargarComprobante(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/admin/comprobantes/archivo/${id}`, { responseType: 'blob' });
  }

  renombrarAhorro(id: number, nombre: string): Observable<Ahorro> {
    return this.http.put<Ahorro>(`${this.base}/ahorros/${id}/nombre`, { nombre });
  }

  eliminarAhorro(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/ahorros/${id}`);
  }

  pagarPeriodos(tipo: 'OBLIGATORIO' | 'CAJA_CHICA', periodos: string[], clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/socios/me/aportes/periodos`, { tipo, periodos }, conClave(clave));
  }

  miCalendario(): Observable<MesAporte[]> {
    return this.http.get<MesAporte[]>(`${this.base}/socios/me/calendario`);
  }

  condicionesSocio(): Observable<CondicionesSocio> {
    return this.http.get<CondicionesSocio>(`${this.base}/socios/condiciones`);
  }

  hacermeSocio(clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/socios/hacerme-socio`, null, conClave(clave));
  }

  sociosCajaChica(): Observable<SocioCajaChica[]> {
    return this.http.get<SocioCajaChica[]>(`${this.base}/caja-chica/socios`);
  }

  recibirAporteCajaChica(socioId: number, periodos: string[], clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/caja-chica/aportes`, { socioId, periodos }, conClave(clave));
  }

  /** Crea el usuario con su cuenta principal activa (apertura cobrada en efectivo) y una contraseña temporal. */
  crearUsuario(datos: NuevoUsuario): Observable<UsuarioCreado> {
    return this.http.post<UsuarioCreado>(`${this.base}/admin/usuarios`, datos);
  }

  restablecerContrasena(usuarioId: number): Observable<{ contrasenaTemporal: string }> {
    return this.http.post<{ contrasenaTemporal: string }>(`${this.base}/admin/usuarios/${usuarioId}/restablecer-contrasena`, null);
  }

  cambiarCorreo(usuarioId: number, correo: string): Observable<void> {
    return this.http.put<void>(`${this.base}/admin/usuarios/${usuarioId}/correo`, { correo });
  }

  corregirNombre(usuarioId: number, nombres: string, apellidos: string): Observable<void> {
    return this.http.put<void>(`${this.base}/admin/usuarios/${usuarioId}/nombre`, { nombres, apellidos });
  }

  misDocumentosCredito(creditoId: number): Observable<DocumentoCredito[]> {
    return this.http.get<DocumentoCredito[]>(`${this.base}/creditos/${creditoId}/documentos`);
  }

  subirDocumentosCredito(creditoId: number, archivos: File[]): Observable<DocumentoCredito[]> {
    const datos = new FormData();
    archivos.forEach((a) => datos.append('archivos', a, a.name));
    return this.http.post<DocumentoCredito[]>(`${this.base}/creditos/${creditoId}/documentos`, datos);
  }

  documentosCreditoAdmin(creditoId: number): Observable<DocumentoCredito[]> {
    return this.http.get<DocumentoCredito[]>(`${this.base}/admin/creditos/${creditoId}/documentos`);
  }

  descargarDocumentoCredito(creditoId: number, documentoId: number): Observable<Blob> {
    return this.http.get(`${this.base}/admin/creditos/${creditoId}/documentos/${documentoId}`, { responseType: 'blob' });
  }

  misSolicitudesCupo(): Observable<SolicitudCupo[]> {
    return this.http.get<SolicitudCupo[]>(`${this.base}/creditos/emergentes/disposiciones/me`);
  }

  solicitudesCupoAdmin(): Observable<SolicitudCupo[]> {
    return this.http.get<SolicitudCupo[]>(`${this.base}/admin/creditos/disposiciones`);
  }

  aprobarCupo(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/creditos/disposiciones/${id}/aprobar`, null);
  }

  rechazarCupo(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/creditos/disposiciones/${id}/rechazar`, { motivo });
  }

  solicitarEmergente(importe: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/creditos/emergentes/solicitudes`, { importe }, conClave(clave));
  }

  disponerCupo(importe: number, promocion: string | null, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/creditos/emergentes/disposiciones`, { importe, promocion }, conClave(clave));
  }

  misCreditos(): Observable<Credito[]> {
    return this.http.get<Credito[]>(`${this.base}/creditos/me`);
  }

  pagarCredito(id: number, cuerpo: { importe?: number | null; usarAhorroLetras?: boolean; usarEncaje?: boolean },
      clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/creditos/${id}/pagos`, cuerpo, conClave(clave));
  }

  creditosAdmin(estado: string | null, pagina: number): Observable<Pagina<Credito>> {
    let params = new HttpParams().set('pagina', pagina);
    if (estado) {
      params = params.set('estado', estado);
    }
    return this.http.get<Pagina<Credito>>(`${this.base}/admin/creditos`, { params });
  }

  aprobarCredito(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/creditos/${id}/aprobar`, null);
  }

  rechazarCredito(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/creditos/${id}/rechazar`, { motivo });
  }

  misAhorros(): Observable<Ahorro[]> {
    return this.http.get<Ahorro[]>(`${this.base}/ahorros/me`);
  }

  productosAhorro(): Observable<ProductosAhorro> {
    return this.http.get<ProductosAhorro>(`${this.base}/ahorros/productos`);
  }

  /** Interés de la cuenta principal a hoy: corre como el del ahorro normal, con su propia tasa. */
  miInteresPrincipal(): Observable<InteresPrincipal> {
    return this.http.get<InteresPrincipal>(`${this.base}/cuentas-principales/me/interes`);
  }

  /** Pasa al saldo de la cuenta principal el interés ya liberado. */
  retirarInteresPrincipal(clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/cuentas-principales/me/interes`, null, conClave(clave));
  }

  retirarInteresAhorro(id: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/ahorros/${id}/interes`, null, conClave(clave));
  }

  crearAhorroNormal(nombre: string, clave: string): Observable<Ahorro> {
    return this.http.post<Ahorro>(`${this.base}/ahorros/normales`, { nombre }, conClave(clave));
  }

  crearPlazoFijo(nombre: string, importe: number, plazoMeses: number, clave: string): Observable<Ahorro> {
    return this.http.post<Ahorro>(`${this.base}/ahorros/plazo-fijo`, { nombre, importe, plazoMeses }, conClave(clave));
  }

  depositarAhorro(id: number, importe: number, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/ahorros/${id}/depositos`, { importe }, conClave(clave));
  }

  retirarAhorro(id: number, importe: number | null, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/ahorros/${id}/retiros`, { importe }, conClave(clave));
  }

  misRetiros(): Observable<SolicitudRetiro[]> {
    return this.http.get<SolicitudRetiro[]>(`${this.base}/cuentas-principales/me/retiros`);
  }

  solicitarRetiro(cuerpo: { importe: number; medio: string } & Partial<DatosBanco>, clave: string): Observable<SolicitudRetiro> {
    return this.http.post<SolicitudRetiro>(`${this.base}/cuentas-principales/me/retiros`, cuerpo, conClave(clave));
  }

  /** Retiro de dinero que sale directo de un ahorro normal propio; queda pendiente de entrega. */
  retirarDesdeAhorro(ahorroId: number, cuerpo: { importe: number; medio: string } & Partial<DatosBanco>, clave: string): Observable<SolicitudRetiro> {
    return this.http.post<SolicitudRetiro>(`${this.base}/ahorros/${ahorroId}/retiros-dinero`, cuerpo, conClave(clave));
  }

  /** Paga lo propio con el saldo de la cuenta principal o de un ahorro normal: se aplica al momento, sin comprobante. */
  pagarConSaldo(destinos: DestinoPago[], origen: 'CUENTA' | 'AHORRO', ahorroId: number | null, clave: string): Observable<CobroVentanilla> {
    return this.http.post<CobroVentanilla>(`${this.base}/pagos/con-saldo`, { destinos, origen, ahorroId }, conClave(clave));
  }

  cancelarRetiro(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/cuentas-principales/me/retiros/${id}/cancelar`, null);
  }

  solicitudesRetiro(estado: string | null, pagina: number): Observable<Pagina<SolicitudRetiro>> {
    return this.http.get<Pagina<SolicitudRetiro>>(`${this.base}/admin/solicitudes-retiro`, { params: consulta({ estado, pagina }) });
  }

  entregarRetiro(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/solicitudes-retiro/${id}/entregar`, {});
  }

  rechazarRetiro(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/solicitudes-retiro/${id}/rechazar`, { motivo });
  }

  buscarPersonasPago(texto: string): Observable<PersonaPago[]> {
    return this.http.get<PersonaPago[]>(`${this.base}/pagos/personas`, { params: { buscar: texto } });
  }

  opcionesPago(usuarioId: number | null): Observable<OpcionesPago> {
    return this.http.get<OpcionesPago>(`${this.base}/pagos/opciones/${usuarioId ?? 'me'}`);
  }

  /** El pago y su comprobante van juntos: sin comprobante no se registra. */
  pagar(destinos: DestinoPago[], medio: string, archivos: File[], clave: string): Observable<{ id: number; codigo: string; importe: number }> {
    const datos = new FormData();
    datos.append('datos', new Blob([JSON.stringify({ destinos, medio })], { type: 'application/json' }));
    archivos.forEach((a) => datos.append('archivos', a, a.name));
    return this.http.post<{ id: number; codigo: string; importe: number }>(`${this.base}/pagos`, datos, conClave(clave));
  }

  buscarEnVentanilla(texto: string): Observable<PersonaVentanilla[]> {
    return this.http.get<PersonaVentanilla[]>(`${this.base}/ventanilla/personas`, { params: { buscar: texto } });
  }

  fichaVentanilla(usuarioId: number): Observable<FichaVentanilla> {
    return this.http.get<FichaVentanilla>(`${this.base}/ventanilla/personas/${usuarioId}`);
  }

  /** Solo consulta: no cobra nada. */
  desglosarPago(usuarioId: number, creditoId: number, importe: number): Observable<PartePago[]> {
    return this.http.get<PartePago[]>(`${this.base}/ventanilla/personas/${usuarioId}/creditos/${creditoId}/desglose`,
      { params: { importe } });
  }

  /** Se aplica al momento. El comprobante es opcional: el tesorero recibe el pago en persona. */
  cobrarEnVentanilla(pagadorId: number, destinos: DestinoPago[], origen: OrigenCobro, ahorroId: number | null,
    archivos: File[], clave: string): Observable<CobroVentanilla> {
    const datos = new FormData();
    datos.append('datos', new Blob([JSON.stringify({ pagadorId, destinos, origen, ahorroId })], { type: 'application/json' }));
    archivos.forEach((a) => datos.append('archivos', a, a.name));
    return this.http.post<CobroVentanilla>(`${this.base}/ventanilla/cobros`, datos, conClave(clave));
  }

  entregarEnVentanilla(retiro: RetiroVentanilla, clave: string): Observable<SolicitudRetiro> {
    return this.http.post<SolicitudRetiro>(`${this.base}/ventanilla/retiros`, retiro, conClave(clave));
  }

  /** Sin importe ni plazo, un ahorro normal; con ambos, un plazo fijo que sale de la cuenta principal de la persona. */
  abrirAhorroEnVentanilla(usuarioId: number, cuerpo: { nombre: string; importe?: number; plazoMeses?: number },
    clave: string): Observable<Ahorro> {
    return this.http.post<Ahorro>(`${this.base}/ventanilla/personas/${usuarioId}/ahorros`, cuerpo, conClave(clave));
  }

  misDepositos(): Observable<SolicitudDeposito[]> {
    return this.http.get<SolicitudDeposito[]>(`${this.base}/cuentas-principales/me/depositos`);
  }

  solicitarDeposito(cuerpo: { importe: number; medio: string }, clave: string): Observable<SolicitudDeposito> {
    return this.http.post<SolicitudDeposito>(`${this.base}/cuentas-principales/me/depositos`, cuerpo, conClave(clave));
  }

  cancelarDeposito(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/cuentas-principales/me/depositos/${id}/cancelar`, null);
  }

  solicitudesDeposito(estado: string | null, pagina: number): Observable<Pagina<SolicitudDeposito>> {
    return this.http.get<Pagina<SolicitudDeposito>>(`${this.base}/admin/solicitudes-deposito`, { params: consulta({ estado, pagina }) });
  }

  confirmarDeposito(id: number): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/solicitudes-deposito/${id}/confirmar`, null);
  }

  rechazarDeposito(id: number, motivo: string): Observable<void> {
    return this.http.post<void>(`${this.base}/admin/solicitudes-deposito/${id}/rechazar`, { motivo });
  }

  resumenGeneral(): Observable<ResumenGeneral> {
    return this.http.get<ResumenGeneral>(`${this.base}/socios/general/resumen`);
  }

  personasGeneral(buscar: string, pagina: number): Observable<Pagina<PersonaFinanciera>> {
    return this.http.get<Pagina<PersonaFinanciera>>(`${this.base}/socios/general/personas`, { params: consulta({ buscar, pagina }) });
  }

  carteraGeneral(): Observable<PersonaCartera[]> {
    return this.http.get<PersonaCartera[]>(`${this.base}/socios/general/cartera`);
  }

  ahorrosGeneral(): Observable<PersonaAhorros[]> {
    return this.http.get<PersonaAhorros[]>(`${this.base}/socios/general/ahorros`);
  }

  detalleGeneral(id: number): Observable<DetalleFinanciero> {
    return this.http.get<DetalleFinanciero>(`${this.base}/socios/general/personas/${id}`);
  }

  movimientosGeneral(pagina: number): Observable<Pagina<MovimientoGeneral>> {
    return this.http.get<Pagina<MovimientoGeneral>>(`${this.base}/socios/general/movimientos`, { params: consulta({ pagina }) });
  }

  personas(buscar: string, pagina: number): Observable<Pagina<PersonaContacto>> {
    return this.http.get<Pagina<PersonaContacto>>(`${this.base}/admin/personas`, { params: consulta({ buscar, pagina }) });
  }

  historiales(buscar: string, pagina: number): Observable<Pagina<HistorialCrediticio>> {
    return this.http.get<Pagina<HistorialCrediticio>>(`${this.base}/admin/historial-crediticio`, { params: consulta({ buscar, pagina }) });
  }

  historialDe(personaId: number): Observable<CreditoDetalle[]> {
    return this.http.get<CreditoDetalle[]>(`${this.base}/admin/historial-crediticio/${personaId}`);
  }

  estadoContable(periodo: string | null): Observable<EstadoContable> {
    return this.http.get<EstadoContable>(`${this.base}/admin/contabilidad/estado`, { params: consulta({ periodo }) });
  }

  evolucionContable(): Observable<MesResultado[]> {
    return this.http.get<MesResultado[]>(`${this.base}/admin/contabilidad/evolucion`);
  }

  hojaDiario(periodo: string | null): Observable<HojaDiario> {
    return this.http.get<HojaDiario>(`${this.base}/admin/contabilidad/diario/hoja`, { params: consulta({ periodo }) });
  }

  libroDiario(periodo: string | null, pagina: number): Observable<LibroDiario> {
    return this.http.get<LibroDiario>(`${this.base}/admin/contabilidad/diario`, { params: consulta({ periodo, pagina }) });
  }

  libroMayor(linea: string, periodo: string | null, pagina: number): Observable<LibroMayor> {
    return this.http.get<LibroMayor>(`${this.base}/admin/contabilidad/mayor`, { params: consulta({ linea, periodo, pagina }) });
  }

  lineasManuales(): Observable<LineaManual[]> {
    return this.http.get<LineaManual[]>(`${this.base}/admin/contabilidad/lineas-manuales`);
  }

  asientos(pagina: number): Observable<Pagina<AsientoManual>> {
    return this.http.get<Pagina<AsientoManual>>(`${this.base}/admin/contabilidad/asientos`, { params: consulta({ pagina }) });
  }

  registrarAsiento(cuerpo: { linea: string; disminuye: boolean; importe: number; descripcion: string }, clave: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/contabilidad/asientos`, cuerpo, conClave(clave));
  }

  revertirAsiento(id: number, motivo: string): Observable<unknown> {
    return this.http.post(`${this.base}/admin/contabilidad/asientos/${id}/reverso`, { motivo });
  }

  estadoSimulacion(): Observable<EstadoSimulacion> {
    return this.http.get<EstadoSimulacion>(`${this.base}/simulacion`);
  }

  avanzarSimulacion(destino: { dias?: number; fecha?: string }): Observable<EstadoSimulacion> {
    return this.http.post<EstadoSimulacion>(`${this.base}/simulacion/avanzar`, destino);
  }

  iniciarSimulacion(): Observable<EstadoSimulacion> {
    return this.http.post<EstadoSimulacion>(`${this.base}/simulacion/iniciar`, null);
  }

  finalizarSimulacion(): Observable<EstadoSimulacion> {
    return this.http.post<EstadoSimulacion>(`${this.base}/simulacion/finalizar`, null);
  }

  crearPersonaPrueba(nombres: string, saldo: number, socio: boolean): Observable<PersonaPrueba> {
    return this.http.post<PersonaPrueba>(`${this.base}/simulacion/personas`, { nombres, saldo, socio });
  }

  infoApp(): Observable<InfoApp> {
    return this.http.get<InfoApp>(`${this.base}/public/info`);
  }

  anuncio(): Observable<Anuncio> {
    return this.http.get<Anuncio>(`${this.base}/anuncio`);
  }

  pendientesGestion(): Observable<PendientesGestion> {
    return this.http.get<PendientesGestion>(`${this.base}/pendientes/gestion`);
  }

  conteosPanel(): Observable<ConteosPanel> {
    return this.http.get<ConteosPanel>(`${this.base}/admin/panel/conteos`);
  }

  pendientesPersonales(): Observable<PendientesPersonales> {
    return this.http.get<PendientesPersonales>(`${this.base}/pendientes/me`);
  }

  publicarAnuncio(texto: string): Observable<Anuncio> {
    return this.http.put<Anuncio>(`${this.base}/admin/anuncio`, { texto });
  }

  registrarVisita(ruta: string): Observable<void> {
    return this.http.post<void>(`${this.base}/uso/visitas`, { ruta });
  }

  usoApp(desde: string | null, hasta: string | null): Observable<UsoApp> {
    return this.http.get<UsoApp>(`${this.base}/admin/uso`, { params: fechas(desde, hasta) });
  }

  buscarPersonasTramite(texto: string): Observable<PersonaTramite[]> {
    return this.http.get<PersonaTramite[]>(`${this.base}/admin/creditos/tramite/personas`, { params: new HttpParams().set('buscar', texto) });
  }

  perfilTramite(usuarioId: number): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/perfil`);
  }

  datosCreditoTramite(usuarioId: number, direccion: string, datos: DatosCredito): Observable<Perfil> {
    return this.http.put<Perfil>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/datos-credito`, { direccion, datos });
  }

  productosTramite(usuarioId: number): Observable<ProductosCredito> {
    return this.http.get<ProductosCredito>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/productos`);
  }

  simularTramite(usuarioId: number, modalidad: string, importe: number, plazoMeses: number): Observable<Simulacion> {
    return this.http.post<Simulacion>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/simulacion`, { modalidad, importe, plazoMeses });
  }

  letrasTramite(usuarioId: number, modalidad: string, importe: number, plazoMeses: number, origenEncaje: string,
      clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/letras`, { modalidad, importe, plazoMeses, origenEncaje },
      conClave(clave));
  }

  emergenteTramite(usuarioId: number, importe: number, clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/admin/creditos/tramite/personas/${usuarioId}/emergente`, { importe }, conClave(clave));
  }

  buscarPersonasExistente(texto: string): Observable<PersonaTramite[]> {
    return this.http.get<PersonaTramite[]>(`${this.base}/admin/creditos/existentes/personas`, { params: new HttpParams().set('buscar', texto) });
  }

  vistaCreditoExistente(usuarioId: number, datos: CreditoExistente): Observable<VistaCreditoExistente> {
    return this.http.post<VistaCreditoExistente>(`${this.base}/admin/creditos/existentes/personas/${usuarioId}/vista-previa`, datos);
  }

  registrarCreditoExistente(usuarioId: number, datos: CreditoExistente, clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/admin/creditos/existentes/personas/${usuarioId}`, datos, conClave(clave));
  }

  /** Valores vigentes para llenar los formularios de datos anteriores: tasas, aportes y plazos fijos. */
  valoresAnteriores(): Observable<Record<string, number>> {
    return this.http.get<Record<string, number>>(`${this.base}/admin/anteriores/valores`);
  }

  registrarEmergenteAnterior(usuarioId: number, datos: EmergenteAnterior, clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/admin/anteriores/personas/${usuarioId}/emergente-cliente`, datos, conClave(clave));
  }

  registrarCupoAnterior(usuarioId: number, datos: CupoAnterior, clave: string): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(`${this.base}/admin/anteriores/personas/${usuarioId}/cupo-socio`, datos, conClave(clave));
  }

  registrarAhorroAnterior(usuarioId: number, datos: AhorroAnterior, clave: string): Observable<Ahorro> {
    return this.http.post<Ahorro>(`${this.base}/admin/anteriores/personas/${usuarioId}/ahorros`, datos, conClave(clave));
  }

  estadoAportes(usuarioId: number): Observable<EstadoAportes> {
    return this.http.get<EstadoAportes>(`${this.base}/admin/anteriores/personas/${usuarioId}/aportes`);
  }

  registrarAportesAnteriores(usuarioId: number, datos: AportesAnteriores, clave: string): Observable<AportesRegistrados> {
    return this.http.post<AportesRegistrados>(`${this.base}/admin/anteriores/personas/${usuarioId}/aportes`, datos, conClave(clave));
  }

  documentosTramite(creditoId: number, archivos: File[]): Observable<DocumentoCredito[]> {
    const datos = new FormData();
    archivos.forEach((a) => datos.append('archivos', a, a.name));
    return this.http.post<DocumentoCredito[]>(`${this.base}/admin/creditos/tramite/${creditoId}/documentos`, datos);
  }
}
