package ec.janery.cuenta;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.auditoria.AuditoriaService;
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

/** La persona avisa que deposita. Nada cambia hasta que el personal confirma que el dinero llegó a la caja. */
@Service
@RequiredArgsConstructor
public class DepositoService {

    @Entity(name = "SolicitudDeposito")
    @Table(name = "solicitudes_deposito")
    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    static class SolicitudDeposito {
        @Id
        @GeneratedValue(strategy = GenerationType.IDENTITY)
        private Long id;
        private Long cuentaId;
        private Long personaId;
        private BigDecimal importe;
        private String medio;
        private String referencia;
        private String estado;
        private String motivo;
        private String claveIdempotencia;
        private Long operacionId;
        private Long resueltaPor;
        private Instant creadoEn;
        private Instant resueltaEn;
        private boolean esPago;
    }

    interface SolicitudRepository extends JpaRepository<SolicitudDeposito, Long> {
        Optional<SolicitudDeposito> findByClaveIdempotencia(String clave);

        List<SolicitudDeposito> findByPersonaIdOrderByIdDesc(Long personaId);

        Page<SolicitudDeposito> findByEstado(String estado, Pageable pageable);

        boolean existsByPersonaIdAndEstado(Long personaId, String estado);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("select s from SolicitudDeposito s where s.id = :id")
        Optional<SolicitudDeposito> bloquear(@Param("id") Long id);
    }

    public record Vista(Long id, String numeroCuenta, String titular, BigDecimal importe, String medio, String referencia,
            String estado, String motivo, Instant fecha, Instant resueltaEn, String codigo, long comprobantes, boolean pago,
            List<DestinoVista> destinos, String telefono) {
    }

    public record DestinoVista(String descripcion, BigDecimal importe) {
    }

    private static final String MODULO = "CUENTA";
    private static final String PENDIENTE = "PENDIENTE";

    private final SolicitudRepository solicitudes;
    private final CuentaService cuentas;
    private final CuentaService.CuentaRepository cuentasRepo;
    private final PersonaService personas;
    private final AuditoriaService auditoria;
    private final Clock reloj;
    private final ComprobanteService comprobantes;
    private final org.springframework.jdbc.core.simple.JdbcClient jdbc;
    private final Optional<EjecutorPagos> ejecutor;

    /**
     * Decisión del propietario (06/12/2026): desde su cuenta, la persona deposita o paga solo por transferencia, con su
     * comprobante. El efectivo se entrega en la ventanilla, donde lo registra el tesorero.
     */
    public static void exigirTransferencia(String medio) {
        if (!"TRANSFERENCIA".equals(medio)) {
            throw NegocioException.conflicto("EFECTIVO_EN_VENTANILLA",
                    "En efectivo se paga en la ventanilla de tesorería. Desde su cuenta, deposite o pague por transferencia.");
        }
    }

    @Transactional
    public Vista solicitar(Long usuarioId, BigDecimal importe, String medio, String referencia, String clave) {
        return solicitar(usuarioId, importe, medio, referencia, clave, false);
    }

    /** Un pago es un aviso con destinos; los destinos los guarda el módulo de pagos. */
    @Transactional
    public Vista solicitar(Long usuarioId, BigDecimal importe, String medio, String referencia, String clave, boolean esPago) {
        return crear(usuarioId, usuarioId, importe, medio, referencia, clave, esPago);
    }

    /**
     * Ventanilla: el personal registra un pago que recibió en mano o por transferencia, a nombre de quien entregó el
     * dinero. Queda pendiente solo hasta {@link #confirmarEnVentanilla}, en la misma transacción.
     */
    @Transactional
    public Vista registrarEnVentanilla(Long actorId, Long pagadorUsuarioId, BigDecimal importe, String medio, String referencia,
            String clave) {
        return crear(actorId, pagadorUsuarioId, importe, medio, referencia, clave, true);
    }

    /** Para responder igual a un reintento de la ventanilla, antes de volver a validar lo que ya se pagó. */
    @Transactional(readOnly = true)
    public Optional<Vista> porClave(String clave) {
        return solicitudes.findByClaveIdempotencia(clave).map(this::vista);
    }

    private Vista crear(Long actorId, Long usuarioId, BigDecimal importe, String medio, String referencia, String clave, boolean esPago) {
        Long personaId = personaDe(usuarioId);
        CuentaPrincipal cuenta = cuentas.cuentaActivaBloqueada(personaId);
        Optional<SolicitudDeposito> previa = solicitudes.findByClaveIdempotencia(clave);
        if (previa.isPresent()) {
            SolicitudDeposito s = previa.get();
            if (!s.getPersonaId().equals(personaId) || s.getImporte().compareTo(importe) != 0 || s.isEsPago() != esPago) {
                throw NegocioException.conflicto("CLAVE_REUTILIZADA", "La clave de idempotencia ya se usó en otra operación");
            }
            return vista(s);
        }
        SolicitudDeposito s = solicitudes.save(new SolicitudDeposito(null, cuenta.getId(), personaId, importe, medio, referencia,
                PENDIENTE, null, clave, null, null, Instant.now(reloj), null, esPago));
        String accion = !actorId.equals(usuarioId) ? "PAGO_VENTANILLA" : esPago ? "PAGO_SOLICITADO" : "DEPOSITO_SOLICITADO";
        auditoria.registrar(actorId, accion, MODULO, "solicitud_deposito", s.getId(), null, importe.toPlainString(), medio);
        return vista(s);
    }

    @Transactional
    public void cancelar(Long usuarioId, Long id) {
        Long personaId = personaDe(usuarioId);
        SolicitudDeposito s = pendienteBloqueada(id);
        if (!s.getPersonaId().equals(personaId)) {
            throw NegocioException.noEncontrado("Solicitud no encontrada");
        }
        resolver(s, "CANCELADA", null, usuarioId);
        auditoria.registrar(usuarioId, "DEPOSITO_CANCELADO", MODULO, "solicitud_deposito", id, PENDIENTE, "CANCELADA", null);
    }

    @Transactional
    public void rechazar(Long actorId, Long id, String motivo) {
        resolver(pendienteBloqueada(id), "RECHAZADA", motivo, actorId);
        auditoria.registrar(actorId, "DEPOSITO_RECHAZADO", MODULO, "solicitud_deposito", id, PENDIENTE, "RECHAZADA", motivo);
    }

    /** Se confirma cuando el dinero ya se recibió: aquí entra a la cuenta y a la caja principal. */
    @Transactional
    public void confirmar(Long actorId, Long id) {
        aplicar(actorId, pendienteBloqueada(id), false);
    }

    /**
     * Decisión del propietario: lo que se paga en persona al tesorero no exige comprobante, aunque se puede adjuntar,
     * sea en efectivo o por transferencia. Devuelve false si ya estaba confirmada (reintento con la misma clave).
     */
    @Transactional
    public boolean confirmarEnVentanilla(Long actorId, Long id) {
        SolicitudDeposito s = solicitudes.bloquear(id).orElseThrow(() -> NegocioException.noEncontrado("Solicitud no encontrada"));
        if ("CONFIRMADA".equals(s.getEstado())) {
            return false;
        }
        if (!PENDIENTE.equals(s.getEstado())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Esta solicitud ya se resolvió");
        }
        aplicar(actorId, s, true);
        return true;
    }

    private void aplicar(Long actorId, SolicitudDeposito s, boolean enVentanilla) {
        Long id = s.getId();
        Long operacion;
        // Decisión del propietario (24/11/2026): si la persona mete dinero a la caja por su cuenta, siempre con
        // comprobante, también en efectivo. En ventanilla lo recibe el tesorero en persona y es opcional.
        if (!enVentanilla && comprobantes.cantidad(ComprobanteService.DEPOSITO, id) == 0) {
            throw NegocioException.conflicto("COMPROBANTE_REQUERIDO",
                    s.isEsPago() ? "Falta el comprobante del pago" : "Falta el comprobante del depósito");
        }
        if (s.isEsPago()) {
            operacion = ejecutor.orElseThrow(() -> new IllegalStateException("Sin módulo de pagos"))
                    .ejecutar(actorId, id, s.getMedio(), s.getReferencia());
        } else {
            operacion = cuentas.depositar(actorId, s.getCuentaId(), s.getImporte(), s.getMedio(), s.getReferencia(),
                    "solicitud-deposito-" + id);
        }
        s.setOperacionId(operacion);
        resolver(s, "CONFIRMADA", null, actorId);
        auditoria.registrar(actorId, "DEPOSITO_CONFIRMADO", MODULO, "solicitud_deposito", id, PENDIENTE, "CONFIRMADA", null);
    }

    @Transactional(readOnly = true)
    public List<Vista> misSolicitudes(Long usuarioId) {
        return vistas(solicitudes.findByPersonaIdOrderByIdDesc(personaDe(usuarioId)));
    }

    @Transactional(readOnly = true)
    public Page<Vista> listar(String estado, int pagina, int tamano) {
        PageRequest orden = PageRequest.of(pagina, tamano, Sort.by(Sort.Direction.DESC, "id"));
        Page<SolicitudDeposito> page = estado == null ? solicitudes.findAll(orden) : solicitudes.findByEstado(estado, orden);
        return new org.springframework.data.domain.PageImpl<>(vistas(page.getContent()), page.getPageable(), page.getTotalElements());
    }

    /** Cuentas, personas y comprobantes de todo el listado en tres consultas, no tres por fila. */
    private List<Vista> vistas(List<SolicitudDeposito> lista) {
        if (lista.isEmpty()) {
            return List.of();
        }
        cuentasRepo.findAllById(lista.stream().map(SolicitudDeposito::getCuentaId).collect(java.util.stream.Collectors.toSet()));
        personas.precargar(lista.stream().map(SolicitudDeposito::getPersonaId).toList());
        List<Long> ids = lista.stream().map(SolicitudDeposito::getId).toList();
        java.util.Map<Long, Long> cantidades = comprobantes.cantidades(ComprobanteService.DEPOSITO, ids);
        java.util.Map<Long, List<DestinoVista>> destinos = destinos(lista.stream().filter(SolicitudDeposito::isEsPago)
                .map(SolicitudDeposito::getId).toList());
        return lista.stream().map(s -> vista(s, cantidades.getOrDefault(s.getId(), 0L), destinos.getOrDefault(s.getId(), List.of())))
                .toList();
    }

    /** Destinos de varios pagos en una consulta. */
    private java.util.Map<Long, List<DestinoVista>> destinos(List<Long> ids) {
        java.util.Map<Long, List<DestinoVista>> resultado = new java.util.HashMap<>();
        if (!ids.isEmpty()) {
            jdbc.sql("SELECT solicitud_id, descripcion, importe FROM destinos_pago WHERE solicitud_id IN (:ids) ORDER BY solicitud_id, orden")
                    .param("ids", ids)
                    .query((rs, n) -> resultado.computeIfAbsent(rs.getLong(1), k -> new java.util.ArrayList<>())
                            .add(new DestinoVista(rs.getString(2), rs.getBigDecimal(3))))
                    .list();
        }
        return resultado;
    }

    private SolicitudDeposito pendienteBloqueada(Long id) {
        SolicitudDeposito s = solicitudes.bloquear(id).orElseThrow(() -> NegocioException.noEncontrado("Solicitud no encontrada"));
        if (!PENDIENTE.equals(s.getEstado())) {
            throw NegocioException.conflicto("ESTADO_INVALIDO", "Esta solicitud ya se resolvió");
        }
        return s;
    }

    private void resolver(SolicitudDeposito s, String estado, String motivo, Long actorId) {
        s.setEstado(estado);
        s.setMotivo(motivo);
        s.setResueltaPor(actorId);
        s.setResueltaEn(Instant.now(reloj));
    }

    private Long personaDe(Long usuarioId) {
        return personas.dePorUsuario(usuarioId).orElseThrow(() -> NegocioException.conflicto(
                "PERFIL_INCOMPLETO", "Complete sus datos personales")).getId();
    }

    private Vista vista(SolicitudDeposito s) {
        return vista(s, comprobantes.cantidad(ComprobanteService.DEPOSITO, s.getId()),
                s.isEsPago() ? destinos(List.of(s.getId())).getOrDefault(s.getId(), List.of()) : List.of());
    }

    private Vista vista(SolicitudDeposito s, long cantidadComprobantes, List<DestinoVista> destinos) {
        String numero = cuentasRepo.findById(s.getCuentaId()).map(CuentaPrincipal::getNumero).orElse(null);
        return new Vista(s.getId(), numero, personas.nombreCompleto(s.getPersonaId()), s.getImporte(), s.getMedio(), s.getReferencia(),
                s.getEstado(), s.getMotivo(), s.getCreadoEn(), s.getResueltaEn(), ec.janery.common.Codigos.deposito(s.getId()),
                cantidadComprobantes, s.isEsPago(), destinos, personas.telefono(s.getPersonaId()));
    }

    /** Un depósito por confirmar acabaría en una cuenta ya cerrada: se resuelve antes. */
    @Component
    @RequiredArgsConstructor
    static class DepositosCierre implements RestriccionCierre {
        private final SolicitudRepository solicitudes;

        @Override
        public void verificar(Long personaId) {
            if (solicitudes.existsByPersonaIdAndEstado(personaId, PENDIENTE)) {
                throw NegocioException.conflicto("DEPOSITO_PENDIENTE", "Tiene un depósito pendiente de confirmar");
            }
        }
    }
}
