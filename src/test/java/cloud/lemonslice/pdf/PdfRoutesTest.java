package cloud.lemonslice.pdf;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.reactive.server.WebTestClient;

class PdfRoutesTest {
    private static final String BASE = "/tools/pagelens/";
    private final WebTestClient http = WebTestClient.bindToRouterFunction(new PdfRoutes().pageLensRoutes()).build();

    @Test void servesStaticToolOnly() {
        http.get().uri("/tools/pagelens").exchange().expectStatus().is3xxRedirection()
            .expectHeader().valueEquals("Location",BASE);
        http.get().uri(BASE).exchange().expectStatus().isOk()
            .expectHeader().exists("Content-Security-Policy")
            .expectBody(String.class).value(body -> org.junit.jupiter.api.Assertions.assertTrue(body.contains("页影 · PageLens")));
        for(String path:new String[]{"app.js","vendor/pdf.mjs","vendor/pdf.worker.mjs","vendor/zip.js"}){
            http.get().uri(BASE+path).exchange().expectStatus().isOk()
                .expectHeader().contentType("text/javascript;charset=UTF-8").returnResult(byte[].class);
        }
        http.get().uri(BASE+"vendor/wasm/openjpeg.wasm").exchange().expectStatus().isOk()
            .expectHeader().contentType("application/wasm").returnResult(byte[].class);
        for (String other : new String[]{"plugin.yaml","app.js.map","private","src/main/resources/plugin.yaml","other.json"}) {
            http.get().uri(BASE+other).exchange().expectStatus().isNotFound();
        }
        http.post().uri(BASE).exchange().expectStatus().isNotFound();
    }
}
