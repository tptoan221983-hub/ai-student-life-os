import http.server, functools, os, threading
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".woff2": "font/woff2"}
    def log_message(self, *a): pass
    def end_headers(self):
        # cùng chính sách như trang thật: chỉ tài nguyên của trang, data:, blob: và vài CDN
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; worker-src 'self' blob:")
        self.send_header("Cache-Control", "no-store"); super().end_headers()
PORT = int(os.environ.get("PORT", 8765)) # đặt cổng khác để chạy hai bộ cùng lúc
def serve(port=PORT, root=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app")):
    s = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(H, directory=root)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s
