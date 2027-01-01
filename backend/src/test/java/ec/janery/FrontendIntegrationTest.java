package ec.janery;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** El frontend publicado en el mismo dominio que la API (FrontendConfig), con un index.html de prueba. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(EsqueletoIntegrationTest.EsquemaLimpio.class)
class FrontendIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void sirveLaAplicacionSinIniciarSesionEnCualquierRutaDeAngular() throws Exception {
        mvc.perform(get("/index.html")).andExpect(status().isOk())
                .andExpect(content().string(containsString("frontend-de-prueba")));
        mvc.perform(get("/creditos")).andExpect(status().isOk())
                .andExpect(content().string(containsString("frontend-de-prueba")));
        mvc.perform(get("/admin/usuarios")).andExpect(status().isOk())
                .andExpect(content().string(containsString("frontend-de-prueba")));
    }

    @Test
    void laApiSigueProtegidaYLosArchivosQueFaltanDan404() throws Exception {
        mvc.perform(get("/api/v1/cuentas")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/no-existe")).andExpect(status().isUnauthorized());
        mvc.perform(get("/main-NOEXISTE.js")).andExpect(status().isNotFound());
    }

    @Test
    void losArchivosConHuellaSeGuardanUnAnioYSeSirvenYaComprimidos() throws Exception {
        mvc.perform(get("/chunk-PRUEBA01.js")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "max-age=31536000, public, immutable"))
                .andExpect(header().doesNotExist("Content-Encoding"))
                .andExpect(content().string(containsString("archivo-de-prueba")));
        mvc.perform(get("/chunk-PRUEBA01.js").header("Accept-Encoding", "gzip")).andExpect(status().isOk())
                .andExpect(header().string("Content-Encoding", "gzip"))
                .andExpect(header().string("Content-Type", containsString("javascript")))
                .andExpect(content().string("copia-comprimida-de-prueba"));
    }

    @Test
    void laPaginaYUnArchivoQueFaltaNoSeGuardanYLasImagenesSeRevalidan() throws Exception {
        mvc.perform(get("/creditos")).andExpect(header().string("Cache-Control", "no-store"));
        mvc.perform(get("/index.html")).andExpect(header().string("Cache-Control", "no-store"));
        mvc.perform(get("/imagen-prueba.png")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-cache"));
        mvc.perform(get("/chunk-NOEXISTE.js")).andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void elEstadoPublicoRespondeSinBaseDeDatos() throws Exception {
        mvc.perform(get("/api/v1/public/estado")).andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("disponible"));
    }
}
