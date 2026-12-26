package ec.janery.credito;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.auditoria.AuditoriaService;
import ec.janery.common.NegocioException;
import ec.janery.common.ResultadoGenerado;
import ec.janery.credito.Entidades.AhorroLetrasCredito;
import ec.janery.credito.Entidades.Aplicacion;
import ec.janery.credito.Entidades.Credito;
import ec.janery.credito.Entidades.CuotaCredito;
import ec.janery.credito.Entidades.DetallePago;
import ec.janery.credito.Entidades.EncajeCredito;
import ec.janery.credito.Entidades.MovimientoAhorroLetras;
import ec.janery.credito.Entidades.PagoCredito;
import ec.janery.cuenta.CuentaPrincipal;
import ec.janery.cuenta.CuentaService;
import ec.janery.persona.PersonaService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;

/**
 * Cobro de créditos: pagar letras, abonar al cupo de socio y precancelar. El dinero sale de la cuenta principal de la
 * persona; encaje y ahorro letras vuelven a ella al terminar. El orden de cobro de cada letra lo definió el propietario
 * (docs/reglas-negocio.md, sección 10).
 *
 * <p>Bloqueo: primero la cuenta principal y después el crédito, como en la aprobación. Así se serializan todas las
 * operaciones de una persona.
 */
@Service
@RequiredArgsConstructor
public class PagoCreditoService {

    interface PagoRepository extends org.springframework.data.jpa.repository.JpaRepository<PagoCredito, Long> {
        boolean existsByOperacionIdAndCreditoId(Long operacionId, Long creditoId);
    }

    interface DetalleRepository extends org.springframework.data.jpa.repository.JpaRepository<DetallePago, Long> {
    }

    interface MovimientoAhorroLetrasRepository extends org.springframework.data.jpa.repository.JpaRepository<MovimientoAhorroLetras, Long> {
    }

    /** Una parte de un pago. letra: su número en un crédito a letras; null en emergentes y cupos. */
    public record Parte(Long creditoId, Integer letra, BigDecimal capital, BigDecimal interes, BigDecimal desgravamen,
            BigDecimal ahorroLetras, BigDecimal mora) {
    }

    private static final String LETRAS = "LETRAS";
    private static final String ACTIVO = "ACTIVO";
    private static final String FINALIZADO = "FINALIZADO";
    private static final String ENTRADA = "ENTRADA";
    private static final String SALIDA = "SALIDA";
    private static final String MODULO = "CREDITO";
    private static final String PAGO_CREDITO = "PAGO_CREDITO";

    private final CreditoService.CreditoRepository creditos;
    private final CreditoService.CuotaRepository cuotas;
    private final CreditoService.EncajeRepository encajes;
    private final CreditoService.AhorroLetrasRepository ahorros;
    private final PagoRepository pagos;
    private final DetalleRepository detalles;
    private final MovimientoAhorroLetrasRepository movimientosAhorro;
    private final CuentaService cuentas;
    private final PersonaService personas;
    private final AuditoriaService auditoria;
    private final ApplicationEventPublisher eventos;
    private final Clock reloj;
    @PersistenceContext
    private EntityManager em;

    /** Letras y emergente de cliente: se paga la siguiente cuota, entera o en parte. Cupo: hasta lo adeudado. */
    @Transactional
    public Long pagar(Long usuarioId, Long creditoId, BigDecimal importe, boolean usarAhorroLetras, boolean usarEncaje,
            String clave) {
        Long personaId = personaDe(usuarioId);
        Credito leido = creditos.findById(creditoId).filter(c -> c.getPersonaId().equals(personaId))
                .orElseThrow(() -> NegocioException.noEncontrado("Crédito no encontrado"));
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaId);
        Optional<Long> previa = cuentas.operacionPrevia(clave, PAGO_CREDITO, null, usuarioId);
        if (previa.isPresent()) {
            return mismoCredito(previa.get(), creditoId);
        }
        Credito c = bloquear(leido.getId());
        if (!ACTIVO.equals(c.getEstado())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Este crédito no admite pagos");
        }
        Long operacion = c.esLinea()
                ? pagarLinea(cuenta, c, importe, clave, usuarioId)
                : pagarCuota(cuenta, c, importe, usarAhorroLetras, usarEncaje, clave, usuarioId);
        auditoria.registrar(usuarioId, "CREDITO_PAGO", MODULO, "credito", c.getId(), null, operacion.toString(), null);
        return operacion;
    }

    /**
     * Sin importe, o usando encaje o ahorro letras, cubre lo que falta de la cuota con su mora. Un pago parcial se
     * reparte según {@link CuotaCredito#repartir}.
     * Lo que exceda de la letra pasa a las siguientes: la persona puede adelantarse hasta cubrir todo el crédito. En el
     * emergente de cliente, lo que exceda de los meses que ya empezaron abona al capital.
     */
    private Long pagarCuota(CuentaPrincipal cuenta, Credito c, BigDecimal importe, boolean usarAhorro, boolean usarEncaje,
            String clave, Long actorId) {
        List<CuotaCredito> todas = cuotas.findByCreditoIdOrderByNumero(c.getId());
        List<CuotaCredito> pendientes = todas.stream().filter(q -> q.getPagadaEn() == null).toList();
        if (pendientes.isEmpty()) {
            throw new IllegalStateException("Crédito activo sin cuotas pendientes: " + c.getId());
        }
        CuotaCredito cuota = pendientes.get(0);
        boolean ultima = cuota.getNumero().equals(todas.size());
        if ((usarAhorro || usarEncaje) && (!ultima || !LETRAS.equals(c.getFamilia()))) {
            throw NegocioException.conflicto("SOLO_ULTIMA_LETRA", "Ahorro letras y encaje solo pueden cubrir la última letra");
        }
        LocalDate hoy = hoy();
        if (importe == null && !c.seCobra(cuota, hoy)) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "IMPORTE_REQUERIDO",
                    "Está al día: el mes " + cuota.getNumero() + " aún no empieza. Indique cuánto quiere abonar al capital");
        }
        BigDecimal aPagar = importe == null || usarAhorro || usarEncaje ? cuota.deuda(hoy, c.getTasaMora()) : importe;
        BigDecimal deuda = pendientes.stream().map(q -> c.deudaDe(q, hoy)).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (aPagar.compareTo(deuda) > 0) {
            throw NegocioException.conflicto("PAGO_EXCEDIDO", "El importe supera lo que falta del crédito");
        }
        Instant ahora = Instant.now(reloj);
        Long operacion = cuentas.crearOperacionInterna(PAGO_CREDITO, aPagar, clave, actorId);
        // Liberar antes del cobro hace que esos fondos cubran la letra; el remanente queda en la cuenta principal.
        if (usarAhorro) {
            liberarAhorro(cuenta, c, operacion, null, ahora);
        }
        if (usarEncaje) {
            liberarEncaje(cuenta, c, operacion, ahora);
        }
        cuentas.mover(cuenta, operacion, SALIDA, aPagar, PAGO_CREDITO);

        BigDecimal resto = aPagar;
        for (CuotaCredito q : pendientes) {
            if (resto.signum() <= 0) {
                break;
            }
            BigDecimal aEstaLetra = resto.min(c.deudaDe(q, hoy));
            if (aEstaLetra.signum() > 0) {
                aplicarALetra(c, q, operacion, aEstaLetra, ahora, hoy, actorId);
                resto = resto.subtract(aEstaLetra);
            }
        }
        recalcularMesesSinEmpezar(c, pendientes, ahora, hoy);
        if (todas.get(todas.size() - 1).getPagadaEn() != null) {
            finalizar(cuenta, c, operacion, todas.get(todas.size() - 1).getId(), ahora, actorId);
        }
        return operacion;
    }

    /** Los meses de un emergente que aún no empiezan se cobran sobre el capital que quede; si no queda, ya no se cobran. */
    private static void recalcularMesesSinEmpezar(Credito c, List<CuotaCredito> pendientes, Instant ahora, LocalDate hoy) {
        for (CuotaCredito q : pendientes) {
            if (c.seCobra(q, hoy)) {
                continue;
            }
            q.cambiarCargos(c.interesDeUnMes(), c.desgravamenDeUnMes());
            if (c.getCapitalPendiente().signum() == 0) {
                q.setMoraHasta(hoy);
                q.setPagadaEn(ahora);
            }
        }
    }

    /**
     * Decisión del propietario (26/12/2026): un emergente de cliente dura 1, 2 o 3 meses y cada mes lleva su interés y su
     * desgravamen. En los de una sola cuota, agrega el siguiente, para poder cobrarlo. mes es el que se quiere agregar: si dos personas lo piden a
     * la vez, el segundo intento no agrega otro.
     */
    @Transactional
    public void agregarMesEmergente(Long actorId, Long usuarioId, Long creditoId, int mes) {
        Long personaId = personaDe(usuarioId);
        creditos.findById(creditoId).filter(x -> x.getPersonaId().equals(personaId))
                .orElseThrow(() -> NegocioException.noEncontrado("Crédito no encontrado"));
        cuentas.cuentaActivaBloqueada(personaId);
        Credito c = bloquear(creditoId);
        if (!ACTIVO.equals(c.getEstado()) || !cargosPrimero(c)) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Solo se agrega un mes a un emergente de cliente sin terminar");
        }
        if (mes != c.getPlazoMeses() + 1) {
            throw NegocioException.conflicto("MES_INVALIDO", "Este emergente ya va por el mes " + c.getPlazoMeses());
        }
        CuotaCredito cuota = cuotas.findByCreditoIdOrderByNumero(c.getId()).get(0);
        if (!c.admiteOtroMes(cuota, hoy())) {
            throw NegocioException.conflicto("MES_NO_DISPONIBLE", "Solo se agrega un mes, hasta " + Credito.MESES_EMERGENTE
                    + " en total, cuando terminó el anterior y aún se debe capital");
        }
        BigDecimal interes = c.interesDeUnMes();
        BigDecimal desgravamen = c.desgravamenDeUnMes();
        // Desde la fecha de inicio, para que un crédito del día 31 no pierda días al pasar por un mes corto.
        cuota.agregarMes(interes, desgravamen, c.getFechaInicio().plusMonths(mes));
        c.setPlazoMeses(mes);
        auditoria.registrar(actorId, "EMERGENTE_MES_AGREGADO", MODULO, "credito", c.getId(), String.valueOf(mes - 1),
                String.valueOf(mes), "interés " + interes.toPlainString() + ", desgravamen " + desgravamen.toPlainString());
    }

    /** En qué se iría un pago hecho hoy, sin cobrar nada. Usa los mismos cálculos que el cobro. */
    @Transactional(readOnly = true)
    public List<Parte> desglosar(Long usuarioId, Long creditoId, BigDecimal importe) {
        Long personaId = personaDe(usuarioId);
        Credito c = creditos.findById(creditoId).filter(x -> x.getPersonaId().equals(personaId))
                .orElseThrow(() -> NegocioException.noEncontrado("Crédito no encontrado"));
        if (!ACTIVO.equals(c.getEstado())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Este crédito no admite pagos");
        }
        LocalDate hoy = hoy();
        if (c.esLinea()) {
            Aplicacion a = repartirLinea(importe, c.interesHasta(hoy), c.desgravamenHasta(hoy));
            if (a.capital().compareTo(c.getCapitalPendiente()) > 0) {
                throw NegocioException.conflicto("PAGO_EXCEDIDO", "El importe supera lo adeudado");
            }
            return List.of(parte(c, null, a));
        }
        List<Parte> partes = new ArrayList<>();
        BigDecimal resto = importe;
        for (CuotaCredito q : cuotas.findByCreditoIdOrderByNumero(c.getId())) {
            if (q.getPagadaEn() != null || resto.signum() <= 0) {
                continue;
            }
            BigDecimal aEstaLetra = resto.min(c.deudaDe(q, hoy));
            if (aEstaLetra.signum() > 0) {
                partes.add(parte(c, q.getNumero(), repartir(c, q, aEstaLetra, hoy)));
                resto = resto.subtract(aEstaLetra);
            }
        }
        if (resto.signum() > 0) {
            throw NegocioException.conflicto("PAGO_EXCEDIDO", "El importe supera lo que falta del crédito");
        }
        return partes;
    }

    private static Parte parte(Credito c, Integer numero, Aplicacion a) {
        return new Parte(c.getId(), LETRAS.equals(c.getFamilia()) ? numero : null, a.capital(), a.interes(), a.desgravamen(),
                a.ahorroLetras(), a.mora());
    }

    /** Solo el emergente de cliente: las letras cobran primero el capital. */
    private static boolean cargosPrimero(Credito c) {
        return "EMERGENTE_CLIENTE".equals(c.getFamilia());
    }

    private static Aplicacion repartir(Credito c, CuotaCredito q, BigDecimal monto, LocalDate hoy) {
        return c.seCobra(q, hoy) ? q.repartir(monto, cargosPrimero(c))
                : new Aplicacion(monto, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    /** Cupo: primero cargos, luego capital. */
    private static Aplicacion repartirLinea(BigDecimal importe, BigDecimal interes, BigDecimal desgravamen) {
        BigDecimal aInteres = importe.min(interes.setScale(2, RoundingMode.HALF_UP));
        BigDecimal aDesgravamen = importe.subtract(aInteres).min(desgravamen.setScale(2, RoundingMode.HALF_UP));
        return new Aplicacion(importe.subtract(aInteres).subtract(aDesgravamen), aInteres, aDesgravamen, BigDecimal.ZERO,
                BigDecimal.ZERO);
    }

    private void aplicarALetra(Credito c, CuotaCredito cuota, Long operacion, BigDecimal monto, Instant ahora, LocalDate hoy, Long actorId) {
        Aplicacion a = repartir(c, cuota, monto, hoy);
        BigDecimal aCapital = a.capital();
        BigDecimal aInteres = a.interes();
        BigDecimal aDesgravamen = a.desgravamen();
        BigDecimal aAhorro = a.ahorroLetras();
        BigDecimal aMora = a.mora();

        PagoCredito pago = pagos.save(new PagoCredito(null, c.getId(), cuota.getId(), operacion, monto, ahora));
        detalle(pago, "CAPITAL", aCapital);
        detalle(pago, "INTERES", aInteres);
        detalle(pago, "FONDO_DESGRAVAMEN", aDesgravamen);
        detalle(pago, "AHORRO_LETRAS", aAhorro);
        detalle(pago, "MORA", aMora);
        ganancia(aInteres, "Interés del crédito #" + c.getId() + ", letra " + cuota.getNumero(), actorId);
        ganancia(aMora, "Mora del crédito #" + c.getId() + ", letra " + cuota.getNumero(), actorId);

        if (aAhorro.signum() > 0) {
            AhorroLetrasCredito ahorro = ahorros.findByCreditoId(c.getId())
                    .orElseThrow(() -> new IllegalStateException("Crédito sin ahorro letras: " + c.getId()));
            ahorro.setSaldo(ahorro.getSaldo().add(aAhorro));
            movimientosAhorro.save(new MovimientoAhorroLetras(null, c.getId(), cuota.getId(), "ACUMULACION", aAhorro, ahora));
        }
        cuota.setCapitalPagado(cuota.getCapitalPagado().add(aCapital));
        cuota.setInteresPagado(cuota.getInteresPagado().add(aInteres));
        cuota.setDesgravamenPagado(cuota.getDesgravamenPagado().add(aDesgravamen));
        cuota.setAhorroPagado(cuota.getAhorroPagado().add(aAhorro));
        cuota.setMoraPagada(cuota.getMoraPagada().add(aMora));
        c.setCapitalPendiente(c.getCapitalPendiente().subtract(aCapital));
        if (cuota.pendiente().signum() == 0) {
            // Pagada la letra, la mora deja de correr aunque quede mora por cobrar.
            if (cuota.getMoraHasta() == null) {
                cuota.setMoraHasta(hoy);
            }
            if (cuota.moraPendiente(hoy, c.getTasaMora()).signum() == 0) {
                cuota.setPagadaEn(ahora);
            }
        }
    }

    private void finalizar(CuentaPrincipal cuenta, Credito c, Long operacion, Long cuotaId, Instant ahora, Long actorId) {
        if (LETRAS.equals(c.getFamilia())) {
            liberarAhorro(cuenta, c, operacion, cuotaId, ahora);
            liberarEncaje(cuenta, c, operacion, ahora);
        }
        c.setEstado(FINALIZADO);
        c.setFinalizadoEn(ahora);
        auditoria.registrar(actorId, "CREDITO_FINALIZADO", MODULO, "credito", c.getId(), ACTIVO, FINALIZADO, null);
    }

    /** Definido por el propietario: con la mitad más una de las letras pagadas, se termina pagando solo el capital. */
    @Transactional
    public Long precancelar(Long usuarioId, Long creditoId, String clave) {
        Long personaId = personaDe(usuarioId);
        Credito leido = creditos.findById(creditoId).filter(x -> x.getPersonaId().equals(personaId))
                .orElseThrow(() -> NegocioException.noEncontrado("Crédito no encontrado"));
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaId);
        Optional<Long> previa = cuentas.operacionPrevia(clave, PAGO_CREDITO, null, usuarioId);
        if (previa.isPresent()) {
            return mismoCredito(previa.get(), creditoId);
        }
        Credito c = bloquear(leido.getId());
        if (!ACTIVO.equals(c.getEstado()) || !LETRAS.equals(c.getFamilia())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Este crédito no admite precancelación");
        }
        List<CuotaCredito> todas = cuotas.findByCreditoIdOrderByNumero(c.getId());
        long pagadas = todas.stream().filter(q -> q.getPagadaEn() != null).count();
        int requeridas = CalculadoraCredito.letrasParaPrecancelar(todas.size());
        if (pagadas < requeridas) {
            throw NegocioException.conflicto("PRECANCELACION_NO_DISPONIBLE",
                    "Puede precancelar cuando haya pagado " + requeridas + " letras");
        }
        BigDecimal capital = c.getCapitalPendiente();
        if (capital.signum() <= 0) {
            throw NegocioException.conflicto("SIN_CAPITAL_PENDIENTE", "No queda capital por precancelar: pague lo que falta de la letra");
        }
        Instant ahora = Instant.now(reloj);
        LocalDate hoy = hoy();
        // Lo que no se perdona es la mora ya generada: el atraso sí ocurrió.
        BigDecimal mora = BigDecimal.ZERO;
        for (CuotaCredito q : todas) {
            BigDecimal deMora = q.getPagadaEn() == null ? q.moraPendiente(hoy, c.getTasaMora()) : BigDecimal.ZERO;
            q.setMoraPagada(q.getMoraPagada().add(deMora));
            mora = mora.add(deMora);
        }
        Long operacion = cuentas.crearOperacionInterna(PAGO_CREDITO, capital.add(mora), clave, usuarioId);
        // Encaje y ahorro letras vuelven antes del cobro: esos fondos también pueden cubrir el capital.
        liberarAhorro(cuenta, c, operacion, null, ahora);
        liberarEncaje(cuenta, c, operacion, ahora);
        cuentas.mover(cuenta, operacion, SALIDA, capital.add(mora), "PRECANCELACION_CREDITO");
        PagoCredito pago = pagos.save(new PagoCredito(null, c.getId(), null, operacion, capital.add(mora), ahora));
        detalle(pago, "CAPITAL", capital);
        detalle(pago, "MORA", mora);
        ganancia(mora, "Mora del crédito #" + c.getId(), usuarioId);
        c.setCapitalPendiente(BigDecimal.ZERO.setScale(2));
        c.setPrecanceladoEn(ahora);
        c.setEstado(FINALIZADO);
        c.setFinalizadoEn(ahora);
        auditoria.registrar(usuarioId, "CREDITO_PRECANCELADO", MODULO, "credito", c.getId(), ACTIVO, FINALIZADO, capital.toPlainString());
        return operacion;
    }

    private void liberarAhorro(CuentaPrincipal cuenta, Credito c, Long operacion, Long cuotaId, Instant ahora) {
        AhorroLetrasCredito ahorro = ahorros.findByCreditoId(c.getId())
                .orElseThrow(() -> new IllegalStateException("Crédito sin ahorro letras: " + c.getId()));
        if (ahorro.getSaldo().signum() > 0) {
            cuentas.mover(cuenta, operacion, ENTRADA, ahorro.getSaldo(), "LIBERACION_AHORRO_LETRAS");
            movimientosAhorro.save(new MovimientoAhorroLetras(null, c.getId(), cuotaId, "LIBERACION", ahorro.getSaldo(), ahora));
            ahorro.setSaldo(BigDecimal.ZERO.setScale(2));
            ahorro.setLiberadoEn(ahora);
        }
    }

    private void liberarEncaje(CuentaPrincipal cuenta, Credito c, Long operacion, Instant ahora) {
        EncajeCredito encaje = encajes.findByCreditoId(c.getId())
                .orElseThrow(() -> new IllegalStateException("Crédito sin encaje: " + c.getId()));
        if (encaje.getDevueltoEn() == null) {
            if (encaje.getImporte().signum() > 0) {
                cuentas.mover(cuenta, operacion, ENTRADA, encaje.getImporte(), "DEVOLUCION_ENCAJE");
            }
            encaje.setDevueltoEn(ahora);
        }
    }

    private Long pagarLinea(CuentaPrincipal cuenta, Credito c, BigDecimal importe, String clave, Long actorId) {
        if (importe == null) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "IMPORTE_REQUERIDO", "Indique el importe a pagar");
        }
        c.devengar(hoy());
        BigDecimal interes = c.getInteresAcumulado().setScale(2, RoundingMode.HALF_UP);
        BigDecimal desgravamen = c.getDesgravamenAcumulado().setScale(2, RoundingMode.HALF_UP);
        BigDecimal adeudado = interes.add(desgravamen).add(c.getCapitalPendiente());
        if (importe.compareTo(adeudado) > 0) {
            throw NegocioException.conflicto("PAGO_EXCEDIDO", "El importe supera lo adeudado");
        }
        Aplicacion a = repartirLinea(importe, interes, desgravamen);
        BigDecimal aInteres = a.interes();
        BigDecimal aDesgravamen = a.desgravamen();
        BigDecimal aCapital = a.capital();

        Instant ahora = Instant.now(reloj);
        Long operacion = cuentas.crearOperacionInterna(PAGO_CREDITO, importe, clave, actorId);
        cuentas.mover(cuenta, operacion, SALIDA, importe, PAGO_CREDITO);
        PagoCredito pago = pagos.save(new PagoCredito(null, c.getId(), null, operacion, importe, ahora));
        detalle(pago, "INTERES", aInteres);
        detalle(pago, "FONDO_DESGRAVAMEN", aDesgravamen);
        detalle(pago, "CAPITAL", aCapital);
        ganancia(aInteres, "Interés del crédito #" + c.getId(), actorId);

        boolean saldado = importe.compareTo(adeudado) == 0;
        c.setInteresAcumulado(saldado ? BigDecimal.ZERO : c.getInteresAcumulado().subtract(aInteres).max(BigDecimal.ZERO));
        c.setDesgravamenAcumulado(saldado ? BigDecimal.ZERO : c.getDesgravamenAcumulado().subtract(aDesgravamen).max(BigDecimal.ZERO));
        c.setCapitalPendiente(c.getCapitalPendiente().subtract(aCapital));
        return operacion;
    }

    /**
     * Un reintento con la misma clave debe ser sobre el mismo crédito. Si no, la clave se reutilizó en otro pago y responder
     * con la operación anterior haría creer que se pagó un crédito que no se tocó.
     */
    private Long mismoCredito(Long operacion, Long creditoId) {
        if (!pagos.existsByOperacionIdAndCreditoId(operacion, creditoId)) {
            throw NegocioException.conflicto("CLAVE_REUTILIZADA", "La clave de idempotencia ya se usó en otra operación");
        }
        return operacion;
    }

    /** El interés cobrado es ganancia; el desgravamen no: es un fondo que se debe. */
    private void ganancia(BigDecimal importe, String concepto, Long actorId) {
        if (importe.signum() > 0) {
            eventos.publishEvent(new ResultadoGenerado("GANANCIA", importe, concepto, actorId));
        }
    }

    private void detalle(PagoCredito pago, String concepto, BigDecimal importe) {
        if (importe.signum() > 0) {
            detalles.save(new DetallePago(null, pago.getId(), concepto, importe));
        }
    }

    /** Releído tras el bloqueo: ver CreditoService.bloquear. */
    private Credito bloquear(Long id) {
        Credito c = creditos.bloquear(id).orElseThrow(() -> NegocioException.noEncontrado("Crédito no encontrado"));
        em.refresh(c);
        return c;
    }

    private Long personaDe(Long usuarioId) {
        return personas.dePorUsuario(usuarioId).orElseThrow(() -> NegocioException.conflicto(
                "PERFIL_INCOMPLETO", "Complete sus datos personales")).getId();
    }

    private LocalDate hoy() {
        return LocalDate.now(reloj);
    }
}
