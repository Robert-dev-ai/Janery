package ec.janery.consultas;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.common.OrdenPersonas;
import ec.janery.credito.CreditoService;
import ec.janery.credito.CreditoService.CreditoVista;
import ec.janery.credito.CreditoService.CuotaVista;
import lombok.RequiredArgsConstructor;

/**
 * Las dos hojas que los socios llevaban en Excel: la cartera de crédito (cada persona con todos sus créditos y lo que
 * debe) y los ahorros y aportes de cada persona. Solo lectura y sin datos de contacto; quién puede verlas lo decide el
 * controlador.
 */
@Service
@RequiredArgsConstructor
public class CarteraSociosService {

    /**
     * Un crédito activo. En los créditos a letras, la letra es la próxima por pagar, con su desglose; en los emergentes
     * (cupo) no hay letra y lo que corre es el interés y el desgravamen. cargosPorPagar es ese interés y desgravamen en
     * los emergentes (con su mora en el de cliente), y la mora en los créditos a letras. entregas es cuándo y cuánto dinero recibió la persona: una sola
     * en los créditos con fecha de inicio (a letras y emergente de cliente) y cada retiro en los cupos. vence es el día
     * del pago del emergente de cliente.
     */
    public record CreditoCartera(Long id, String codigo, String familia, String modalidad, boolean existente,
            BigDecimal saldoInicial, BigDecimal saldoActual, Integer plazoMeses, BigDecimal letra, BigDecimal letraCapital,
            BigDecimal letraInteres, BigDecimal letraDesgravamen, BigDecimal letraAhorro, BigDecimal cargosPorPagar,
            int letrasPagadas, int letras, int letrasAtrasadas, BigDecimal ahorroLetras, BigDecimal encaje,
            BigDecimal totalDeuda, List<Entrega> entregas, LocalDate vence) {
    }

    public record Entrega(LocalDate fecha, BigDecimal importe) {
    }

    public record PersonaCartera(Long id, String nombre, boolean socio, List<CreditoCartera> creditos,
            BigDecimal saldoActual, BigDecimal cargosPorPagar, BigDecimal totalDeuda, int letrasAtrasadas) {
    }

    /**
     * Lo que cada persona tiene en la caja y, si es socio, sus aportes. fondoPersonal es la suma de los aportes y las
     * ganancias netas, como en «Mis inversiones»; caja chica va aparte.
     */
    public record PersonaAhorros(Long id, String nombre, boolean socio, BigDecimal cuenta, BigDecimal apertura,
            BigDecimal ahorrosNormales, BigDecimal plazosFijos, BigDecimal ahorroLetras, BigDecimal encajes,
            BigDecimal totalAhorros, BigDecimal aporteInicial, BigDecimal aportesMensuales, long mesesAportados,
            BigDecimal aportesPersonales, BigDecimal compraventas, BigDecimal ganancias, BigDecimal fondoPersonal,
            BigDecimal cajaChica) {
    }

    private final JdbcClient jdbc;
    private final CreditoService creditos;

    @Transactional(readOnly = true)
    public List<PersonaCartera> cartera() {
        Map<Long, List<CreditoVista>> porPersona = creditos.activosPorPersona();
        if (porPersona.isEmpty()) {
            return List.of();
        }
        Map<Long, List<Entrega>> entregas = entregas(porPersona.values().stream().flatMap(List::stream).map(CreditoVista::id).toList());
        return jdbc.sql("""
                SELECT p.id, p.apellidos || ' ' || p.nombres AS nombre,
                       EXISTS (SELECT 1 FROM socios s WHERE s.persona_id = p.id AND s.estado = 'ACTIVO') AS socio
                FROM personas p WHERE p.id IN (:ids)
                """ + " ORDER BY " + OrdenPersonas.ORDEN).param("ids", porPersona.keySet()).query((rs, n) -> {
            List<CreditoCartera> lista = porPersona.get(rs.getLong("id")).stream().map(c -> fila(c, entregas.getOrDefault(c.id(), List.of()))).toList();
            return new PersonaCartera(rs.getLong("id"), rs.getString("nombre"), rs.getBoolean("socio"), lista,
                    suma(lista.stream().map(CreditoCartera::saldoActual).toList()),
                    suma(lista.stream().map(CreditoCartera::cargosPorPagar).toList()),
                    suma(lista.stream().map(CreditoCartera::totalDeuda).toList()),
                    lista.stream().mapToInt(CreditoCartera::letrasAtrasadas).sum());
        }).list();
    }

    @Transactional(readOnly = true)
    public List<PersonaAhorros> ahorros() {
        return jdbc.sql("""
                SELECT * FROM (
                    SELECT p.id, p.nombres, p.apellidos, p.apellidos || ' ' || p.nombres AS nombre,
                        EXISTS (SELECT 1 FROM socios s WHERE s.persona_id = p.id AND s.estado = 'ACTIVO') AS socio,
                        EXISTS (SELECT 1 FROM cuentas_principales c WHERE c.persona_id = p.id
                                AND c.estado IN ('ACTIVA', 'PENDIENTE_CIERRE')) AS con_cuenta,
                        (SELECT COALESCE(SUM(c.saldo_disponible), 0) FROM cuentas_principales c WHERE c.persona_id = p.id) AS cuenta,
                        (SELECT COALESCE(SUM(d.importe_reembolsable), 0) FROM depositos_apertura d
                         JOIN cuentas_principales c ON c.id = d.cuenta_id WHERE c.persona_id = p.id AND d.devuelto_en IS NULL) AS apertura,
                        (SELECT COALESCE(SUM(a.saldo), 0) FROM cuentas_ahorro a
                         WHERE a.persona_id = p.id AND a.tipo = 'NORMAL' AND a.estado = 'ACTIVA') AS normales,
                        (SELECT COALESCE(SUM(a.saldo), 0) FROM cuentas_ahorro a
                         WHERE a.persona_id = p.id AND a.tipo = 'PLAZO_FIJO' AND a.estado = 'ACTIVA') AS plazos,
                        (SELECT COALESCE(SUM(l.saldo), 0) FROM ahorro_letras_credito l
                         JOIN creditos c ON c.id = l.credito_id WHERE c.persona_id = p.id) AS letras,
                        (SELECT COALESCE(SUM(e.importe), 0) FROM encajes_credito e
                         JOIN creditos c ON c.id = e.credito_id WHERE c.persona_id = p.id AND e.devuelto_en IS NULL) AS encajes,
                        v.inicial, v.mensuales, v.personales, v.compraventas, v.ganancias, v.fondo,
                        (SELECT COUNT(*) FROM aportes_socios a JOIN socios s ON s.id = a.socio_id
                         WHERE s.persona_id = p.id AND a.tipo = 'OBLIGATORIO') AS meses,
                        (SELECT COALESCE(SUM(a.importe), 0) FROM aportes_caja_chica a JOIN socios s ON s.id = a.socio_id
                         WHERE s.persona_id = p.id) AS caja_chica
                    FROM personas p
                    LEFT JOIN LATERAL (
                        SELECT COALESCE(SUM(v.importe) FILTER (WHERE v.tipo = 'APORTE_INICIAL'), 0) AS inicial,
                               COALESCE(SUM(v.importe) FILTER (WHERE v.tipo = 'APORTE_OBLIGATORIO'), 0) AS mensuales,
                               COALESCE(SUM(v.importe) FILTER (WHERE v.tipo = 'APORTE_PERSONAL'), 0) AS personales,
                               COALESCE(SUM(v.importe) FILTER (WHERE v.tipo IN ('APORTE_COMPRA', 'APORTE_VENTA')), 0) AS compraventas,
                               COALESCE(SUM(v.importe) FILTER (WHERE v.tipo NOT LIKE 'APORTE%'), 0) AS ganancias,
                               COALESCE(SUM(v.importe), 0) AS fondo
                        FROM variaciones_participacion v JOIN socios s ON s.id = v.socio_id WHERE s.persona_id = p.id
                    ) v ON true
                ) p
                WHERE socio OR con_cuenta OR cuenta + apertura + normales + plazos + letras + encajes + fondo + caja_chica <> 0
                """ + " ORDER BY " + OrdenPersonas.ORDEN).query((rs, n) -> {
            BigDecimal normales = rs.getBigDecimal("normales");
            BigDecimal plazos = rs.getBigDecimal("plazos");
            BigDecimal letras = rs.getBigDecimal("letras");
            BigDecimal encajes = rs.getBigDecimal("encajes");
            return new PersonaAhorros(rs.getLong("id"), rs.getString("nombre"), rs.getBoolean("socio"), rs.getBigDecimal("cuenta"),
                    rs.getBigDecimal("apertura"), normales, plazos, letras, encajes, normales.add(plazos).add(letras).add(encajes),
                    rs.getBigDecimal("inicial"), rs.getBigDecimal("mensuales"), rs.getLong("meses"), rs.getBigDecimal("personales"),
                    rs.getBigDecimal("compraventas"), rs.getBigDecimal("ganancias"), rs.getBigDecimal("fondo"),
                    rs.getBigDecimal("caja_chica"));
        }).list();
    }

    /**
     * Los cupos reciben dinero en cada retiro aprobado; los demás, una vez, en su fecha de inicio, que en los créditos
     * anteriores a Janery es la que se registró y no el día en que se cargaron.
     */
    private Map<Long, List<Entrega>> entregas(List<Long> ids) {
        Map<Long, List<Entrega>> resultado = new java.util.HashMap<>();
        jdbc.sql("""
                SELECT c.id, c.fecha_inicio AS fecha, c.importe FROM creditos c
                WHERE c.id IN (:ids) AND c.familia NOT IN ('EMERGENTE_SOCIO', 'EMERGENTE_ESTACIONAL') AND c.fecha_inicio IS NOT NULL
                UNION ALL
                SELECT d.credito_id, CAST(d.creado_en AT TIME ZONE 'America/Guayaquil' AS date), d.importe
                FROM desembolsos_credito d JOIN creditos c ON c.id = d.credito_id
                WHERE d.credito_id IN (:ids) AND c.familia IN ('EMERGENTE_SOCIO', 'EMERGENTE_ESTACIONAL')
                ORDER BY 2, 1
                """).param("ids", ids).query((rs, n) -> new Object[] { rs.getLong(1),
                        new Entrega(rs.getObject(2, LocalDate.class), rs.getBigDecimal(3)) }).list()
                .forEach(f -> resultado.computeIfAbsent((Long) f[0], k -> new java.util.ArrayList<>()).add((Entrega) f[1]));
        return resultado;
    }

    private static CreditoCartera fila(CreditoVista c, List<Entrega> entregas) {
        boolean linea = c.cuotas().isEmpty();
        CuotaVista proxima = c.cuotas().stream().filter(q -> !c.cuotasPagadas().contains(q.numero())).findFirst().orElse(null);
        // El emergente de cliente tiene cuota, pero su columna es la de los emergentes: interés, desgravamen y mora.
        BigDecimal cargos = linea ? c.interes().add(c.desgravamen())
                : "EMERGENTE_CLIENTE".equals(c.familia()) ? c.totalPendiente().subtract(c.capitalPendiente()) : c.moraPendiente();
        return new CreditoCartera(c.id(), c.codigo(), c.familia(), c.modalidad(), c.existente(), c.importe(), c.capitalPendiente(),
                c.plazoMeses(), proxima == null ? null : proxima.total(), proxima == null ? null : proxima.capital(),
                proxima == null ? null : proxima.interes(), proxima == null ? null : proxima.fondoDesgravamen(),
                proxima == null ? null : proxima.ahorroLetras(), cargos, c.cuotasPagadas().size(), c.cuotas().size(),
                c.letrasAtrasadas(), c.ahorroLetras(), c.encajeDevuelto() ? null : c.encaje(), c.totalPendiente(),
                entregas, "EMERGENTE_CLIENTE".equals(c.familia()) && proxima != null ? proxima.vencimiento() : null);
    }

    private static BigDecimal suma(List<BigDecimal> importes) {
        return importes.stream().filter(java.util.Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
