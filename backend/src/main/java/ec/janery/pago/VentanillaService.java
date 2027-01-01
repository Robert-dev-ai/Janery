package ec.janery.pago;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.IntStream;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import ec.janery.ahorro.AhorroService;
import ec.janery.auditoria.AuditoriaService;
import ec.janery.common.Codigos;
import ec.janery.common.NegocioException;
import ec.janery.common.OrdenPersonas;
import ec.janery.credito.PagoCreditoService;
import ec.janery.cuenta.DepositoService;
import ec.janery.cuenta.RetiroService;
import lombok.RequiredArgsConstructor;

/**
 * Ventanilla de tesorería. Decisión del propietario (24/11/2026): cada persona puede hacer sus movimientos, pero lo más
 * común es que se lo pida al tesorero, que cobra y entrega por cualquiera, y por varias personas en un mismo cobro.
 *
 * <p>Todo se aplica al momento: el tesorero ya recibió o entregó el dinero. Un cobro puede pagarse con dinero (efectivo o
 * transferencia, que entra a la caja) o con el saldo de la cuenta principal o de un ahorro normal de quien paga, sin que
 * entre dinero. Un retiro puede salir de la cuenta principal o directo de un ahorro normal.
 */
@Service
@RequiredArgsConstructor
public class VentanillaService {

    public static final String EFECTIVO = "EFECTIVO";
    public static final String TRANSFERENCIA = "TRANSFERENCIA";
    public static final String CUENTA = "CUENTA";
    public static final String AHORRO = "AHORRO";

    /** El personal sí ve la cédula y el número de cuenta: los necesita para reconocer a quien atiende. */
    /** telefono: con el prefijo del país, para escribirle por WhatsApp desde la ventanilla (06/12/2026). */
    public record Persona(Long usuarioId, String nombre, String identificacion, String numeroCuenta, boolean socio, String telefono) {
    }

    public record AhorroSaldo(Long id, String codigo, String nombre, BigDecimal saldo) {
    }

    /** Lo que se le puede cobrar a la persona y de dónde puede salir el dinero. */
    public record Ficha(Persona persona, BigDecimal saldoCuenta, List<AhorroSaldo> ahorros, PagoService.Opciones opciones) {
    }

    /** Un destino ya cobrado. partes: en qué se fue el pago de un crédito; vacía en los demás destinos. */
    public record Reparto(String descripcion, BigDecimal importe, List<PagoCreditoService.Parte> partes) {
    }

    /**
     * codigo: el del pago (DP) cuando entró dinero a la caja; null si se pagó con saldo. repartos: los mismos destinos de
     * detalle, con lo que se aplicó de verdad a cada crédito.
     */
    public record Cobro(Long id, String codigo, BigDecimal importe, List<String> detalle, List<Reparto> repartos) {
    }

    private final JdbcClient jdbc;
    private final PagoService pagos;
    private final DepositoService depositos;
    private final EjecucionPagos ejecucion;
    private final PagoCreditoService pagosCredito;
    private final AhorroService ahorros;
    private final RetiroService retiros;
    private final AuditoriaService auditoria;

    @Transactional(readOnly = true)
    public List<Persona> buscar(String texto) {
        String limpio = texto == null ? "" : texto.trim().toLowerCase();
        if (limpio.length() < 3) {
            return List.of();
        }
        return jdbc.sql("""
                SELECT p.usuario_id, p.apellidos || ' ' || p.nombres, p.identificacion, c.numero,
                       EXISTS (SELECT 1 FROM socios s WHERE s.persona_id = p.id AND s.estado = 'ACTIVO'), p.telefono
                FROM personas p JOIN cuentas_principales c ON c.persona_id = p.id AND c.estado = 'ACTIVA'
                """ + " WHERE " + OrdenPersonas.NOMBRE_BUSCABLE + " LIKE :filtro OR p.identificacion LIKE :inicio"
                + " OR lower(c.numero) = :exacto ORDER BY " + OrdenPersonas.ORDEN + " LIMIT 15")
                .param("filtro", "%" + limpio + "%").param("inicio", limpio + "%").param("exacto", limpio)
                .query((rs, n) -> new Persona(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getBoolean(5),
                        rs.getString(6)))
                .list();
    }

    @Transactional(readOnly = true)
    public Ficha ficha(Long usuarioId) {
        PagoService.Opciones opciones = pagos.opcionesVentanilla(usuarioId);
        record Cuenta(String identificacion, String numero, BigDecimal saldo, Long personaId, String telefono) {
        }
        Cuenta c = jdbc.sql("""
                SELECT p.identificacion, c.numero, c.saldo_disponible, p.id, p.telefono
                FROM personas p JOIN cuentas_principales c ON c.persona_id = p.id AND c.estado = 'ACTIVA'
                WHERE p.usuario_id = :usuario
                """).param("usuario", usuarioId)
                .query((rs, n) -> new Cuenta(rs.getString(1), rs.getString(2), rs.getBigDecimal(3), rs.getLong(4),
                        rs.getString(5))).single();
        List<AhorroSaldo> normales = jdbc.sql("""
                SELECT id, nombre, saldo FROM cuentas_ahorro
                WHERE persona_id = :persona AND tipo = 'NORMAL' AND estado = 'ACTIVA' ORDER BY id DESC
                """).param("persona", c.personaId())
                .query((rs, n) -> new AhorroSaldo(rs.getLong(1), Codigos.ahorro("NORMAL", rs.getLong(1)), rs.getString(2),
                        rs.getBigDecimal(3)))
                .list();
        return new Ficha(new Persona(usuarioId, opciones.nombre(), c.identificacion(), c.numero(), opciones.socio(), c.telefono()),
                c.saldo(), normales, opciones);
    }

    /** En qué se iría hoy un pago a un crédito, sin cobrar nada. */
    @Transactional(readOnly = true)
    public List<PagoCreditoService.Parte> desglosar(Long usuarioId, Long creditoId, BigDecimal importe) {
        return pagosCredito.desglosar(usuarioId, creditoId, importe);
    }

    /** Agrega el mes siguiente a un emergente de cliente, para cobrar su interés. No cobra nada todavía. */
    @Transactional
    public void agregarMesEmergente(Long actorId, Long usuarioId, Long creditoId, int mes) {
        pagosCredito.agregarMesEmergente(actorId, usuarioId, creditoId, mes);
    }

    /**
     * Cobra todo de una vez. Con dinero, a nombre de quien lo entregó, y puede incluir lo de otras personas. Con el saldo
     * de la cuenta o de un ahorro, solo lo de esa misma persona: no se pasa dinero de una cuenta a otra.
     */
    @Transactional
    public Cobro cobrar(Long actorId, Long pagadorId, List<PagoService.Destino> destinos, String origen, Long ahorroId,
            String referencia, String clave, List<MultipartFile> archivos) {
        if (EFECTIVO.equals(origen) || TRANSFERENCIA.equals(origen)) {
            DepositoService.Vista v = pagos.cobrarEnVentanilla(actorId, pagadorId, destinos, origen,
                    referencia == null || referencia.isBlank() ? null : referencia.trim(), clave, archivos);
            return new Cobro(v.id(), v.codigo(), v.importe(),
                    v.destinos().stream().map(d -> d.descripcion() + ": " + d.importe().toPlainString() + " USD").toList(),
                    // La misma clave con la que EjecucionPagos aplica cada destino.
                    IntStream.range(0, v.destinos().size()).mapToObj(i -> new Reparto(v.destinos().get(i).descripcion(),
                            v.destinos().get(i).importe(), aplicado("pago-" + v.id() + "-" + (i + 1)))).toList());
        }
        return pagarConSaldo(actorId, pagadorId, destinos, origen, ahorroId, clave);
    }

    /**
     * Paga con el saldo de la cuenta principal o de un ahorro normal, sin que entre dinero a la caja; se aplica al
     * momento y no lleva comprobante. Solo lo de esa misma persona. Lo usa la ventanilla y, decisión del propietario
     * (24/11/2026), la propia persona desde «Pagar»: no necesita pasar el dinero de su ahorro a la cuenta antes.
     */
    @Transactional
    public Cobro pagarConSaldo(Long actorId, Long pagadorId, List<PagoService.Destino> destinos, String origen, Long ahorroId,
            String clave) {
        List<PagoService.Fila> filas = pagos.validarVentanilla(pagadorId, destinos);
        if (filas.stream().anyMatch(f -> !pagadorId.equals(f.usuarioId()))) {
            throw NegocioException.conflicto("SOLO_PROPIO",
                    "Con el saldo de una cuenta o de un ahorro solo se paga lo de su dueño. Lo de otras personas se cobra en efectivo o por transferencia.");
        }
        BigDecimal total = PagoService.total(filas);
        if (CUENTA.equals(origen)) {
            if (filas.stream().anyMatch(f -> PagoService.CUENTA.equals(f.tipo()))) {
                throw NegocioException.conflicto("DESTINO_INVALIDO", "No se deposita a la cuenta principal con su propio saldo");
            }
        } else if (AHORRO.equals(origen)) {
            exigirAhorroNormal(pagadorId, ahorroId);
            if (filas.stream().anyMatch(f -> PagoService.AHORRO.equals(f.tipo()) && ahorroId.equals(f.referenciaId()))) {
                throw NegocioException.conflicto("DESTINO_INVALIDO", "No se deposita a un ahorro con su propio saldo");
            }
            // El ahorro pasa por la cuenta principal, como cuando la persona retira de él: así queda en sus movimientos.
            ahorros.retirar(pagadorId, ahorroId, total, clave + ":ahorro");
        } else {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "ORIGEN_INVALIDO", "Origen de pago desconocido");
        }
        for (int i = 0; i < filas.size(); i++) {
            PagoService.Fila f = filas.get(i);
            try {
                ejecucion.pagarDestino(f.usuarioId(), f.tipo(), f.referenciaId(), f.periodos(), f.importe(), clave + ":" + (i + 1));
            } catch (NegocioException ex) {
                throw new NegocioException(ex.getStatus(), ex.getCodigo(), f.descripcion() + ": " + ex.getMessage());
            }
        }
        auditoria.registrar(actorId, actorId.equals(pagadorId) ? "PAGO_CON_SALDO" : "COBRO_VENTANILLA", "CUENTA", "usuario",
                pagadorId, null, total.toPlainString(), origen);
        return new Cobro(null, null, total, detalle(filas), IntStream.range(0, filas.size()).mapToObj(i -> new Reparto(
                filas.get(i).descripcion(), filas.get(i).importe(), aplicado(clave + ":" + (i + 1)))).toList());
    }

    /**
     * Pedido del propietario (01/01/2027): completar un pago con saldo y transferencia. La parte con saldo se aplica al
     * momento, con las mismas reglas de siempre (solo lo propio); la otra queda pendiente con su comprobante. Si una de las
     * dos no es válida, no se hace ninguna. Si luego se rechaza la transferencia, lo pagado con saldo sigue pagado.
     */
    @Transactional
    public PagoService.Creado pagarEnDosPartes(Long usuarioId, List<PagoService.Destino> conSaldo, String origen, Long ahorroId,
            List<PagoService.Destino> porTransferencia, String medio, String referencia, String clave, List<MultipartFile> archivos) {
        // En un reintento la parte con saldo ya se aplicó; crear() comprueba que la clave sea de esta persona.
        if (depositos.porClave(clave).isEmpty()) {
            pagarConSaldo(usuarioId, usuarioId, conSaldo, origen, ahorroId, clave + ":saldo");
        }
        return pagos.crear(usuarioId, porTransferencia, medio, referencia, clave, archivos);
    }

    /**
     * La persona pide un retiro de dinero que sale directo de su ahorro normal, sin moverlo antes a la cuenta principal.
     * Queda pendiente de entrega como cualquier retiro. El ahorro pasa por la cuenta principal y se aparta ahí; si se
     * cancela o se rechaza, el dinero vuelve a la cuenta principal, no al ahorro.
     */
    @Transactional
    public RetiroService.Vista solicitarRetiroDesdeAhorro(Long usuarioId, Long ahorroId, BigDecimal importe, String medio,
            RetiroService.DatosBanco banco, String clave) {
        exigirAhorroNormal(usuarioId, ahorroId);
        BigDecimal costo = retiros.costo(medio, banco == null ? null : banco.banco());
        ahorros.retirar(usuarioId, ahorroId, importe.add(costo), clave + ":ahorro");
        return retiros.solicitar(usuarioId, importe, medio, banco, clave);
    }

    /**
     * Abre un ahorro a nombre de la persona, como si lo abriera ella. Decisión del propietario (06/12/2026): en la ventanilla
     * se hacen todos los trámites. Sin importe, un ahorro normal, que luego se llena cobrando un depósito; con importe y
     * plazo, un plazo fijo, que sale de su cuenta principal.
     */
    @Transactional
    public AhorroService.AhorroVista abrirAhorro(Long actorId, Long usuarioId, String nombre, BigDecimal importe,
            Integer plazoMeses, String clave) {
        AhorroService.AhorroVista a = importe == null
                ? ahorros.crearNormal(usuarioId, nombre, clave)
                : ahorros.crearPlazoFijo(usuarioId, nombre, importe, plazoMeses, clave);
        // La apertura queda a nombre de la persona; aquí, quién la hizo en la ventanilla.
        auditoria.registrar(actorId, "AHORRO_ABIERTO_VENTANILLA", "AHORRO", "ahorro", a.id(), null, a.tipo(), null);
        return a;
    }

    /** Entrega dinero en efectivo o por transferencia. Sale de la cuenta principal o directo de un ahorro normal. */
    @Transactional
    public RetiroService.Vista entregar(Long actorId, Long usuarioId, String origen, Long ahorroId, BigDecimal importe,
            String medio, RetiroService.DatosBanco banco, String referencia, String clave) {
        if (AHORRO.equals(origen)) {
            exigirAhorroNormal(usuarioId, ahorroId);
            // El costo de la transferencia también sale del ahorro, para no exigir saldo en la cuenta principal.
            BigDecimal costo = retiros.costo(medio, banco == null ? null : banco.banco());
            ahorros.retirar(usuarioId, ahorroId, importe.add(costo), clave + ":ahorro");
        } else if (!CUENTA.equals(origen)) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "ORIGEN_INVALIDO", "Origen del retiro desconocido");
        }
        return retiros.entregarEnVentanilla(actorId, usuarioId, importe, medio, banco, referencia, clave);
    }

    /** Lo que se aplicó a un crédito con esa clave; vacío si el destino no era un crédito. */
    private List<PagoCreditoService.Parte> aplicado(String clave) {
        return jdbc.sql("""
                SELECT p.credito_id, CASE WHEN c.familia = 'LETRAS' THEN q.numero END,
                       COALESCE(SUM(d.importe) FILTER (WHERE d.concepto = 'CAPITAL'), 0),
                       COALESCE(SUM(d.importe) FILTER (WHERE d.concepto = 'INTERES'), 0),
                       COALESCE(SUM(d.importe) FILTER (WHERE d.concepto = 'FONDO_DESGRAVAMEN'), 0),
                       COALESCE(SUM(d.importe) FILTER (WHERE d.concepto = 'AHORRO_LETRAS'), 0),
                       COALESCE(SUM(d.importe) FILTER (WHERE d.concepto = 'MORA'), 0)
                FROM operaciones_financieras o JOIN pagos_credito p ON p.operacion_id = o.id
                JOIN creditos c ON c.id = p.credito_id JOIN detalles_pago d ON d.pago_id = p.id
                LEFT JOIN cuotas_credito q ON q.id = p.cuota_id
                WHERE o.clave_idempotencia = :clave
                GROUP BY p.id, p.credito_id, c.familia, q.numero ORDER BY p.id
                """).param("clave", clave)
                .query((rs, n) -> new PagoCreditoService.Parte(rs.getLong(1), rs.getObject(2, Integer.class),
                        rs.getBigDecimal(3), rs.getBigDecimal(4), rs.getBigDecimal(5), rs.getBigDecimal(6), rs.getBigDecimal(7)))
                .list();
    }

    /** Un plazo fijo no se toca antes de vencer y, al vencer, se liquida entero desde Ahorros. */
    private void exigirAhorroNormal(Long usuarioId, Long ahorroId) {
        if (ahorroId == null) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "AHORRO_REQUERIDO", "Elija de qué ahorro sale el dinero");
        }
        String tipo = jdbc.sql("""
                SELECT a.tipo FROM cuentas_ahorro a JOIN personas p ON p.id = a.persona_id
                WHERE a.id = :ahorro AND p.usuario_id = :usuario AND a.estado = 'ACTIVA'
                """).param("ahorro", ahorroId).param("usuario", usuarioId).query(String.class).optional()
                .orElseThrow(() -> NegocioException.noEncontrado("Ahorro no encontrado"));
        if (!"NORMAL".equals(tipo)) {
            throw NegocioException.conflicto("AHORRO_NO_DISPONIBLE", "Solo se usa un ahorro normal; el plazo fijo se liquida al vencer");
        }
    }

    private static List<String> detalle(List<PagoService.Fila> filas) {
        return filas.stream().map(f -> f.descripcion() + ": " + f.importe().toPlainString() + " USD").toList();
    }
}
