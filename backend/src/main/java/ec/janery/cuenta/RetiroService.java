package ec.janery.cuenta;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.auditoria.AuditoriaService;
import ec.janery.caja.CajaService;
import ec.janery.common.NegocioException;
import ec.janery.persona.PersonaService;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.LockModeType;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.Setter;

/**
 * Sacar dinero de Janery. Al pedirlo, el saldo se aparta de la cuenta principal; la caja solo cambia cuando el personal
 * confirma que entregó el dinero. Rechazar o cancelar devuelve lo apartado.
 */
@Service
@RequiredArgsConstructor
public class RetiroService {

    @Entity(name = "SolicitudRetiro")
    @Table(name = "solicitudes_retiro")
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    static class SolicitudRetiro {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long cuentaId;
        private Long personaId;
        private BigDecimal importe;
        private String medio;
        private String banco;
        private String tipoCuenta;
        private String numeroCuenta;
        private String titularCuenta;
        private String estado;
        private String motivo;
        private String referencia;
        private String claveIdempotencia;
        private Long operacionId;
        private Long resueltaPor;
        private Instant creadoEn;
        private Instant resueltaEn;
        /** Lo que cobra el banco por transferir a otra entidad; se aparta y se entrega junto con el importe. */
        private BigDecimal costo;

        BigDecimal total() {
            return importe.add(costo);
        }
    }

    interface SolicitudRepository extends JpaRepository<SolicitudRetiro, Long> {
        Optional<SolicitudRetiro> findByClaveIdempotencia(String clave);

        List<SolicitudRetiro> findByPersonaIdOrderByIdDesc(Long personaId);

        Page<SolicitudRetiro> findByEstado(String estado, org.springframework.data.domain.Pageable pageable);

        boolean existsByPersonaIdAndEstado(Long personaId, String estado);

        @Query("select s.personaId from SolicitudRetiro s where s.id = :id")
        Optional<Long> personaDe(@Param("id") Long id);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select s from SolicitudRetiro s where s.id = :id")
        Optional<SolicitudRetiro> bloquear(@Param("id") Long id);
    }

    public record DatosBanco(String banco, String tipoCuenta, String numeroCuenta, String titularCuenta) {
    }

    public record Vista(Long id, String numeroCuenta, String titular, BigDecimal importe, String medio, DatosBanco banco,
            String estado, String motivo, String referencia, Instant fecha, Instant resueltaEn, BigDecimal costo, String codigo,
            String telefono) {
    }

    private static final String MODULO = "CUENTA";
    private static final String PENDIENTE = "PENDIENTE";
    private static final String ENTRADA = "ENTRADA";
    private static final String SALIDA = "SALIDA";

    private final SolicitudRepository solicitudes;
    private final CuentaService cuentas;
    private final CuentaService.CuentaRepository cuentasRepo;
    private final PersonaService personas;
    private final CajaService caja;
    private final ec.janery.parametros.ParametroService parametros;
    private final AuditoriaService auditoria;
    private final Clock reloj;

    /**
     * Decisión del propietario (26/12/2026): desde su cuenta, la persona solo pide retiros a su banco. El efectivo lo
     * entrega el tesorero en la ventanilla, y él mismo registra ese retiro. Los pedidos en efectivo anteriores se siguen
     * pudiendo entregar, rechazar o cancelar.
     */
    @Transactional
    public Vista solicitar(Long usuarioId, BigDecimal importe, String medio, DatosBanco banco, String clave) {
        if (!"TRANSFERENCIA".equals(medio)) {
            throw NegocioException.conflicto("EFECTIVO_EN_VENTANILLA",
                    "El efectivo se retira en la ventanilla de tesorería. Desde su cuenta, pida el retiro a su banco.");
        }
        return crear(usuarioId, usuarioId, importe, medio, banco, clave);
    }

    /**
     * Ventanilla: el personal entrega el dinero a la persona en ese momento. Se aparta de su cuenta y sale de la caja en
     * la misma transacción. Un reintento con la misma clave devuelve el retiro ya entregado.
     */
    @Transactional
    public Vista entregarEnVentanilla(Long actorId, Long usuarioId, BigDecimal importe, String medio, DatosBanco banco,
            String referencia, String clave) {
        Vista v = crear(actorId, usuarioId, importe, medio, banco, clave);
        if (PENDIENTE.equals(v.estado())) {
            confirmarEntrega(actorId, v.id(), referencia);
            return vista(bloquear(v.id()));
        }
        return v;
    }

    /** Lo que cobra el banco por la transferencia; se aparta junto con el retiro. */
    @Transactional(readOnly = true)
    public BigDecimal costo(String medio, String banco) {
        return "TRANSFERENCIA".equals(medio) && !sinCosto(banco)
                ? parametros.valorVigente("COSTO_TRANSFERENCIA_OTROS").setScale(2, java.math.RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2);
    }

    private Vista crear(Long actorId, Long usuarioId, BigDecimal importe, String medio, DatosBanco banco, String clave) {
        Long personaId = personaDe(usuarioId);
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaId);
        // Tras el bloqueo: un reintento concurrente espera aquí y encuentra la solicitud ya creada.
        Optional<SolicitudRetiro> previa = solicitudes.findByClaveIdempotencia(clave);
        if (previa.isPresent()) {
            SolicitudRetiro s = previa.get();
            if (!s.getPersonaId().equals(personaId) || s.getImporte().compareTo(importe) != 0) {
                throw NegocioException.conflicto("CLAVE_REUTILIZADA", "La clave de idempotencia ya se usó en otra operación");
            }
            return vista(s);
        }
        boolean aBanco = "TRANSFERENCIA".equals(medio);
        BigDecimal costo = costo(medio, aBanco ? banco.banco() : null);
        Long operacion = cuentas.crearOperacionInterna("RETIRO_RESERVADO", importe.add(costo), null, actorId);
        cuentas.mover(cuenta, operacion, SALIDA, importe.add(costo), "RETIRO_SOLICITADO");
        SolicitudRetiro s = solicitudes.save(new SolicitudRetiro(null, cuenta.getId(), personaId, importe, medio,
                aBanco ? banco.banco() : null, aBanco ? banco.tipoCuenta() : null, aBanco ? banco.numeroCuenta() : null,
                aBanco ? banco.titularCuenta() : null, PENDIENTE, null, null, clave, operacion, null, Instant.now(reloj), null,
                costo));
        auditoria.registrar(actorId, actorId.equals(usuarioId) ? "RETIRO_SOLICITADO" : "RETIRO_VENTANILLA", MODULO, "solicitud_retiro", s.getId(), null, importe.toPlainString(), medio);
        return vista(s);
    }

    @Transactional
    public void cancelar(Long usuarioId, Long id) {
        Long personaId = personaDe(usuarioId);
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaId);
        SolicitudRetiro s = bloquear(id);
        if (!s.getPersonaId().equals(personaId)) {
            throw NegocioException.noEncontrado("Solicitud no encontrada");
        }
        liberar(cuenta, s, "CANCELADA", null, usuarioId);
        auditoria.registrar(usuarioId, "RETIRO_CANCELADO", MODULO, "solicitud_retiro", id, PENDIENTE, "CANCELADA", null);
    }

    @Transactional
    public void rechazar(Long actorId, Long id, String motivo) {
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaDeSolicitud(id));
        liberar(cuenta, bloquear(id), "RECHAZADA", motivo, actorId);
        auditoria.registrar(actorId, "RETIRO_RECHAZADO", MODULO, "solicitud_retiro", id, PENDIENTE, "RECHAZADA", motivo);
    }

    /** Se confirma cuando el dinero ya se entregó: aquí sale de la caja principal. */
    @Transactional
    public void confirmarEntrega(Long actorId, Long id, String referencia) {
        cuentas.cuentaActivaBloqueada(personaDeSolicitud(id));
        SolicitudRetiro s = bloquear(id);
        exigirPendiente(s);
        if (caja.saldoBloqueado(CajaService.PRINCIPAL).compareTo(s.total()) < 0) {
            throw NegocioException.conflicto("CAJA_INSUFICIENTE", "La caja principal no tiene dinero suficiente para esta entrega");
        }
        // El banco descuenta su costo de la cuenta de Janery: sale de la caja junto con el importe.
        // La clave enlaza la entrega con su solicitud: el libro diario las muestra en una sola fila.
        Long operacion = cuentas.crearOperacionExterna("RETIRO", s.total(), s.getMedio(), referencia, "entrega-retiro-" + s.getId(), actorId);
        caja.registrarEnPrincipal(operacion, SALIDA, s.total(), "RETIRO_CUENTA");
        s.setEstado("ENTREGADA");
        s.setReferencia(referencia);
        resolver(s, actorId);
        auditoria.registrar(actorId, "RETIRO_ENTREGADO", MODULO, "solicitud_retiro", id, PENDIENTE, "ENTREGADA", referencia);
    }

    @Transactional(readOnly = true)
    public List<Vista> misSolicitudes(Long usuarioId) {
        return precargar(solicitudes.findByPersonaIdOrderByIdDesc(personaDe(usuarioId))).stream().map(this::vista).toList();
    }

    @Transactional(readOnly = true)
    public Page<Vista> listar(String estado, int pagina, int tamano) {
        PageRequest orden = PageRequest.of(pagina, tamano, Sort.by(Sort.Direction.DESC, "id"));
        Page<SolicitudRetiro> page = estado == null ? solicitudes.findAll(orden) : solicitudes.findByEstado(estado, orden);
        precargar(page.getContent());
        return page.map(this::vista);
    }

    /** Cuentas y personas de todo el listado en dos consultas: luego vista() las toma de memoria. */
    private List<SolicitudRetiro> precargar(List<SolicitudRetiro> lista) {
        if (!lista.isEmpty()) {
            cuentasRepo.findAllById(lista.stream().map(SolicitudRetiro::getCuentaId).collect(java.util.stream.Collectors.toSet()));
            personas.precargar(lista.stream().map(SolicitudRetiro::getPersonaId).toList());
        }
        return lista;
    }

    private void liberar(CuentaPrincipal cuenta, SolicitudRetiro s, String estado, String motivo, Long actorId) {
        exigirPendiente(s);
        Long operacion = cuentas.crearOperacionInterna("RETIRO_LIBERADO", s.total(), null, actorId);
        cuentas.mover(cuenta, operacion, ENTRADA, s.total(), "RETIRO_DEVUELTO");
        s.setEstado(estado);
        s.setMotivo(motivo);
        resolver(s, actorId);
    }

    /** Decisión del propietario: Janery tiene cuenta en estos bancos; a ellos la transferencia no cuesta. */
    static boolean sinCosto(String banco) {
        String nombre = banco == null ? "" : banco.toLowerCase(java.util.Locale.ROOT);
        return nombre.contains("pichincha") || nombre.contains("guayaquil");
    }

    private void resolver(SolicitudRetiro s, Long actorId) {
        s.setResueltaPor(actorId);
        s.setResueltaEn(Instant.now(reloj));
    }

    private Long personaDeSolicitud(Long id) {
        return solicitudes.personaDe(id).orElseThrow(() -> NegocioException.noEncontrado("Solicitud no encontrada"));
    }

    /** Se relee bajo bloqueo: dos confirmaciones simultáneas no pueden sacar el dinero dos veces de la caja. */
    private SolicitudRetiro bloquear(Long id) {
        return solicitudes.bloquear(id).orElseThrow(() -> NegocioException.noEncontrado("Solicitud no encontrada"));
    }

    private static void exigirPendiente(SolicitudRetiro s) {
        if (!PENDIENTE.equals(s.getEstado())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Esta solicitud ya se resolvió");
        }
    }

    private Long personaDe(Long usuarioId) {
        return personas.dePorUsuario(usuarioId).orElseThrow(() -> NegocioException.conflicto(
                "PERFIL_INCOMPLETO", "Complete sus datos personales")).getId();
    }

    private Vista vista(SolicitudRetiro s) {
        DatosBanco banco = s.getBanco() == null ? null
                : new DatosBanco(s.getBanco(), s.getTipoCuenta(), s.getNumeroCuenta(), s.getTitularCuenta());
        String numero = cuentasRepo.findById(s.getCuentaId()).map(CuentaPrincipal::getNumero).orElse(null);
        return new Vista(s.getId(), numero, personas.nombreCompleto(s.getPersonaId()), s.getImporte(), s.getMedio(), banco,
                s.getEstado(), s.getMotivo(), s.getReferencia(), s.getCreadoEn(), s.getResueltaEn(), s.getCosto(),
                ec.janery.common.Codigos.retiro(s.getId()), personas.telefono(s.getPersonaId()));
    }

    /** Con saldo cero en la cuenta aún puede haber dinero apartado: se resuelve antes de cerrar. */
    @Component
    @RequiredArgsConstructor
    static class RetirosCierre implements RestriccionCierre {
        private final SolicitudRepository solicitudes;

        @Override
        public void verificar(Long personaId) {
            if (solicitudes.existsByPersonaIdAndEstado(personaId, PENDIENTE)) {
                throw NegocioException.conflicto("RETIRO_PENDIENTE", "Tiene un retiro pendiente de entrega");
            }
        }
    }
}
