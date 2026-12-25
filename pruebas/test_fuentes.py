"""Listados de ejemplo escritos para la prueba: ningún dato sale de estas fuentes a la web."""
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import actualizar as A  # noqa: E402
from agenda import fuentes as F, fusion as U, texto as T  # noqa: E402
from agenda.red import Fallo  # noqa: E402

HOY = date(2026, 12, 25)
# Recortes con la misma estructura que cada web y nombres inventados.
CLAMORES = """<div class="collection-item-blog w-dyn-item"><div class="date-component-b1">26</div><div class="date-component-c2 x">December</div><div class="date-component-d1">21:00</div>
<h1 class="heading-rich-text">Blues</h1><h1 class="heading-rich-text-2">Dsd 10€ + G.G</h1><h1 class="blog-heading">Los Ejemplos</h1><a href="/eventos/ejemplos">Más</a></div>
<div class="collection-item-blog w-dyn-item"><div class="date-component-b1">13</div><div class="date-component-c2">January</div><div class="date-component-d1">20:00</div><h1 class="heading-rich-text">Show/Comedia</h1><h1 class="blog-heading">Risas</h1></div>"""
HONKY = """<div class="item" data-id="25/12/2026"><h2><a href="https://clubhonky.com/programacion/a/">LOS DE MUESTRA</a></h2><div class="hora_concierto">00:30h</div></div>
<div class="item" data-id="26/12/2026"><h2><a href="https://clubhonky.com/programacion/b/">DÚO PRUEBA</a></h2><div class="hora_concierto">21:30h</div></div>"""
SIROCO = """<article class="sa-card sa-is-programado"><h3><a href="https://siroco.es/eventos/a/">Banda Uno</a></h3><time datetime="2026-12-25T21:00">VIE</time><p class="sa-card__meta">Club | Concierto</p></article>
<article class="sa-card"><h3><a href="https://siroco.es/eventos/b/">Sesión</a></h3><time datetime="2026-12-25T00:30">VIE</time><p class="sa-card__meta">Club | Clubbing</p></article>"""
FUN = "".join(f"""<div class="row agenda"><h2>26</h2><p>Sab</p><p>Dec</p><p>Trío Doble – {n} Pase <span>({h}h)</span></p><a href="https://www.funhousemusicbar.com/conciertos/{n}/">Ticket</a></div>""" for n, h in (("Primer", "20:00"), ("Segundo", "22:30")))
MOBY = """<div id="grupoconcierto"><a href="uno26diciembre2026.php" class="conciertotitulo"> UNO </a><div class="conciertopresenta">Tributo a Otro</div><div class="conciertofecha">SÁBADO 26 de DICIEMBRE. 20:30h.</div><span class="conciertoprecio">ANTICIPADA: Desde 15€. TAQUILLA: 20€.</span></div>
<div id="grupoconcierto"><a href="dos27diciembre2026.php" class="conciertotitulo">DOS</a><div class="conciertofecha">DOMINGO 27 de DICIEMBRE. 20:30h.</div><div class="agotadas">ENTRADAS AGOTADAS</div></div>
<div id="grupoconcierto"><a href="tres31diciembre2026.php" class="conciertotitulo">TRES DJ SET</a><div class="conciertofecha">JUEVES 31 de DICIEMBRE. Apertura de puertas: 01:00 A.M.</div></div>"""


def sacar(id_, html, base="https://s.example/"):
    return list(F.LECTORES[id_][0](html, base, HOY))


class Listados(unittest.TestCase):
    def test_clamores_descarta_comedia_y_lee_puertas(self):
        e = sacar("clamores", CLAMORES)
        self.assertEqual([(x["titulo"], x["fecha"], x["genero"], x["inicio"]["min"]) for x in e], [("Los Ejemplos", "2026-12-26", "Blues", 1260)])
        with mock.patch.object(F, "pedir", return_value="<main>21:00 Inicio de concierto 30 min después de apertura de puertas</main>"):
            F.clamores_ficha(e[0])
        self.assertEqual((e[0]["puertas"]["min"], e[0]["inicio"]["min"]), (1260, 1290))

    def test_madrugada_pertenece_a_la_noche_anunciada(self):
        c = [U.normalizar(x, "honky", F.FUENTES[5], "2026-12-25T10:00:00Z") for x in sacar("honky", HONKY)]
        self.assertEqual([(x["noche"], x["fecha"], x["inicio"]["min"]) for x in c], [("2026-12-25", "2026-12-26", 1470), ("2026-12-26", "2026-12-26", 1290)])

    def test_siroco_solo_conciertos_y_solo_apertura(self):
        e = sacar("siroco", SIROCO)
        self.assertEqual([(x["titulo"], x["puertas"]["min"], x["inicio"]) for x in e], [("Banda Uno", 1260, None)])

    def test_dos_pases_la_misma_noche(self):
        c = U.deduplicar([U.normalizar(x, "funhouse", F.FUENTES[4], "2026-12-25T10:00:00Z") for x in sacar("funhouse", FUN)])
        self.assertEqual([x["inicio"]["min"] for x in c], [1200, 1350])
        self.assertEqual(len({x["id"] for x in c}), 2)

    def test_moby_precio_agotado_y_sesion(self):
        e = sacar("moby", MOBY)
        self.assertEqual([(x["titulo"], x["fecha"], x["precio"], x["genero"], x["disponibilidad"]) for x in e],
                         [("UNO", "2026-12-26", "anticipada desde 15 € · taquilla 20 €", "Tributo", None), ("DOS", "2026-12-27", None, None, "agotado")])

    def test_html_cambiado_no_vacia_la_agenda(self):
        for i in ("sol", "clamores", "libertad", "funhouse", "honky", "siroco", "moby", "arena", "wurlitzer", "barracudas", "cadavra"):
            with self.assertRaises(Fallo, msg=i):
                sacar(i, "<html><body><h1>Nueva web</h1></body></html>")

    def test_textos(self):
        self.assertEqual(T.leer_fecha("26 December", HOY), date(2026, 12, 26))
        self.assertEqual(T.sin_gritos("LOS EJEMPLOS DE LA SALA + R&B"), "Los Ejemplos de la Sala + R&B")
        self.assertEqual(T.sin_gritos("DAGA + Muestra"), "DAGA + Muestra")
        self.assertIsNone(T.leer_genero("Trío de Muestra", "Un texto largo que cita el jazz, luego mucho más tarde el punk y al final de todo el metal como influencias del grupo."))
        self.assertEqual(T.leer_genero("Trío de Muestra (Soul Rock)"), "Soul y funk")

    def test_municipal_solo_conciertos(self):
        g = [{"title": "Recital de piano", "event-location": "Biblioteca Musical Víctor Espinós", "dtstart": "2027-01-14 00:00:00.0", "dtend": "2027-01-14 23:59:00.0", "time": "19:00", "free": 1, "link": "http://www.madrid.es/x"},
             {"title": "Taller de guitarra", "event-location": "Biblioteca Musical Víctor Espinós", "dtstart": "2027-01-14 00:00:00.0", "time": "18:00"},
             {"title": "Concierto de jazz", "event-location": "Centro Cultural Buenavista", "dtstart": "2027-01-04 00:00:00.0", "dtend": "2027-01-18 23:59:00.0", "time": "20:00", "recurrence": {"days": "MO"}, "excluded-days": "11/1/2027"},
             {"title": "Concierto", "event-location": "Otro centro", "dtstart": "2027-01-04 00:00:00.0"}]
        with mock.patch.object(F, "pedir_json", return_value={"@graph": g}):
            r = F.municipal({}, HOY)
        self.assertEqual([(s, e["fecha"], e["inicio"]["min"]) for s, e in r], [("espinos", "2027-01-14", 1140), ("buenavista", "2027-01-04", 1200), ("buenavista", "2027-01-18", 1200)])
        self.assertIsNone(r[0][1]["fin"])

    def test_fuente_caida_conserva_y_marca(self):
        fu = F.FUENTES[4]
        with mock.patch.object(F, "leer", return_value=[("funhouse", x) for x in sacar("funhouse", FUN)]):
            buenos, inf = A.una(fu, [], HOY)
        self.assertTrue(inf["ok"])
        sello = buenos[0]["comprobado"]
        with mock.patch.object(F, "leer", side_effect=Fallo("HTTP 503")):
            viejos, inf = A.una(fu, buenos, HOY)
        self.assertEqual((len(viejos), viejos[0]["comprobado"], viejos[0]["revisar"], inf["ok"]), (2, sello, True, False))
        with mock.patch.object(F, "leer", return_value=[]):
            self.assertEqual(A.una(fu, [dict(b, noche=f"2027-01-{i:02d}") for i in range(1, 6) for b in buenos[:1]], HOY)[1]["ok"], False)


class Recorridos(unittest.TestCase):
    def test_paseo_por_calles_no_en_linea_recta(self):
        from calles import Calles
        # Manzana de 100 m: el destino está enfrente, pero hay que rodear.
        c = Calles({"q": 1, "puntos": [0, 0, 100, 0, 100, 100, 0, 100], "aristas": [[0, 1, 100], [1, 2, 100], [2, 3, 100]]})
        antes = [list(x) for x in c.ady]
        r = c.rutas((0, 1), {"b": (0, 99)})
        self.assertAlmostEqual(r["b"]["metros"], 302, delta=2)
        self.assertEqual(antes, c.ady)
        self.assertAlmostEqual(c.rutas((20, 0), {"b": (60, 0)})["b"]["metros"], 40, delta=1)


if __name__ == "__main__":
    unittest.main()
