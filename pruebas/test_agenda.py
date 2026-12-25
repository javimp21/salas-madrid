"""python -m unittest pruebas/test_agenda.py"""
import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from agenda import extractores as X, fusion as F, texto as T  # noqa: E402
import serve  # noqa: E402

HOY = date(2026, 12, 25)
FU = {"id": "prueba", "nombre": "Prueba", "url": "https://ejemplo.es/agenda"}
SELLO = "2026-12-25T10:00:00Z"


class Texto(unittest.TestCase):
    def test_horas_con_significado(self):
        self.assertEqual(T.leer_horas("Apertura de puertas: 20:30h. Concierto: 21:30h"), {"puertas": 1230, "inicio": 1290})
        self.assertEqual(T.leer_horas("Puertas 20.00 h / Inicio 21 h"), {"puertas": 1200, "inicio": 1260})
        self.assertEqual(T.leer_horas("Viernes 8 de enero, 21:00h"), {"hora": 1260})
        self.assertEqual(T.leer_horas("Sin datos 2026"), {})

    def test_fechas(self):
        self.assertEqual(T.leer_fecha("Viernes 8 de enero", HOY), date(2027, 1, 8))
        self.assertEqual(T.leer_fecha("26 DIC", HOY), date(2026, 12, 26))
        self.assertEqual(T.leer_fecha("08/01/2027", HOY), date(2027, 1, 8))
        self.assertEqual(T.leer_fecha("Enero 9, 2027", HOY), date(2027, 1, 9))
        self.assertIsNone(T.leer_fecha("31 de febrero", HOY))
        self.assertEqual(T.leer_iso("2027-01-08T20:30:00+00:00"), (date(2027, 1, 8), 1290))
        self.assertEqual(T.leer_iso("2027-07-08T20:30:00Z"), (date(2027, 7, 8), 1350))
        self.assertEqual(T.leer_iso("2027-01-08"), (date(2027, 1, 8), None))

    def test_agotado_y_precio(self):
        self.assertTrue(T.agotado("SOLD OUT"))
        self.assertTrue(T.agotado("Entradas agotadas"))
        self.assertFalse(T.agotado("Casi agotado, quedan pocas"))
        self.assertFalse(T.agotado("Error 404"))
        self.assertEqual(T.leer_precio("Anticipada: 15€ / Taquilla: 18€"), "Anticipada: 15€")
        self.assertEqual(T.leer_precio("Entrada libre hasta completar aforo"), "Entrada libre")
        self.assertIsNone(T.leer_precio("Consulta la web"))


class Extraer(unittest.TestCase):
    def test_jsonld(self):
        d = {"@graph": [{"@type": ["MusicEvent"], "name": "Grupo &amp; Amigos", "startDate": "2027-01-08T21:00:00+01:00",
                         "endDate": "2027-01-08T23:59:00+01:00", "offers": {"price": "15", "url": "https://x.es/t"}}]}
        e, = X.jsonld(f'<script type="application/ld+json">{json.dumps(d)}</script>')
        self.assertEqual(e["titulo"], "Grupo & Amigos")
        c = F.normalizar(e, "sol", FU, SELLO)
        self.assertIsNone(c["fin"], "23:59 no es un final musical")
        self.assertEqual(c["precio"], "15 €")

    def test_puertas_no_son_inicio(self):
        e = X.evento("Banda", date(2027, 1, 8), inicio={"min": 1230, "tipo": "calendario"})
        X.completar_con_texto(e, "Apertura de puertas 20:30h")
        c = F.normalizar(e, "sol", FU, SELLO)
        self.assertEqual(c["puertas"]["min"], 1230)
        self.assertIsNone(c["inicio"])

    def test_ics(self):
        e, = X.ics("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20270108T200000Z\r\nDTEND:20270108T220000Z\r\nSUMMARY:Uno\\, dos\r\nEND:VEVENT")
        self.assertEqual((e["titulo"], e["inicio"]["min"]), ("Uno, dos", 1260))


class Fusion(unittest.TestCase):
    def c(self, titulo, fecha="2027-01-08", ini=1260, fuente="prueba", **k):
        e = X.evento(titulo, date.fromisoformat(fecha), inicio={"min": ini, "tipo": "publicada"} if ini is not None else None, **k)
        return F.normalizar(e, "sol", {**FU, "id": fuente}, SELLO)

    def test_madrugada_es_de_la_vispera(self):
        c = self.c("DJ", "2027-01-01", 30)
        self.assertEqual((c["noche"], c["inicio"]["min"]), ("2026-12-31", 1470))

    def test_duplicados_y_pases(self):
        l = F.deduplicar([self.c("La Banda del Sol"), self.c("Concierto: Banda del Sol", fuente="otra", ini=1275), self.c("La Banda del Sol", ini=1380)])
        self.assertEqual(len(l), 2)
        self.assertEqual(len(l[0]["fuentes"]), 2)
        self.assertEqual(l[0]["conflictos"][0]["campo"], "inicio")
        self.assertNotEqual(l[0]["id"], l[1]["id"])
        self.assertEqual(len(F.deduplicar([self.c("Ana"), self.c("Luis")])), 2)

    def test_fuente_caida(self):
        previos = F.deduplicar([self.c("Ana"), self.c("Vieja", "2026-12-01")])
        l = F.conservar(previos, "prueba", HOY)
        self.assertEqual([(c["titulo"], c["revisar"], c["comprobado"]) for c in l], [("Ana", True, SELLO)])
        self.assertTrue(F.sospechosa(0, 10))
        self.assertFalse(F.sospechosa(0, 2))

    def test_horizonte(self):
        l = [self.c(f"G{i}", (date(2026, 12, 26).toordinal() + i) and date.fromordinal(date(2026, 12, 26).toordinal() + i).isoformat()) for i in range(120)]
        self.assertEqual(len(F.recortar(l, HOY)), 90)
        self.assertEqual(len(F.recortar(l, HOY, tope={"sol": 10})), 10)


class Servidor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = serve.ThreadingHTTPServer(("127.0.0.1", 0), serve.Manejador)
        cls.s.detallado = False
        threading.Thread(target=cls.s.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.s.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()
        cls.s.server_close()

    def test_no_sale_de_web(self):
        for r in ("/../tools/serve.py", "/..%2f..%2ftools/serve.py", "/.cache/http", "/%2e%2e/README.md", "/js/", "/..%5ctools%5cserve.py", "/C:/Windows/win.ini"):
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(self.url + r)
            self.assertEqual(e.exception.code, 404, r)
            e.exception.close()

    def test_tipos_y_cache(self):
        with urllib.request.urlopen(self.url + "/js/dominio/tiempo.js") as r:
            self.assertIn("text/javascript", r.headers["Content-Type"])
            etag = r.headers["ETag"]
        with self.assertRaises(urllib.error.HTTPError) as e:
            urllib.request.urlopen(urllib.request.Request(self.url + "/js/dominio/tiempo.js", headers={"If-None-Match": etag}))
        self.assertEqual(e.exception.code, 304)


if __name__ == "__main__":
    unittest.main()
