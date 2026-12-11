package ec.janery.contabilidad;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class HojaDiarioArmadoTest {

    private static final Instant T = Instant.parse("2026-12-06T19:47:00Z");

    private static LineaHoja l(int segundos, long op, String linea, String concepto, String importe, String quien, String clave,
            String importeOperacion) {
        return new LineaHoja(T.plusSeconds(segundos), op, linea, concepto, new BigDecimal(importe), quien, clave,
                importeOperacion == null ? null : new BigDecimal(importeOperacion));
    }

    @Test
    void unCobroSeVeComoLoQueSePagoYNoComoDepositoYRetiro() {
        List<GrupoHoja> filas = HojaDiarioArmado.agrupar(List.of(
                // Jeaneth entrega 20,00: entra a su cuenta...
                l(0, 1, "1.1", "DEPOSITO_CUENTA", "20.00", null, "pago-7-persona-3", "20.00"),
                l(0, 1, "2.1", "DEPOSITO", "20.00", "Jeaneth", "pago-7-persona-3", "20.00"),
                // ...y de ahí paga la letra (16,25) y el aporte de diciembre (2,50), cuya clave lleva el mes. Quedan 1,25.
                l(1, 2, "2.1", "PAGO_CREDITO", "-16.25", "Jeaneth", "pago-7-1", "16.25"),
                l(1, 2, "1.4", "PAGO_CAPITAL", "-14.30", "Jeaneth", "pago-7-1", "16.25"),
                l(1, 2, "4.1", "PAGO_INTERES", "1.95", "Jeaneth", "pago-7-1", "16.25"),
                l(2, 3, "2.1", "APORTE_OBLIGATORIO", "-2.50", "Jeaneth", "pago-7-2:2026-12", "2.50"),
                l(2, 3, "3.2", "APORTE_OBLIGATORIO", "2.50", "Jeaneth", "pago-7-2:2026-12", "2.50")), Map.of());

        assertThat(filas).hasSize(3);
        GrupoHoja deposito = filas.get(0);
        assertThat(deposito.entra).isEqualByComparingTo("1.25");
        assertThat(deposito.cuentasSinCeros()).containsExactly(Map.entry("2.1", new BigDecimal("1.25")));
        GrupoHoja letra = filas.get(1);
        assertThat(letra.entra).isEqualByComparingTo("16.25");
        assertThat(letra.cuentasSinCeros()).doesNotContainKey("2.1").containsKeys("1.4", "4.1");
        GrupoHoja aporte = filas.get(2);
        assertThat(aporte.entra).isEqualByComparingTo("2.50");
        assertThat(aporte.cuentasSinCeros()).containsExactly(Map.entry("3.2", new BigDecimal("2.50")));
    }

    @Test
    void siTodoSeRepartioElDepositoNoSeVe() {
        List<GrupoHoja> filas = HojaDiarioArmado.agrupar(List.of(
                l(0, 1, "1.1", "DEPOSITO_CUENTA", "2.50", null, "pago-8-persona-3", "2.50"),
                l(0, 1, "2.1", "DEPOSITO", "2.50", "Ana", "pago-8-persona-3", "2.50"),
                l(1, 2, "2.1", "APORTE_OBLIGATORIO", "-2.50", "Ana", "pago-8-1", "2.50"),
                l(1, 2, "3.2", "APORTE_OBLIGATORIO", "2.50", "Ana", "pago-8-1", "2.50")), Map.of());

        assertThat(filas).singleElement().satisfies(f -> {
            assertThat(f.entra).isEqualByComparingTo("2.50");
            assertThat(f.principal().concepto()).isEqualTo("APORTE_OBLIGATORIO");
        });
    }

    @Test
    void elRetiroEsUnaSolaFilaConLaPersonaQueLoPidio() {
        List<GrupoHoja> filas = HojaDiarioArmado.agrupar(List.of(
                // Al pedirlo se aparta (operación 10); al entregarse sale de la caja (operación 11).
                l(0, 10, "2.1", "RETIRO_SOLICITADO", "-70.00", "Lesly", null, "70.00"),
                l(0, 10, "2.1", "RETIRO_APARTADO", "70.00", "Lesly", null, "70.00"),
                l(5, 11, "1.1", "RETIRO_CUENTA", "-70.00", null, null, "70.00"),
                l(5, 10, "2.1", "RETIRO_RESUELTO", "-70.00", "Lesly", null, "70.00")), Map.of(10L, 11L));

        assertThat(filas).singleElement().satisfies(f -> {
            assertThat(f.sale).isEqualByComparingTo("70.00");
            assertThat(f.cuentasSinCeros()).containsExactly(Map.entry("2.1", new BigDecimal("-70.00")));
            assertThat(f.principal().concepto()).isEqualTo("RETIRO_CUENTA");
            assertThat(f.principal().quien()).isEqualTo("Lesly");
        });
    }

    @Test
    void unPagoConElSaldoDeLaCuentaQuedaComoEstaba() {
        List<GrupoHoja> filas = HojaDiarioArmado.agrupar(List.of(
                l(0, 1, "2.1", "PAGO_CREDITO", "-10.00", "Ana", "otra-clave", "10.00"),
                l(0, 1, "1.4", "PAGO_CAPITAL", "-10.00", "Ana", "otra-clave", "10.00")), Map.of());

        assertThat(filas).singleElement().satisfies(f -> {
            assertThat(f.entra).isEqualByComparingTo("0");
            assertThat(f.cuentasSinCeros()).containsEntry("2.1", new BigDecimal("-10.00"));
        });
    }
}
