package ec.janery;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/** Ventanilla de tesorería: cobra y entrega por cualquier persona, y se aplica al momento. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(EsqueletoIntegrationTest.EsquemaLimpio.class)
class VentanillaIntegrationTest {

    private static final String DATOS_CREDITO = """
            {"lugarTrabajo":"Tienda","ocupacion":"Vendedora","antiguedadTrabajo":"2 años","ingresosMensuales":500.00,
             "fechaNacimiento":"1990-01-01","estadoCivil":"SOLTERO","referenciaNombre":"Luis","referenciaTelefono":"099",
             "banco":"Pichincha","tipoCuentaBanco":"AHORROS","numeroCuentaBanco":"123"}""";
    private static final byte[] PDF = "%PDF-1.7 comprobante".getBytes(StandardCharsets.UTF_8);

    @Autowired
    private MockMvc mvc;
    @Autowired
    private ObjectMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private record Persona(String token, long cuenta, String correo, long usuario) {
    }

    @Test
    void enEfectivoCobraLoDeVariasPersonasAlMomentoYSinFoto() throws Exception {
        Persona uno = persona();
        Persona dos = persona();
        hacerSocio(dos);
        long credito = creditoAprobado(uno);
        JsonNode ficha = ficha(dos);
        String mes = ficha.get("opciones").get("meses").get(0).get("periodo").asText();
        BigDecimal aporte = ficha.get("opciones").get("aporteMensual").decimalValue();
        assertThat(ficha.get("persona").get("identificacion").asText()).isNotBlank();
        assertThat(ficha.get("persona").get("numeroCuenta").asText()).isNotBlank();
        // El celular, con su prefijo, para enviarle el recibo por WhatsApp desde la ventanilla.
        assertThat(ficha.get("persona").get("telefono").asText()).isNotBlank();

        List<Map<String, Object>> destinos = List.of(
                Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 40),
                Map.of("usuarioId", dos.usuario(), "tipo", "APORTE_OBLIGATORIO", "periodos", List.of(mes)),
                Map.of("usuarioId", dos.usuario(), "tipo", "CUENTA", "importe", 15));
        BigDecimal cajaAntes = saldoCaja();
        String clave = UUID.randomUUID().toString();
        // Quien entregó el dinero lo elige el tesorero: aquí, la segunda persona.
        JsonNode cobro = json.readTree(cobrar(dos, destinos, "EFECTIVO", null, null, clave, false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());

        BigDecimal total = new BigDecimal("55").add(aporte);
        assertThat(cobro.get("codigo").asText()).startsWith("DP");
        assertThat(cobro.get("importe").decimalValue()).isEqualByComparingTo(total);
        assertThat(cobro.get("detalle").size()).isEqualTo(3);
        // Aplicado al momento, sin que nadie más confirme.
        assertThat(saldoCaja().subtract(cajaAntes)).isEqualByComparingTo(total);
        assertThat(pagadoPrimeraLetra(uno, credito)).isEqualByComparingTo("40");
        assertThat(saldo(dos)).isEqualByComparingTo("15");
        assertThat(ficha(dos).get("opciones").get("meses").get(0).get("obligatorioPagado").asBoolean()).isTrue();
        assertThat(jdbc.queryForObject("select estado from solicitudes_deposito where id = ?", String.class,
                cobro.get("id").asLong())).isEqualTo("CONFIRMADA");
        // Lo ve quien pagó entre sus pagos, ya confirmado.
        JsonNode suyo = json.readTree(mvc.perform(get("/api/v1/cuentas-principales/me/depositos")
                .header(HttpHeaders.AUTHORIZATION, bearer(dos.token()))).andReturn().getResponse().getContentAsString()).get(0);
        assertThat(suyo.get("estado").asText()).isEqualTo("CONFIRMADA");

        // Reintentar con la misma clave no cobra dos veces, aunque el mes ya esté pagado.
        JsonNode otraVez = json.readTree(cobrar(dos, destinos, "EFECTIVO", null, null, clave, false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(otraVez.get("id").asLong()).isEqualTo(cobro.get("id").asLong());
        assertThat(saldoCaja().subtract(cajaAntes)).isEqualByComparingTo(total);
    }

    @Test
    void enTransferenciaElComprobanteEsOpcionalYSoloUno() throws Exception {
        Persona uno = persona();
        List<Map<String, Object>> destinos = List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUENTA", "importe", 10));

        // Decisión del propietario: sin número de transferencia y sin comprobante, en ventanilla se cobra igual.
        cobrar(uno, destinos, "TRANSFERENCIA", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        assertThat(saldo(uno)).isEqualByComparingTo("10");

        JsonNode cobro = json.readTree(cobrar(uno, destinos, "TRANSFERENCIA", null, null, UUID.randomUUID().toString(), true)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(saldo(uno)).isEqualByComparingTo("20");
        assertThat(jdbc.queryForObject("select count(*) from comprobantes where tipo = 'DEPOSITO' and referencia_id = ?",
                Long.class, cobro.get("id").asLong())).isEqualTo(1L);

        // Un solo comprobante: con dos no se cobra nada.
        MockMultipartHttpServletRequestBuilder dos = multipart("/api/v1/ventanilla/cobros")
                .file(new MockMultipartFile("datos", "", MediaType.APPLICATION_JSON_VALUE, json.writeValueAsBytes(
                        Map.of("pagadorId", uno.usuario(), "destinos", destinos, "origen", "TRANSFERENCIA"))))
                .file(new MockMultipartFile("archivos", "a.pdf", "application/pdf", PDF))
                .file(new MockMultipartFile("archivos", "b.pdf", "application/pdf", PDF));
        mvc.perform(dos.header(HttpHeaders.AUTHORIZATION, bearer(presidente())).header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("COMPROBANTES_EXCEDIDOS"));
        assertThat(saldo(uno)).isEqualByComparingTo("20");
    }

    @Test
    void conElSaldoDeUnAhorroSePagaLoSuyoSinTocarLaCaja() throws Exception {
        Persona uno = persona();
        Persona otra = persona();
        long credito = creditoAprobado(uno);
        long creditoOtra = creditoAprobado(otra);
        long ahorro = crearAhorro(uno);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", ahorro, "importe", 100)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("100");

        // Con el ahorro de una persona no se paga lo de otra.
        cobrar(uno, List.of(Map.of("usuarioId", otra.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", creditoOtra, "importe", 10)),
                "AHORRO", ahorro, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("SOLO_PROPIO"));

        BigDecimal cajaAntes = saldoCaja();
        BigDecimal cuentaAntes = saldo(uno);
        JsonNode cobro = json.readTree(cobrar(uno,
                List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 30)),
                "AHORRO", ahorro, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(cobro.get("codigo").isNull()).isTrue();
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("70");
        assertThat(pagadoPrimeraLetra(uno, credito)).isEqualByComparingTo("30");
        // Pasó por la cuenta principal y salió al crédito: su saldo queda igual.
        assertThat(saldo(uno)).isEqualByComparingTo(cuentaAntes);
        assertThat(saldoCaja()).isEqualByComparingTo(cajaAntes);

        // Más de lo que tiene el ahorro: no se paga nada.
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 80)),
                "AHORRO", ahorro, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("SALDO_INSUFICIENTE"));
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("70");
    }

    @Test
    void entregaDineroDesdeLaCuentaODirectoDeUnAhorro() throws Exception {
        Persona uno = persona();
        long ahorro = crearAhorro(uno);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", ahorro, "importe", 60),
                Map.of("usuarioId", uno.usuario(), "tipo", "CUENTA", "importe", 25)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());

        BigDecimal cajaAntes = saldoCaja();
        retirar(uno, "AHORRO", ahorro, 20, "EFECTIVO", UUID.randomUUID().toString())
                .andExpect(status().isCreated()).andExpect(jsonPath("$.estado").value("ENTREGADA"));
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("40");
        assertThat(saldo(uno)).isEqualByComparingTo("25");
        assertThat(cajaAntes.subtract(saldoCaja())).isEqualByComparingTo("20");

        String clave = UUID.randomUUID().toString();
        retirar(uno, "CUENTA", null, 25, "EFECTIVO", clave).andExpect(status().isCreated());
        retirar(uno, "CUENTA", null, 25, "EFECTIVO", clave).andExpect(status().isCreated());
        assertThat(saldo(uno)).isEqualByComparingTo("0");
        assertThat(cajaAntes.subtract(saldoCaja())).isEqualByComparingTo("45");

        retirar(uno, "CUENTA", null, 1, "EFECTIVO", UUID.randomUUID().toString()).andExpect(status().isConflict());
    }

    @Test
    void abreAhorrosAhorroNormalYPlazoFijoANombreDeLaPersona() throws Exception {
        Persona uno = persona();
        String clave = UUID.randomUUID().toString();
        JsonNode normal = json.readTree(abrirAhorro(uno, presidente(), "{\"nombre\":\"Para la casa\"}", clave)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.tipo").value("NORMAL"))
                .andReturn().getResponse().getContentAsString());
        // Un reintento recibe el mismo ahorro, no un segundo.
        abrirAhorro(uno, presidente(), "{\"nombre\":\"Para la casa\"}", clave)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(normal.get("id").asLong()));
        // Aparece en su ficha y se llena cobrando un depósito.
        assertThat(ficha(uno).get("ahorros").size()).isEqualTo(1);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", normal.get("id").asLong(),
                "importe", 30)), "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        assertThat(saldoAhorro(uno, normal.get("id").asLong())).isEqualByComparingTo("30");
        assertThat(jdbc.queryForObject("select count(*) from auditoria_eventos where accion = 'AHORRO_ABIERTO_VENTANILLA' and entidad_id = ?",
                Long.class, normal.get("id").asText())).isPositive();

        // El plazo fijo sale de su cuenta principal: sin saldo no se abre.
        abrirAhorro(uno, presidente(), "{\"nombre\":\"Fijo\",\"importe\":50,\"plazoMeses\":3}", UUID.randomUUID().toString())
                .andExpect(status().isConflict());
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUENTA", "importe", 80)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        abrirAhorro(uno, presidente(), "{\"nombre\":\"Fijo\",\"importe\":50,\"plazoMeses\":3}", UUID.randomUUID().toString())
                .andExpect(status().isCreated()).andExpect(jsonPath("$.tipo").value("PLAZO_FIJO"));
        assertThat(saldo(uno)).isEqualByComparingTo("30");

        // Importe sin plazo, o al revés, no vale; y sin el permiso de la ventanilla, tampoco.
        abrirAhorro(uno, presidente(), "{\"nombre\":\"Fijo\",\"importe\":10}", UUID.randomUUID().toString())
                .andExpect(status().isBadRequest());
        abrirAhorro(uno, uno.token(), "{\"nombre\":\"Mío\"}", UUID.randomUUID().toString()).andExpect(status().isForbidden());
    }

    @Test
    void recordatoriosDeLetrasYAportesParaWhatsapp() throws Exception {
        Persona uno = persona();
        hacerSocio(uno);
        long credito = creditoAprobado(uno);
        String codigo = "CL-" + String.format("%05d", credito);

        // La primera letra vence en un mes: aparece mirando 31 días adelante, no hoy.
        JsonNode lejos = recordatorios(31);
        JsonNode letra = null;
        for (JsonNode l : lejos.get("letras")) {
            if (codigo.equals(l.get("codigo").asText())) {
                letra = l;
            }
        }
        assertThat(letra).isNotNull();
        assertThat(letra.get("letra").asInt()).isEqualTo(1);
        assertThat(letra.get("diasAtraso").asLong()).isZero();
        assertThat(letra.get("debe").decimalValue()).isEqualByComparingTo(letra.get("valorLetra").decimalValue());
        assertThat(letra.get("telefono").asText()).isNotBlank();
        assertThat(recordatorios(0).get("letras").toString()).doesNotContain(codigo);

        // El aporte del mes del socio recién hecho está pendiente; al cobrarlo, ya no.
        // Solo cuenta desde que es socio: el socio de hoy debe el mes actual, no los anteriores del año.
        List<String> pendientes = pendientesDe(uno);
        assertThat(pendientes).hasSize(1);
        String mes = pendientes.get(0);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "APORTE_OBLIGATORIO", "periodos", List.of(mes))),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        assertThat(pendientesDe(uno)).doesNotContain(mes);

        mvc.perform(get("/api/v1/admin/recordatorios").header(HttpHeaders.AUTHORIZATION, bearer(uno.token())))
                .andExpect(status().isForbidden());
    }

    private JsonNode recordatorios(int dias) throws Exception {
        return json.readTree(mvc.perform(get("/api/v1/admin/recordatorios").param("dias", String.valueOf(dias))
                .header(HttpHeaders.AUTHORIZATION, bearer(presidente()))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    /** Los meses de aporte pendientes de esa persona, o vacío si no aparece. */
    private List<String> pendientesDe(Persona p) throws Exception {
        Long personaId = jdbc.queryForObject("select id from personas where usuario_id = ?", Long.class, p.usuario());
        for (JsonNode a : recordatorios(7).get("aportes")) {
            if (a.get("personaId").asLong() == personaId) {
                List<String> meses = new java.util.ArrayList<>();
                a.get("meses").forEach(m -> meses.add(m.asText()));
                return meses;
            }
        }
        return List.of();
    }

    @Test
    void laPersonaPagaLoSuyoConSuAhorroOSuCuentaSinComprobante() throws Exception {
        Persona uno = persona();
        Persona otra = persona();
        long credito = creditoAprobado(uno);
        long creditoOtra = creditoAprobado(otra);
        long ahorro = crearAhorro(uno);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", ahorro, "importe", 100)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        BigDecimal caja = saldoCaja();
        BigDecimal cuenta = saldo(uno);

        // Directo de su ahorro, sin moverlo antes a la cuenta principal.
        String clave = UUID.randomUUID().toString();
        pagarConSaldo(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 30)),
                "AHORRO", ahorro, clave).andExpect(status().isCreated()).andExpect(jsonPath("$.importe").value(30));
        pagarConSaldo(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 30)),
                "AHORRO", ahorro, clave).andExpect(status().isCreated());
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("70");
        assertThat(pagadoPrimeraLetra(uno, credito)).isEqualByComparingTo("30");
        assertThat(saldo(uno)).isEqualByComparingTo(cuenta);

        // Con el saldo de su cuenta principal.
        pagarConSaldo(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 10)),
                "CUENTA", null, UUID.randomUUID().toString()).andExpect(status().isCreated());
        assertThat(pagadoPrimeraLetra(uno, credito)).isEqualByComparingTo("40");
        assertThat(saldo(uno)).isEqualByComparingTo(cuenta.subtract(BigDecimal.TEN));
        assertThat(saldoCaja()).isEqualByComparingTo(caja);

        // Solo lo suyo, y solo de su ahorro.
        pagarConSaldo(uno, List.of(Map.of("usuarioId", otra.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", creditoOtra, "importe", 5)),
                "AHORRO", ahorro, UUID.randomUUID().toString())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("SOLO_PROPIO"));
        long ahorroOtra = crearAhorro(otra);
        pagarConSaldo(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 5)),
                "AHORRO", ahorroOtra, UUID.randomUUID().toString()).andExpect(status().isNotFound());
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("70");
    }

    @Test
    void laPersonaPideUnRetiroQueSaleDirectoDeSuAhorro() throws Exception {
        Persona uno = persona();
        long ahorro = crearAhorro(uno);
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", ahorro, "importe", 60)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        BigDecimal caja = saldoCaja();

        String clave = UUID.randomUUID().toString();
        long retiro = json.readTree(retirarDesdeAhorro(uno, ahorro, "{\"importe\":20.00,\"medio\":\"TRANSFERENCIA\",\"banco\":\"Banco Pichincha\",\"tipoCuenta\":\"AHORROS\",\"numeroCuenta\":\"123\",\"titularCuenta\":\"Ana Paz\"}", clave)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.estado").value("PENDIENTE"))
                .andReturn().getResponse().getContentAsString()).get("id").asLong();
        retirarDesdeAhorro(uno, ahorro, "{\"importe\":20.00,\"medio\":\"TRANSFERENCIA\",\"banco\":\"Banco Pichincha\",\"tipoCuenta\":\"AHORROS\",\"numeroCuenta\":\"123\",\"titularCuenta\":\"Ana Paz\"}", clave).andExpect(status().isCreated());
        // Sale del ahorro y queda apartado hasta la entrega; la caja no cambia todavía.
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("40");
        assertThat(saldo(uno)).isEqualByComparingTo("0");
        assertThat(saldoCaja()).isEqualByComparingTo(caja);
        mvc.perform(post("/api/v1/admin/solicitudes-retiro/" + retiro + "/entregar").header(HttpHeaders.AUTHORIZATION, bearer(presidente()))
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNoContent());
        assertThat(caja.subtract(saldoCaja())).isEqualByComparingTo("20");

        // En efectivo, solo en la ventanilla: el ahorro no cambia.
        retirarDesdeAhorro(uno, ahorro, "{\"importe\":5.00,\"medio\":\"EFECTIVO\"}", UUID.randomUUID().toString())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("EFECTIVO_EN_VENTANILLA"));
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("40");

        // A otro banco, el costo de la transferencia también sale del ahorro.
        retirarDesdeAhorro(uno, ahorro, """
                {"importe":10.00,"medio":"TRANSFERENCIA","banco":"Cooperativa Andina","tipoCuenta":"AHORROS",
                 "numeroCuenta":"123","titularCuenta":"Ana Prueba"}""", UUID.randomUUID().toString())
                .andExpect(status().isCreated()).andExpect(jsonPath("$.costo").value(0.41));
        assertThat(saldoAhorro(uno, ahorro)).isEqualByComparingTo("29.59");
        retirarDesdeAhorro(uno, ahorro, "{\"importe\":100.00,\"medio\":\"TRANSFERENCIA\",\"banco\":\"Banco Pichincha\",\"tipoCuenta\":\"AHORROS\",\"numeroCuenta\":\"123\",\"titularCuenta\":\"Ana Paz\"}", UUID.randomUUID().toString())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("SALDO_INSUFICIENTE"));
    }

    /** Decisión del propietario (26/12/2026): el paso del dinero por la cuenta principal es interno. */
    @Test
    void losMovimientosGeneralesMuestranUnaSolaFilaPorLoQueHizoLaPersona() throws Exception {
        Persona uno = persona();
        Persona socio = persona();
        hacerSocio(socio);
        long credito = creditoAprobado(uno);
        long ahorro = crearAhorro(uno);
        int antes = generales(socio, uno).size();
        long totalAntes = totalGeneral(socio);

        // Letra y ahorro se llevan todo; de lo demás quedan 5 en la cuenta.
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 10),
                Map.of("usuarioId", uno.usuario(), "tipo", "AHORRO", "referenciaId", ahorro, "importe", 60)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        cobrar(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 7),
                Map.of("usuarioId", uno.usuario(), "tipo", "CUENTA", "importe", 5)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false).andExpect(status().isCreated());
        // Directo del ahorro: un pago y un retiro. Y un retiro del ahorro a la cuenta, que sí es un movimiento.
        pagarConSaldo(uno, List.of(Map.of("usuarioId", uno.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 3)),
                "AHORRO", ahorro, UUID.randomUUID().toString()).andExpect(status().isCreated());
        retirar(uno, "AHORRO", ahorro, 20, "EFECTIVO", UUID.randomUUID().toString()).andExpect(status().isCreated());
        mvc.perform(post("/api/v1/ahorros/" + ahorro + "/retiros").header(HttpHeaders.AUTHORIZATION, bearer(uno.token()))
                .header("Idempotency-Key", UUID.randomUUID().toString()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"importe\":4.00}")).andExpect(status().isOk());

        List<String> filas = generales(socio, uno);
        assertThat(filas.subList(0, filas.size() - antes)).containsExactly("ENTRADA RETIRO_AHORRO 4.00",
                "SALIDA RETIRO_SOLICITADO 20.00", "SALIDA PAGO_CREDITO 3.00", "SALIDA PAGO_CREDITO 7.00", "ENTRADA DEPOSITO 5.00",
                "SALIDA DEPOSITO_AHORRO 60.00", "SALIDA PAGO_CREDITO 10.00");
        // La lista de todos cuenta y muestra las mismas filas.
        assertThat(totalGeneral(socio) - totalAntes).isEqualTo(7);
        // Los saldos no cambian: solo se oculta el paso.
        assertThat(saldo(uno)).isEqualByComparingTo(jdbc.queryForObject("""
                select m.saldo_resultante from movimientos_cuenta m join cuentas_principales c on c.id = m.cuenta_id
                join personas p on p.id = c.persona_id where p.usuario_id = ? order by m.id desc limit 1""", BigDecimal.class, uno.usuario()));
    }

    private List<String> generales(Persona socio, Persona de) throws Exception {
        Long id = jdbc.queryForObject("select id from personas where usuario_id = ?", Long.class, de.usuario());
        JsonNode lista = json.readTree(mvc.perform(get("/api/v1/socios/general/personas/" + id).header(HttpHeaders.AUTHORIZATION,
                bearer(socio.token()))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("movimientos");
        List<String> filas = new java.util.ArrayList<>();
        lista.forEach(m -> filas.add(m.get("sentido").asText() + " " + m.get("concepto").asText() + " "
                + m.get("importe").decimalValue().setScale(2)));
        return filas;
    }

    private long totalGeneral(Persona socio) throws Exception {
        return json.readTree(mvc.perform(get("/api/v1/socios/general/movimientos").header(HttpHeaders.AUTHORIZATION, bearer(socio.token())))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("total").asLong();
    }

    @Test
    void soloElPersonalConPermisoUsaLaVentanilla() throws Exception {
        Persona uno = persona();
        mvc.perform(get("/api/v1/ventanilla/personas").param("buscar", "ana prueba")
                .header(HttpHeaders.AUTHORIZATION, bearer(uno.token()))).andExpect(status().isForbidden());
        JsonNode lista = json.readTree(mvc.perform(get("/api/v1/ventanilla/personas").param("buscar", "ana prueba")
                .header(HttpHeaders.AUTHORIZATION, bearer(presidente()))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(lista.size()).isPositive();
        assertThat(lista.get(0).has("identificacion")).isTrue();
        // Tesorería tiene el permiso.
        assertThat(jdbc.queryForObject("""
                select count(*) from cargo_permisos cp join cargos c on c.id = cp.cargo_id join permisos p on p.id = cp.permiso_id
                where c.codigo = 'TESORERIA' and p.codigo = 'GESTIONAR_CUENTAS'
                """, Long.class)).isEqualTo(1L);
    }

    @Test
    void muestraEnQueSeVaElPagoAntesDeCobrarYCobraLoMismo() throws Exception {
        Persona p = persona();
        long credito = creditoAprobado(p);
        long pagosAntes = jdbc.queryForObject("select count(*) from pagos_credito where credito_id = ?", Long.class, credito);
        BigDecimal primera = ficha(p).get("opciones").get("creditos").get(0).get("proximaLetra").decimalValue();
        BigDecimal importe = primera.add(new BigDecimal("5"));

        JsonNode antes = json.readTree(desglose(p, credito, importe.toPlainString()).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(antes.size()).isEqualTo(2);
        assertThat(antes.get(0).get("letra").asInt()).isEqualTo(1);
        assertThat(antes.get(0).get("capital").decimalValue()).isEqualByComparingTo("100");
        assertThat(antes.get(0).get("ahorroLetras").decimalValue()).isPositive();
        // Lo que sobra de la letra adelanta el capital de la siguiente.
        assertThat(antes.get(1).get("letra").asInt()).isEqualTo(2);
        assertThat(antes.get(1).get("capital").decimalValue()).isEqualByComparingTo("5");
        // Solo se consultó: no se cobró nada.
        assertThat(jdbc.queryForObject("select count(*) from pagos_credito where credito_id = ?", Long.class, credito)).isEqualTo(pagosAntes);

        JsonNode cobro = json.readTree(cobrar(p, List.of(
                Map.of("usuarioId", p.usuario(), "tipo", "CUENTA", "importe", 10),
                Map.of("usuarioId", p.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", importe)),
                "EFECTIVO", null, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(cobro.get("repartos").get(0).get("partes").size()).isZero();
        assertPartesIguales(cobro.get("repartos").get(1).get("partes"), antes);

        // Con el saldo de la cuenta también se ve lo aplicado.
        JsonNode conSaldo = json.readTree(cobrar(p, List.of(
                Map.of("usuarioId", p.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito, "importe", 10)),
                "CUENTA", null, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertThat(conSaldo.get("repartos").get(0).get("partes").get(0).get("capital").decimalValue()).isEqualByComparingTo("10");

        desglose(p, credito, "100000").andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("PAGO_EXCEDIDO"));
        desglose(p, credito, "0").andExpect(status().isBadRequest());
        desglose(persona(), credito, "10").andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/ventanilla/personas/" + p.usuario() + "/creditos/" + credito + "/desglose").param("importe", "10")
                .header(HttpHeaders.AUTHORIZATION, bearer(p.token()))).andExpect(status().isForbidden());
    }

    /** El emergente de cliente dura hasta 3 meses y cada uno cobra su interés, aunque ya se pagara el anterior. */
    @Test
    void elEmergenteDeClienteCobraElInteresDeCadaMesHastaTres() throws Exception {
        Persona p = persona();
        String r = mvc.perform(post("/api/v1/creditos/emergentes/solicitudes").header("Idempotency-Key", UUID.randomUUID().toString())
                        .header(HttpHeaders.AUTHORIZATION, bearer(p.token())).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"importe\":100.00}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(r).get("id").asLong();
        mvc.perform(post("/api/v1/admin/creditos/" + id + "/aprobar").header(HttpHeaders.AUTHORIZATION, bearer(presidente())))
                .andExpect(status().isNoContent());
        cobrarCredito(p, id, "3.75");
        // El primer mes no terminó: no se ofrece otro ni se admite.
        assertThat(opcionCredito(p).get("mesSiguiente").isNull()).isTrue();
        agregarMes(p, id, 2, presidente()).andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("MES_NO_DISPONIBLE"));

        // Va por el tercer mes: recibió el dinero hace dos meses y unos días.
        java.time.LocalDate inicio = java.time.LocalDate.now(java.time.ZoneId.of("America/Guayaquil")).minusMonths(2).minusDays(5);
        jdbc.update("update creditos set fecha_inicio = ? where id = ?", inicio, id);
        jdbc.update("update cuotas_credito set vencimiento = ? where credito_id = ?", inicio.plusMonths(1), id);
        assertThat(opcionCredito(p).get("mesSiguiente").asInt()).isEqualTo(2);
        assertThat(opcionCredito(p).get("cargoMes").decimalValue()).isEqualByComparingTo("3.75");

        agregarMes(p, id, 2, p.token()).andExpect(status().isForbidden());
        agregarMes(persona(), id, 2, presidente()).andExpect(status().isNotFound());
        agregarMes(p, id, 3, presidente()).andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("MES_INVALIDO"));
        agregarMes(p, id, 2, presidente()).andExpect(status().isNoContent());
        // Repetirlo no agrega otro mes.
        agregarMes(p, id, 2, presidente()).andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("MES_INVALIDO"));
        JsonNode partes = cobrarCredito(p, id, "3.75");
        assertThat(partes.get("interes").decimalValue()).isEqualByComparingTo("3.50");
        assertThat(partes.get("desgravamen").decimalValue()).isEqualByComparingTo("0.25");
        assertThat(partes.get("capital").decimalValue()).isEqualByComparingTo("0");

        // El tercero se cobra sobre lo que aún debe: abonó 40 y quedan 60.
        cobrarCredito(p, id, "40");
        agregarMes(p, id, 3, presidente()).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select vencimiento from cuotas_credito where credito_id = ?", java.time.LocalDate.class, id))
                .isEqualTo(inicio.plusMonths(3));
        // 60 + 2,10 + 0,15; aún no vence, así que no hay mora.
        assertThat(opcionCredito(p).get("totalPendiente").decimalValue()).isEqualByComparingTo("62.25");
        assertThat(cargosEnCartera(id)).isEqualByComparingTo("2.25");

        // No hay cuarto mes, aunque también haya vencido.
        jdbc.update("update cuotas_credito set vencimiento = ? where credito_id = ?", inicio, id);
        assertThat(opcionCredito(p).get("mesSiguiente").isNull()).isTrue();
        agregarMes(p, id, 4, presidente()).andExpect(status().isBadRequest());
        jdbc.update("update cuotas_credito set vencimiento = ? where credito_id = ?", inicio.plusMonths(3), id);

        cobrarCredito(p, id, "62.25");
        assertThat(jdbc.queryForObject("select estado from creditos where id = ?", String.class, id)).isEqualTo("FINALIZADO");
    }

    /** El cliente elige los meses al pedirlo: interés cada mes y, en el último, interés y capital. */
    @Test
    void elEmergenteDeTresMesesCobraInteresCadaMesYElCapitalEnElUltimo() throws Exception {
        Persona p = persona();
        pedirEmergente(p, 0).andExpect(status().isBadRequest());
        pedirEmergente(p, 4).andExpect(status().isBadRequest());
        long id = emergenteAprobado(p, 3);
        assertThat(jdbc.queryForList("select total from cuotas_credito where credito_id = ? order by numero", BigDecimal.class, id))
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("3.75"), new BigDecimal("3.75"), new BigDecimal("103.75"));
        // Si pagara todo hoy, solo debería el primer mes.
        assertThat(opcionCredito(p).get("totalPendiente").decimalValue()).isEqualByComparingTo("103.75");
        assertThat(cobrarCredito(p, id, "3.75").get("capital").decimalValue()).isEqualByComparingTo("0");
        // Al día: no se propone cobrar un mes que no empieza ni se agregan más.
        assertThat(opcionCredito(p).get("proximaLetra").isNull()).isTrue();
        assertThat(opcionCredito(p).get("totalPendiente").decimalValue()).isEqualByComparingTo("100");

        java.time.LocalDate hoy = java.time.LocalDate.now(java.time.ZoneId.of("America/Guayaquil"));
        empezo(id, hoy.minusMonths(1).minusDays(5));
        assertThat(opcionCredito(p).get("proximaLetra").decimalValue()).isEqualByComparingTo("3.75");
        assertThat(cobrarCredito(p, id, "3.75").get("interes").decimalValue()).isEqualByComparingTo("3.50");

        empezo(id, hoy.minusMonths(2).minusDays(5));
        assertThat(opcionCredito(p).get("mesSiguiente").isNull()).isTrue();
        assertThat(opcionCredito(p).get("proximaLetra").decimalValue()).isEqualByComparingTo("103.75");
        cobrarCredito(p, id, "103.75");
        assertThat(estado(id)).isEqualTo("FINALIZADO");
        assertThat(interesCobrado(id)).isEqualByComparingTo("10.50");
    }

    /** Pagar todo en el segundo mes evita el interés del tercero. */
    @Test
    void elEmergentePagadoEnteroEnElSegundoMesNoCobraElTercero() throws Exception {
        Persona p = persona();
        long id = emergenteAprobado(p, 3);
        cobrarCredito(p, id, "3.75");
        empezo(id, java.time.LocalDate.now(java.time.ZoneId.of("America/Guayaquil")).minusMonths(1).minusDays(5));
        assertThat(cargosEnCartera(id)).isEqualByComparingTo("3.75");

        // Paga 43,75: el interés del mes y 40 de capital. El tercer mes baja a los cargos de 60.
        cobrarCredito(p, id, "43.75");
        assertThat(jdbc.queryForObject("select interes + fondo_desgravamen from cuotas_credito where credito_id = ? and numero = 3",
                BigDecimal.class, id)).isEqualByComparingTo("2.25");
        assertThat(opcionCredito(p).get("totalPendiente").decimalValue()).isEqualByComparingTo("60");

        cobrarCredito(p, id, "60");
        assertThat(estado(id)).isEqualTo("FINALIZADO");
        assertThat(interesCobrado(id)).isEqualByComparingTo("7.00");
        assertThat(jdbc.queryForObject("select count(*) from cuotas_credito where credito_id = ? and (pagada_en is null or total <> "
                + "capital_pagado + interes_pagado + desgravamen_pagado)", Long.class, id)).isZero();
    }

    /** Sin pagar nada, se deben los meses empezados, cada uno con su mora, y el pago cubre el más antiguo primero. */
    @Test
    void elEmergenteAtrasadoDebeCadaMesEmpezadoConSuMora() throws Exception {
        Persona p = persona();
        long id = emergenteAprobado(p, 2);
        jdbc.update("update creditos set tasa_mora = 0.20 where id = ?", id);
        empezo(id, java.time.LocalDate.now(java.time.ZoneId.of("America/Guayaquil")).minusMonths(1).minusDays(5));
        BigDecimal total = opcionCredito(p).get("totalPendiente").decimalValue();
        BigDecimal primera = opcionCredito(p).get("proximaLetra").decimalValue();
        assertThat(primera).isGreaterThan(new BigDecimal("3.75"));
        assertThat(total).isEqualByComparingTo(primera.add(new BigDecimal("103.75")));
        cobrarCredito(p, id, total.toPlainString());
        assertThat(estado(id)).isEqualTo("FINALIZADO");
    }

    // --- Apoyo

    private ResultActions pedirEmergente(Persona p, int meses) throws Exception {
        return mvc.perform(post("/api/v1/creditos/emergentes/solicitudes").header("Idempotency-Key", UUID.randomUUID().toString())
                .header(HttpHeaders.AUTHORIZATION, bearer(p.token())).contentType(MediaType.APPLICATION_JSON)
                .content("{\"importe\":100.00,\"meses\":" + meses + "}"));
    }

    private long emergenteAprobado(Persona p, int meses) throws Exception {
        long id = json.readTree(pedirEmergente(p, meses).andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
                .get("id").asLong();
        mvc.perform(post("/api/v1/admin/creditos/" + id + "/aprobar").header(HttpHeaders.AUTHORIZATION, bearer(presidente())))
                .andExpect(status().isNoContent());
        return id;
    }

    /** Como si hubiera recibido el dinero ese día. */
    private void empezo(long credito, java.time.LocalDate inicio) {
        jdbc.update("update creditos set fecha_inicio = ? where id = ?", inicio, credito);
        for (int mes = 1; mes <= 3; mes++) {
            jdbc.update("update cuotas_credito set vencimiento = ? where credito_id = ? and numero = ?", inicio.plusMonths(mes), credito, mes);
        }
    }

    private String estado(long credito) {
        return jdbc.queryForObject("select estado from creditos where id = ?", String.class, credito);
    }

    private BigDecimal interesCobrado(long credito) {
        return jdbc.queryForObject("select sum(d.importe) from detalles_pago d join pagos_credito p on p.id = d.pago_id "
                + "where p.credito_id = ? and d.concepto = 'INTERES'", BigDecimal.class, credito);
    }

    private ResultActions agregarMes(Persona p, long credito, int mes, String token) throws Exception {
        return mvc.perform(post("/api/v1/ventanilla/personas/" + p.usuario() + "/creditos/" + credito + "/meses")
                .header(HttpHeaders.AUTHORIZATION, bearer(token)).contentType(MediaType.APPLICATION_JSON).content("{\"mes\":" + mes + "}"));
    }

    private JsonNode opcionCredito(Persona p) throws Exception {
        return ficha(p).get("opciones").get("creditos").get(0);
    }

    /** Cobra en efectivo y devuelve en qué se fue el pago. */
    private JsonNode cobrarCredito(Persona p, long credito, String importe) throws Exception {
        return json.readTree(cobrar(p, List.of(Map.of("usuarioId", p.usuario(), "tipo", "CUOTA_CREDITO", "referenciaId", credito,
                "importe", new BigDecimal(importe))), "EFECTIVO", null, null, UUID.randomUUID().toString(), false)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString())
                .get("repartos").get(0).get("partes").get(0);
    }

    private BigDecimal cargosEnCartera(long credito) throws Exception {
        Persona socio = persona();
        hacerSocio(socio);
        JsonNode cartera = json.readTree(mvc.perform(get("/api/v1/socios/general/cartera")
                .header(HttpHeaders.AUTHORIZATION, bearer(login(socio.correo(), "Clave-Segura-1"))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        for (JsonNode persona : cartera) {
            for (JsonNode c : persona.get("creditos")) {
                if (c.get("id").asLong() == credito) {
                    return c.get("cargosPorPagar").decimalValue();
                }
            }
        }
        throw new AssertionError("El crédito no está en la cartera");
    }

    private ResultActions desglose(Persona p, long credito, String importe) throws Exception {
        return mvc.perform(get("/api/v1/ventanilla/personas/" + p.usuario() + "/creditos/" + credito + "/desglose")
                .param("importe", importe).header(HttpHeaders.AUTHORIZATION, bearer(presidente())));
    }

    private static void assertPartesIguales(JsonNode aplicado, JsonNode previsto) {
        assertThat(aplicado.size()).isEqualTo(previsto.size());
        for (int i = 0; i < previsto.size(); i++) {
            for (String campo : List.of("letra", "capital", "interes", "desgravamen", "ahorroLetras", "mora")) {
                assertThat(aplicado.get(i).get(campo).decimalValue()).as(campo).isEqualByComparingTo(previsto.get(i).get(campo).decimalValue());
            }
        }
    }

    private ResultActions cobrar(Persona pagador, List<Map<String, Object>> destinos, String origen, Long ahorroId,
            String referencia, String clave, boolean conComprobante) throws Exception {
        Map<String, Object> cuerpo = new HashMap<>(Map.of("pagadorId", pagador.usuario(), "destinos", destinos, "origen", origen));
        if (ahorroId != null) {
            cuerpo.put("ahorroId", ahorroId);
        }
        if (referencia != null) {
            cuerpo.put("referencia", referencia);
        }
        MockMultipartHttpServletRequestBuilder req = multipart("/api/v1/ventanilla/cobros")
                .file(new MockMultipartFile("datos", "", MediaType.APPLICATION_JSON_VALUE, json.writeValueAsBytes(cuerpo)));
        if (conComprobante) {
            req.file(new MockMultipartFile("archivos", "recibo.pdf", "application/pdf", PDF));
        }
        return mvc.perform(req.header(HttpHeaders.AUTHORIZATION, bearer(presidente())).header("Idempotency-Key", clave));
    }

    private ResultActions pagarConSaldo(Persona p, List<Map<String, Object>> destinos, String origen, Long ahorroId, String clave)
            throws Exception {
        Map<String, Object> cuerpo = new HashMap<>(Map.of("destinos", destinos, "origen", origen));
        if (ahorroId != null) {
            cuerpo.put("ahorroId", ahorroId);
        }
        return mvc.perform(post("/api/v1/pagos/con-saldo").header(HttpHeaders.AUTHORIZATION, bearer(p.token()))
                .header("Idempotency-Key", clave).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(cuerpo)));
    }

    private ResultActions retirarDesdeAhorro(Persona p, long ahorro, String cuerpo, String clave) throws Exception {
        return mvc.perform(post("/api/v1/ahorros/" + ahorro + "/retiros-dinero").header(HttpHeaders.AUTHORIZATION, bearer(p.token()))
                .header("Idempotency-Key", clave).contentType(MediaType.APPLICATION_JSON).content(cuerpo));
    }

    private ResultActions retirar(Persona p, String origen, Long ahorroId, int importe, String medio, String clave) throws Exception {
        Map<String, Object> cuerpo = new HashMap<>(Map.of("usuarioId", p.usuario(), "origen", origen, "importe", importe, "medio", medio));
        if (ahorroId != null) {
            cuerpo.put("ahorroId", ahorroId);
        }
        return mvc.perform(post("/api/v1/ventanilla/retiros").header(HttpHeaders.AUTHORIZATION, bearer(presidente()))
                .header("Idempotency-Key", clave).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsBytes(cuerpo)));
    }

    private ResultActions abrirAhorro(Persona p, String token, String cuerpo, String clave) throws Exception {
        return mvc.perform(post("/api/v1/ventanilla/personas/" + p.usuario() + "/ahorros").header(HttpHeaders.AUTHORIZATION, bearer(token))
                .header("Idempotency-Key", clave).contentType(MediaType.APPLICATION_JSON).content(cuerpo));
    }

    private JsonNode ficha(Persona p) throws Exception {
        return json.readTree(mvc.perform(get("/api/v1/ventanilla/personas/" + p.usuario())
                .header(HttpHeaders.AUTHORIZATION, bearer(presidente()))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private BigDecimal pagadoPrimeraLetra(Persona p, long credito) throws Exception {
        return json.readTree(mvc.perform(get("/api/v1/creditos/" + credito).header(HttpHeaders.AUTHORIZATION, bearer(p.token())))
                .andReturn().getResponse().getContentAsString()).get("cuotas").get(0).get("pagado").decimalValue();
    }

    private long creditoAprobado(Persona p) throws Exception {
        String r = mvc.perform(post("/api/v1/creditos/letras/solicitudes").header("Idempotency-Key", UUID.randomUUID().toString())
                        .header(HttpHeaders.AUTHORIZATION, bearer(p.token())).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"modalidad\":\"NORMAL\",\"importe\":300.00,\"plazoMeses\":3,\"origenEncaje\":\"CREDITO\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(r).get("id").asLong();
        mvc.perform(post("/api/v1/admin/creditos/" + id + "/aprobar").header(HttpHeaders.AUTHORIZATION, bearer(presidente())))
                .andExpect(status().isNoContent());
        return id;
    }

    private long crearAhorro(Persona p) throws Exception {
        String r = mvc.perform(post("/api/v1/ahorros/normales").header("Idempotency-Key", UUID.randomUUID().toString())
                        .header(HttpHeaders.AUTHORIZATION, bearer(p.token())).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"Para la casa\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(r).get("id").asLong();
    }

    private BigDecimal saldoAhorro(Persona p, long id) throws Exception {
        for (JsonNode a : json.readTree(mvc.perform(get("/api/v1/ahorros/me").header(HttpHeaders.AUTHORIZATION, bearer(p.token())))
                .andReturn().getResponse().getContentAsString())) {
            if (a.get("id").asLong() == id) {
                return a.get("saldo").decimalValue();
            }
        }
        throw new AssertionError("Ahorro no encontrado");
    }

    private BigDecimal saldo(Persona p) throws Exception {
        return json.readTree(mvc.perform(get("/api/v1/cuentas-principales/me").header(HttpHeaders.AUTHORIZATION, bearer(p.token())))
                .andReturn().getResponse().getContentAsString()).get("saldoDisponible").decimalValue();
    }

    private BigDecimal saldoCaja() {
        return jdbc.queryForObject("""
                select coalesce(sum(case when m.sentido = 'ENTRADA' then m.importe else -m.importe end), 0)
                from movimientos_caja m join cajas c on c.id = m.caja_id where c.codigo = 'PRINCIPAL'
                """, BigDecimal.class);
    }

    private void hacerSocio(Persona p) throws Exception {
        mvc.perform(post("/api/v1/admin/usuarios/" + p.usuario() + "/socio").header(HttpHeaders.AUTHORIZATION, bearer(presidente())))
                .andExpect(status().isNoContent());
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private String login(String correo, String contrasena) throws Exception {
        String r = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"correo\":\"" + correo + "\",\"contrasena\":\"" + contrasena + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(r).get("accessToken").asText();
    }

    private String presidente() throws Exception {
        return login("presidente@janery.test", "Clave-Presidente-1");
    }

    /** Persona con perfil, datos de crédito y cuenta activa. */
    private Persona persona() throws Exception {
        String correo = "v-" + UUID.randomUUID().toString().substring(0, 12) + "@janery.test";
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"correo\":\"" + correo + "\",\"contrasena\":\"Clave-Segura-1\"}"))
                .andExpect(status().isCreated());
        String token = login(correo, "Clave-Segura-1");
        mvc.perform(post("/api/v1/personas/perfil").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nombres", "Ana", "apellidos", "Prueba",
                                "identificacion", String.valueOf(java.util.concurrent.ThreadLocalRandom.current().nextLong(1_000_000_000L, 10_000_000_000L)),
                                "telefono", "0990000000", "direccion", "Quito"))))
                .andExpect(status().isCreated());
        mvc.perform(put("/api/v1/personas/me/datos-credito").header(HttpHeaders.AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(DATOS_CREDITO)).andExpect(status().isOk());
        String r = mvc.perform(post("/api/v1/cuentas-principales/apertura").header(HttpHeaders.AUTHORIZATION, bearer(token))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"metodoPago\":\"EFECTIVO\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long cuenta = json.readTree(r).get("id").asLong();
        mvc.perform(post("/api/v1/admin/cuentas/" + cuenta + "/confirmar-apertura").header(HttpHeaders.AUTHORIZATION, bearer(presidente())))
                .andExpect(status().isOk());
        Long usuario = jdbc.queryForObject("select id from usuarios where correo = ?", Long.class, correo);
        return new Persona(token, cuenta, correo, usuario);
    }
}
