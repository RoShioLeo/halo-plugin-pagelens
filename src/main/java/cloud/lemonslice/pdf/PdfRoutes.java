package cloud.lemonslice.pdf;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;

@Component
public final class PdfRoutes {
    private static final String BASE = "/tools/pagelens";
    private static final Pattern PATH = Pattern.compile("(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+(?:[.][A-Za-z0-9_-]+)*");
    private static final Map<String, String> TYPES = Map.of(
        "html", "text/html", "css", "text/css", "js", "text/javascript",
        "mjs", "text/javascript", "svg", "image/svg+xml", "txt", "text/plain",
        "wasm", "application/wasm", "ttf", "font/ttf"
    );

    @Bean
    public RouterFunction<ServerResponse> pageLensRoutes() {
        return RouterFunctions.route()
            // Halo can strip the final slash before routing. Never redirect back to the same URL.
            .GET(BASE, req -> asset("index.html"))
            .GET(BASE + "/", req -> asset("index.html"))
            .GET(BASE + "/{*path}", req -> asset(req.pathVariable("path").replaceFirst("^/", "")))
            .build();
    }

    private Mono<ServerResponse> asset(String name) {
        if (!PATH.matcher(name).matches()) return ServerResponse.notFound().build();
        var resource = new ClassPathResource("pdf-web/" + name, PdfRoutes.class.getClassLoader());
        if (!resource.exists()) return ServerResponse.notFound().build();
        String extension = name.substring(name.lastIndexOf('.') + 1);
        String mime = name.contains("LICENSE") ? "text/plain" : TYPES.getOrDefault(extension, "application/octet-stream");
        var type = MediaType.parseMediaType(mime);
        if (mime.startsWith("text/")) type = new MediaType(type, StandardCharsets.UTF_8);
        var response = ServerResponse.ok().contentType(type).cacheControl(CacheControl.noCache())
            .header("X-Content-Type-Options", "nosniff");
        if (extension.equals("html")) {
            response.header("Content-Security-Policy",
                "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
                + "worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; "
                + "connect-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");
        }
        return response.body(BodyInserters.fromResource(resource));
    }
}
