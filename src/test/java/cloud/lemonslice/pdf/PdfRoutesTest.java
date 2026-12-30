package cloud.lemonslice.pdf;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.reactive.server.WebTestClient;

class PdfRoutesTest {
    private static final String BASE = "/tools/pagelens/";
    private final WebTestClient http = WebTestClient.bindToRouterFunction(new PdfRoutes().pageLensRoutes()).build();

    @Test void servesStaticToolOnly() {
        for (String path : new String[]{"/tools/pagelens", BASE}) {
            http.get().uri(path).exchange().expectStatus().isOk()
                .expectHeader().doesNotExist("Location")
                .expectHeader().exists("Content-Security-Policy")
                .expectBody(String.class).value(body -> {
                    org.junit.jupiter.api.Assertions.assertTrue(body.contains("页影 · PageLens"));
                    org.junit.jupiter.api.Assertions.assertTrue(body.contains("href=\"/\""));
                    for (String file : new String[]{"app.js","styles.css","appearance.js","logo.svg","licenses.txt"})
                        org.junit.jupiter.api.Assertions.assertTrue(body.contains(BASE+file));
                });
        }
        for(String path:new String[]{"app.js","vendor/pdf.mjs","vendor/pdf.worker.mjs","vendor/zip.js",
                "vendor/pdf-lib.mjs","workspace.js","queue.js","images.js","pdf-output.js"}){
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
