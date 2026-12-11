package ec.janery.credito;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class DocumentoCreditoController {

    private final DocumentoCreditoService service;

    @PostMapping(path = "/creditos/{creditoId}/documentos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public List<DocumentoCreditoService.DocumentoVista> subir(@AuthenticationPrincipal Jwt jwt, @PathVariable Long creditoId,
            @RequestParam("archivos") List<MultipartFile> archivos) {
        return service.subir(Long.valueOf(jwt.getSubject()), creditoId, archivos);
    }

    @GetMapping("/creditos/{creditoId}/documentos")
    public List<DocumentoCreditoService.DocumentoVista> misDocumentos(@AuthenticationPrincipal Jwt jwt, @PathVariable Long creditoId) {
        return service.misDocumentos(Long.valueOf(jwt.getSubject()), creditoId);
    }

    @GetMapping("/creditos/{creditoId}/documentos/{documentoId}")
    public ResponseEntity<byte[]> miDocumento(@AuthenticationPrincipal Jwt jwt, @PathVariable Long creditoId, @PathVariable Long documentoId) {
        return pdf(service.miDocumento(Long.valueOf(jwt.getSubject()), creditoId, documentoId));
    }

    @DeleteMapping("/creditos/{creditoId}/documentos/{documentoId}")
    public List<DocumentoCreditoService.DocumentoVista> quitar(@AuthenticationPrincipal Jwt jwt, @PathVariable Long creditoId,
            @PathVariable Long documentoId) {
        return service.quitar(Long.valueOf(jwt.getSubject()), creditoId, documentoId);
    }

    @DeleteMapping("/admin/creditos/{creditoId}/documentos/{documentoId}")
    @PreAuthorize("hasAuthority('SCOPE_APROBAR_CREDITOS')")
    public List<DocumentoCreditoService.DocumentoVista> quitarPorPersonal(@AuthenticationPrincipal Jwt jwt, @PathVariable Long creditoId,
            @PathVariable Long documentoId) {
        return service.quitarPorPersonal(Long.valueOf(jwt.getSubject()), creditoId, documentoId);
    }

    @GetMapping("/admin/creditos/{creditoId}/documentos")
    @PreAuthorize("hasAuthority('SCOPE_APROBAR_CREDITOS')")
    public List<DocumentoCreditoService.DocumentoVista> listar(@PathVariable Long creditoId) {
        return service.listar(creditoId);
    }

    @GetMapping("/admin/creditos/{creditoId}/documentos/{documentoId}")
    @PreAuthorize("hasAuthority('SCOPE_APROBAR_CREDITOS')")
    public ResponseEntity<byte[]> descargar(@PathVariable Long creditoId, @PathVariable Long documentoId) {
        return pdf(service.descargar(creditoId, documentoId));
    }

    /**
     * Siempre como descarga: el navegador no debe abrir por su cuenta algo subido por otra persona. La aplicación lo pide con
     * su token y lo muestra en su visor como PDF, con el tipo fijado por ella.
     */
    private static ResponseEntity<byte[]> pdf(DocumentoCreditoService.Descarga d) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(d.nombre(), StandardCharsets.UTF_8).build().toString())
                .body(d.contenido());
    }
}
