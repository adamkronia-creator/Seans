"""Локальная раздача собранного приложения для проверок Playwright."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve_dist(directory=Path(__file__).resolve().parents[1] / 'dist'):
    if not (Path(directory) / 'index.html').is_file():
        raise FileNotFoundError(f'Нет сборки в {directory}. Выполните npm run build.')
    handler = partial(StaticFiles, directory=str(directory))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()
