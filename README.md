# Desvelo Madrid

Quién toca esta noche en Madrid, cómo es la sala y hasta qué hora puedes quedarte para coger el último metro.
Web estática: HTML, CSS y JavaScript sin dependencias. Los datos se preparan con Python, sin claves ni cuentas.

## Arrancar en Windows

Hace falta Python 3.11 o posterior y un navegador con WebGL 2 (Chrome, Edge, Firefox o Safari actuales).

```powershell
py -3 -X utf8 tools/serve.py --static
```

Abre <http://127.0.0.1:4173/>. Con `--static` se usan los datos ya preparados. Sin esa opción, el servidor renueva
además la agenda y el Metro en segundo plano mientras está abierto:

```powershell
py -3 -X utf8 tools/serve.py
```

| Qué | Cada cuánto |
|---|---|
| Agenda de las salas | una vez al día |
| Conciertos de esa noche | cada 8 horas |
| Red y avisos de Metro | una vez por semana |

El servidor solo entrega lo que hay dentro de `web/`. Para publicarla basta con subir esa carpeta a cualquier
alojamiento estático y ejecutar `tools/actualizar.py` a diario.

## Enlaces directos

`/?vista=lista` · `/?sala=riviera` · `/?sala=sol&dentro=1` · `/?sala=wizink` · `/?concierto=<id>` ·
`/?sala=arena&dentro=1&zona=berro` (también `goya-alta`, `escenario` y el resto de accesos)

## Renovar los datos a mano

```powershell
py -3 -X utf8 tools/actualizar.py
py -3 -X utf8 tools/actualizar.py --solo sol,riviera
py -3 -X utf8 tools/metro.py
py -3 -X utf8 tools/fotos.py
```

- **Agenda.** Un lector por sala en `tools/agenda/fuentes.py`. Si una web cae o cambia de formato se conserva la última
  lectura con su fecha y se marca «Revisar»; nunca se vacía la agenda. Se respetan `robots.txt`, las pausas y la caché.
- **Fotos.** Solo entran las de `tools/datos/fotos.json`, con autor, año, licencia y enlace. `tools/fotos.py` comprueba
  la licencia en Wikimedia Commons antes de descargarlas. Sin foto se usa un grabado propio.
- **Metro.** Bocas, trazado y estaciones salen de los servicios del CRTM. Dos archivos se mantienen a mano:
  - `tools/datos/metro_horarios.json`, último tren por estación. El CRTM lo publica en PDF con las cifras dibujadas, sin
    texto. Cuando cambia la edición, la web deja de calcular con el horario viejo. Se corrige en una hoja de cálculo con
    `tools/prep/metro_horarios.py` (instrucciones al principio del archivo).
  - `tools/datos/metro_avisos.json`, cortes ya interpretados, con fechas y enlace. Los avisos nuevos que nadie ha
    interpretado aparecen en la ficha como pendientes de revisar.

## Regenerar la ciudad

Solo si quieres cartografía más reciente. Descarga varios cientos de MB en `.cache/`, que no se publica.

```powershell
py -3 -m pip install -r tools/prep/requisitos.txt
cd tools/prep
py -3 -X utf8 overture.py
py -3 -X utf8 mdt.py
py -3 -X utf8 orto.py pnoa
py -3 -X utf8 ciudad.py
py -3 -X utf8 rotulos.py
py -3 -X utf8 peatonal.py
py -3 -X utf8 salas.py
```

## Pruebas

```powershell
node --test "pruebas/*.test.mjs"
py -3 -X utf8 -m unittest pruebas/test_agenda.py pruebas/test_fuentes.py
py -3 -X utf8 pruebas/navegador/correr.py
```

La primera y la última necesitan Node; la de navegador, además, Playwright con Chromium. La web no usa nada de eso.

## Qué hay en cada carpeta

| Carpeta | Contenido |
|---|---|
| `web/js/dominio` | Noche de servicio, sol, estados de concierto, búsqueda y último metro. Sin interfaz |
| `web/js/ciudad`, `web/js/gl` | Mapa de Madrid en WebGL 2 y su alternativa en Canvas |
| `web/js/escena` | Fachadas, cartel de papel, interiores, Movistar Arena y alternativa CSS 3D |
| `web/js/ui` | Lista, ficha, filtros, reloj, mapa y menús |
| `web/datos` | Agenda, red de Metro, salas y ciudad ya preparadas |
| `tools` | Servidor, lectura de agendas y Metro |
| `tools/prep` | Preparación de la cartografía |
| `pruebas` | Reglas, lectores y recorridos de navegador |
| `capturas` | Capturas de la aplicación con los datos del 25/12/2026 |

## Licencias de lo que se usa

| Dato | Fuente | Condiciones |
|---|---|---|
| Edificios, calles, árboles, farolas y rótulos | Overture Maps Foundation y OpenStreetMap | ODbL, con atribución |
| Ortofoto PNOA y relieve MDT25 | Instituto Geográfico Nacional y SCNE | CC BY 4.0 |
| Metro | Consorcio Regional de Transportes de Madrid | Licencia de uso del CRTM, «Powered by CRTM» |
| Agenda municipal | Ayuntamiento de Madrid, datos.madrid.es | Reutilización con cita de la fuente |
| Conciertos | Web de cada sala | Solo datos de hecho y enlace a la página original |
| Tipografías | Barlow Condensed, Space Grotesk, DM Sans, Kalam y Caveat | SIL Open Font, texto en `web/fonts` |

Las fachadas e interiores son recreaciones propias. Los nombres de las salas pertenecen a sus titulares.

Lo comprobado, lo estimado y lo pendiente está en [INFORME.md](INFORME.md).
