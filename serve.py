#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""GymLog 40+ — локальный запуск MVP.
Запуск:  python serve.py            (порт 8080)
         python serve.py --port 8090
Открыть: http://127.0.0.1:8080

Сервер отдаёт статику из папки app/ без кэширования HTML/JS, чтобы правки
подхватывались сразу. Бэкенда нет: все данные хранятся в браузере (SQLite в WASM).
"""
import argparse
import functools
import http.server
import os
import socketserver
import sys
import webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, 'app')


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Service-Worker-Allowed', '/')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stdout.write('%s - %s\n' % (self.address_string(), fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    ap = argparse.ArgumentParser(description='GymLog 40+ локальный сервер')
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--open', action='store_true', help='открыть браузер')
    args = ap.parse_args()
    if not os.path.isdir(APP):
        sys.exit('Нет папки app/ рядом со serve.py')
    handler = functools.partial(Handler, directory=APP)
    with Server(('127.0.0.1', args.port), handler) as httpd:
        url = 'http://127.0.0.1:%d/' % args.port
        print('GymLog 40+ запущен: %s' % url)
        print('Данные хранятся в браузере (SQLite/IndexedDB). Ctrl+C — остановить.')
        if args.open:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print('\nОстановлено.')


if __name__ == '__main__':
    main()
