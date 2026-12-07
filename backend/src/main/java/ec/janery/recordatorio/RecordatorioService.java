package ec.janery.recordatorio;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.common.OrdenPersonas;
import ec.janery.credito.CreditoService;
import ec.janery.parametros.ParametroService;
import lombok.RequiredArgsConstructor;

/**
 * Recordatorios por WhatsApp (pedido del propietario, 06/12/2026): a quién conviene escribirle hoy. Letras que vencen
 * pronto o ya vencieron, y socios con aportes mensuales sin pagar. Solo lee: el mensaje lo envía quien atiende, a un clic.
 */
@Service
@RequiredArgsConstructor
public class RecordatorioService {

    private static final ZoneId ZONA = ZoneId.of("America/Guayaquil");
    /** Hasta cuántos meses atrás se cuentan los aportes pendientes, para no recordar años enteros. */
    private static final int MESES_ATRAS = 12;

    /** meses: los periodos sin pagar (AAAA-MM), del más antiguo al actual. */
    public record AportePendiente(Long personaId, String titular, String telefono, List<String> meses, BigDecimal total) {
    }

    public record Recordatorios(LocalDate hoy, int diasAntes, List<CreditoService.LetraPorRecordar> letras,
            BigDecimal aporteMensual, List<AportePendiente> aportes) {
    }

    private final CreditoService creditos;
    private final ParametroService parametros;
    private final JdbcClient jdbc;
    private final Clock reloj;

    @Transactional(readOnly = true)
    public Recordatorios recordatorios(int diasAntes) {
        LocalDate hoy = LocalDate.now(reloj.withZone(ZONA));
        BigDecimal mensual = parametros.valorVigente("APORTE_OBLIGATORIO").setScale(2);
        return new Recordatorios(hoy, diasAntes, creditos.letrasPorRecordar(diasAntes), mensual, aportes(YearMonth.from(hoy), mensual));
    }

    /** Socios activos con meses de aporte mensual sin pagar, desde que son socios (como mucho, el último año). */
    private List<AportePendiente> aportes(YearMonth actual, BigDecimal mensual) {
        record Socio(Long socioId, Long personaId, String titular, String telefono, YearMonth desde) {
        }
        List<Socio> socios = jdbc.sql("""
                SELECT s.id, p.id, p.nombres, p.apellidos, p.telefono, s.desde
                FROM socios s JOIN personas p ON p.id = s.persona_id
                WHERE s.estado = 'ACTIVO'
                ORDER BY""" + " " + OrdenPersonas.ALFABETICO)
                .query((rs, n) -> new Socio(rs.getLong(1), rs.getLong(2), OrdenPersonas.nombre(rs.getString(3), rs.getString(4)),
                        rs.getString(5), YearMonth.from(rs.getTimestamp(6).toInstant().atZone(ZONA))))
                .list();
        Map<Long, Set<String>> pagados = new HashMap<>();
        jdbc.sql("SELECT socio_id, periodo FROM aportes_socios WHERE tipo = 'OBLIGATORIO'")
                .query(rs -> {
                    pagados.computeIfAbsent(rs.getLong(1), k -> new HashSet<>()).add(rs.getString(2));
                });
        List<AportePendiente> lista = new ArrayList<>();
        for (Socio s : socios) {
            YearMonth desde = s.desde().isBefore(actual.minusMonths(MESES_ATRAS - 1)) ? actual.minusMonths(MESES_ATRAS - 1) : s.desde();
            List<String> meses = new ArrayList<>();
            for (YearMonth m = desde; !m.isAfter(actual); m = m.plusMonths(1)) {
                if (!pagados.getOrDefault(s.socioId(), Set.of()).contains(m.toString())) {
                    meses.add(m.toString());
                }
            }
            if (!meses.isEmpty()) {
                lista.add(new AportePendiente(s.personaId(), s.titular(), s.telefono(), meses,
                        mensual.multiply(BigDecimal.valueOf(meses.size()))));
            }
        }
        return lista;
    }
}
