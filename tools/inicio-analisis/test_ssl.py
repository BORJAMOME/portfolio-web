"""Descarga desde www.ine.es: el servidor envía solo su certificado, sin el intermedio de la FNMT.

python tools/inicio-analisis/test_ssl.py

Sin red: genera con `openssl` una raíz, un intermedio y una hoja, y sirve la hoja SOLA por TLS en localhost, como hace
www.ine.es. Con el almacén de confianza limitado a la raíz (el sistema), la verificación falla igual que en el runner de
GitHub; con el intermedio añadido por download.ssl_context, funciona.
"""
import http.server
import shutil
import ssl
import subprocess
import tempfile
import threading
import unittest
import sys
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

# Sin truststore: el runner de GitHub no lo instala y es el camino en el que falla la descarga. Con truststore la verificación
# la hace el sistema operativo, que descarga el intermedio por su cuenta, y estas pruebas no tendrían sentido.
sys.modules['truststore'] = None
import download

FNMT = download.EXTRA_CA['www.ine.es']
# SHA-256 del intermedio publicado por la FNMT en http://www.cert.fnmt.es/certs/ACCOMP.crt (URL AIA del certificado de www.ine.es).
FNMT_SHA256 = 'F0:38:42:1F:07:F2:0D:63:A2:0D:36:91:E5:A1:78:AB:84:59:EB:E5:70:C1:64:7B:76:90:55:4E:F2:38:76:AB'


def serve(certfile, keyfile):
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'hola')

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(('127.0.0.1', 0), Handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(certfile, keyfile)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def openssl(*args, cwd):
    subprocess.run(['openssl', *args], cwd=cwd, check=True, capture_output=True)


@unittest.skipUnless(shutil.which('openssl'), 'hace falta la herramienta openssl')
class IntermedioQueFalta(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        d = cls.d = Path(cls.tmp.name)
        ec = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes']
        (d / 'ca.ext').write_text('basicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign\n')
        (d / 'leaf.ext').write_text('basicConstraints=CA:FALSE\nsubjectAltName=DNS:localhost\n')
        openssl('req', '-x509', *ec, '-keyout', 'root.key', '-out', 'root.pem', '-days', '2', '-subj', '/CN=Raiz de prueba',
                '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign', cwd=d)
        openssl('req', *ec, '-keyout', 'inter.key', '-out', 'inter.csr', '-subj', '/CN=Intermedio de prueba', cwd=d)
        openssl('x509', '-req', '-in', 'inter.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-CAcreateserial', '-out', 'inter.pem',
                '-days', '2', '-extfile', 'ca.ext', cwd=d)
        openssl('req', *ec, '-keyout', 'leaf.key', '-out', 'leaf.csr', '-subj', '/CN=localhost', cwd=d)
        openssl('x509', '-req', '-in', 'leaf.csr', '-CA', 'inter.pem', '-CAkey', 'inter.key', '-CAcreateserial', '-out', 'leaf.pem',
                '-days', '2', '-extfile', 'leaf.ext', cwd=d)

        # Un certificado sin relación con la raíz ni el intermedio: autofirmado para localhost.
        openssl('req', '-x509', *ec, '-keyout', 'otro.key', '-out', 'otro.pem', '-days', '2', '-subj', '/CN=localhost',
                '-addext', 'subjectAltName=DNS:localhost', cwd=d)
        # Solo la hoja, sin el intermedio (como www.ine.es), y el otro certificado.
        cls.servers = [serve(d / 'leaf.pem', d / 'leaf.key'), serve(d / 'otro.pem', d / 'otro.key')]
        cls.url, cls.url_otro = (f'https://localhost:{s.server_address[1]}/' for s in cls.servers)

    @classmethod
    def tearDownClass(cls):
        for server in cls.servers:
            server.shutdown()
            server.server_close()
        cls.tmp.cleanup()

    def get(self, context, url=None):
        # Sin proxy: el entorno puede tener HTTPS_PROXY y localhost no debe pasar por él.
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=context))
        with opener.open(url or self.url, timeout=20) as response:
            return response.read()

    def test_sin_el_intermedio_falla_como_en_el_runner(self):
        context = ssl.create_default_context(cafile=str(self.d / 'root.pem'))      # el almacén del sistema: solo la raíz
        with self.assertRaises(urllib.error.URLError) as error:
            self.get(context)
        self.assertIsInstance(error.exception.reason, ssl.SSLCertVerificationError)
        self.assertIn('unable to get local issuer certificate', str(error.exception.reason))

    def test_con_el_intermedio_descarga(self):
        with mock.patch.dict(download.EXTRA_CA, {'localhost': self.d / 'inter.pem'}):
            self.assertEqual(self.get(download.ssl_context(self.url, base_cafile=str(self.d / 'root.pem'))), b'hola')

    def test_el_intermedio_extra_no_debilita_la_verificacion(self):
        # Un certificado sin relación con la raíz ni con el intermedio sigue rechazándose.
        with mock.patch.dict(download.EXTRA_CA, {'localhost': self.d / 'inter.pem'}):
            context = download.ssl_context(self.url_otro, base_cafile=str(self.d / 'root.pem'))
        with self.assertRaises(urllib.error.URLError) as error:
            self.get(context, self.url_otro)
        self.assertIsInstance(error.exception.reason, ssl.SSLCertVerificationError)


class Configuracion(unittest.TestCase):
    def test_solo_www_ine_es_lleva_el_intermedio(self):
        self.assertIsNotNone(download.ssl_context('https://www.ine.es/jaxi/files/tpx/es/csv_bdsc/55377.csv'))
        for url in ('https://servicios.ine.es/wstempus/js/ES/DATOS_SERIE/TV1316?nult=400', 'https://ec.europa.eu/eurostat/x',
                    'https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip'):
            self.assertIsNone(download.ssl_context(url), url)

    @unittest.skipUnless(shutil.which('openssl'), 'hace falta la herramienta openssl')
    def test_el_certificado_del_repositorio_es_el_de_la_fnmt(self):
        out = subprocess.run(['openssl', 'x509', '-in', str(FNMT), '-noout', '-fingerprint', '-sha256', '-subject', '-issuer', '-ext', 'basicConstraints'],
                             check=True, capture_output=True, text=True).stdout
        self.assertIn(f'sha256 Fingerprint={FNMT_SHA256}', out)
        self.assertIn('FNMT-RCM', out)
        self.assertIn('CA:TRUE', out)


if __name__ == '__main__':
    unittest.main()
