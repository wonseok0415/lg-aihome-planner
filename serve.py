# 개발용 서버(public/planner): 고친 파일이 브라우저 캐시에 남지 않도록 no-store 헤더를 붙여 내보낸다
# 실행: python3 serve.py (Windows: py serve.py 또는 start.bat)  →  http://localhost:5173
import functools
import http.server
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public", "planner")


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows는 레지스트리 설정에 따라 .js를 text/plain으로 내보내 모듈이 안 열릴 수 있어 직접 정한다
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
        ".svg": "image/svg+xml", ".css": "text/css", ".html": "text/html; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    handler = functools.partial(Handler, directory=ROOT)
    print("LG AI홈 플래너: http://localhost:5173  (끝내려면 Ctrl+C)")
    http.server.ThreadingHTTPServer(("127.0.0.1", 5173), handler).serve_forever()
