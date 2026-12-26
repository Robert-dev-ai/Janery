package ec.janery.credito;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import ec.janery.common.NegocioException;
import ec.janery.credito.AprobacionService.Resultado;

/** Quién vota cada crédito. Las demás pruebas apagan la aprobación conjunta; aquí está encendida, como en producción. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(ec.janery.EsqueletoIntegrationTest.EsquemaLimpio.class)
@Transactional
class AprobacionConjuntaIntegrationTest {

    private record Persona(Long usuario, Long id) {
    }

    @Autowired
    private JdbcClient jdbc;
    private AprobacionService votos;
    private Persona presidente;
    private Persona vice;
    private Persona tesorero;
    private Persona comite;
    private Persona cliente;
    private final long credito = ThreadLocalRandom.current().nextLong(1_000_000_000L, 2_000_000_000L);

    @BeforeEach
    void personas() {
        votos = new AprobacionService(jdbc, Clock.systemUTC(), true);
        presidente = persona("PRESIDENCIA");
        vice = persona("VICEPRESIDENCIA");
        tesorero = persona("TESORERIA");
        comite = persona("COMITE_CREDITO");
        cliente = persona();
    }

    @Test
    void elCreditoDeCualquierPersonaLoApruebaLaPresidenciaNoLaVicepresidencia() {
        for (Persona solicitante : List.of(cliente, vice, tesorero)) {
            long ref = credito + solicitante.id();
            rechazado(vice, ref, solicitante, "VOTA_PRESIDENCIA");
            assertThat(aprobar(tesorero, ref, solicitante)).isEqualTo(Resultado.PENDIENTE);
            assertThat(aprobar(comite, ref, solicitante)).isEqualTo(Resultado.PENDIENTE);
            assertThat(aprobar(presidente, ref, solicitante)).isEqualTo(Resultado.APROBADA);
        }
    }

    @Test
    void elCreditoDelPresidenteLoApruebaLaVicepresidencia() {
        rechazado(presidente, credito, presidente, "VOTA_VICEPRESIDENCIA");
        aprobar(tesorero, credito, presidente);
        aprobar(comite, credito, presidente);
        assertThat(votos.votar(vice.usuario(), AprobacionService.CREDITO, credito, presidente.id(), false, "Falta un documento"))
                .isEqualTo(Resultado.RECHAZADA);
        assertThat(votos.motivoRechazo(AprobacionService.CREDITO, credito, presidente.id(), null))
                .isEqualTo("Vicepresidencia: Falta un documento");
        assertThat(votos.presidentes(List.of(presidente.id(), vice.id(), cliente.id()))).containsExactly(presidente.id());
    }

    @Test
    void quienTieneLosDosCargosNoApruebaSuPropioCredito() {
        cargo(presidente, "VICEPRESIDENCIA");
        rechazado(presidente, credito, presidente, "VOTA_VICEPRESIDENCIA");
        aprobar(vice, credito, presidente);
        assertThat(votos.votos(AprobacionService.CREDITO, List.of(credito)).get(credito)).extracting(AprobacionService.Voto::area)
                .containsExactly("DIRECCION");
    }

    @Test
    void sinCargoNoSeVota() {
        rechazado(cliente, credito, presidente, "SIN_AREA_DE_APROBACION");
    }

    private Resultado aprobar(Persona actor, long ref, Persona solicitante) {
        return votos.votar(actor.usuario(), AprobacionService.CREDITO, ref, solicitante.id(), true, null);
    }

    private void rechazado(Persona actor, long ref, Persona solicitante, String codigo) {
        assertThatThrownBy(() -> aprobar(actor, ref, solicitante)).isInstanceOfSatisfying(NegocioException.class,
                e -> assertThat(e.getCodigo()).isEqualTo(codigo));
    }

    private Persona persona(String... cargos) {
        Long usuario = jdbc.sql("INSERT INTO usuarios (correo, hash_contrasena) VALUES (:correo, 'x') RETURNING id")
                .param("correo", "voto-" + UUID.randomUUID() + "@janery.test").query(Long.class).single();
        Long id = jdbc.sql("""
                INSERT INTO personas (usuario_id, nombres, apellidos, identificacion, telefono, direccion)
                VALUES (:usuario, 'Ana', 'Paz', :cedula, '099', 'Quito') RETURNING id
                """).param("usuario", usuario).param("cedula", String.format("%010d", ThreadLocalRandom.current().nextLong(10_000_000_000L)))
                .query(Long.class).single();
        Persona p = new Persona(usuario, id);
        for (String c : cargos) {
            cargo(p, c);
        }
        return p;
    }

    private void cargo(Persona p, String codigo) {
        jdbc.sql("INSERT INTO usuario_cargos (usuario_id, cargo_id) SELECT :usuario, id FROM cargos WHERE codigo = :codigo")
                .param("usuario", p.usuario()).param("codigo", codigo).update();
    }
}
