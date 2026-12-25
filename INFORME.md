# Informe · 25 de diciembre de 2026

## Estado

La aplicación completa funciona en local: mapa de Madrid, agenda, ficha, último metro, 19 fachadas con su cartel, nueve
interiores y el Movistar Arena con plano por filas. La agenda y el Metro son datos reales leídos hoy. No hay conciertos
de muestra en `web/`.

## Comprobado

| Qué | Cómo |
|---|---|
| 130 conciertos de 15 fuentes, las 15 leídas hoy | `tools/actualizar.py` contra las webs reales |
| Reglas de noche, cambio de hora, dos pases, estados, búsqueda y último metro | 13 pruebas automáticas |
| Lectura de agendas, fuente caída, HTML cambiado, agotado, 23:59, servidor | 22 pruebas automáticas |
| Ejemplo del encargo: 01:08, −2 y +3 minutos | Prueba automática y clics en el simulador |
| Recorrido lista → concierto → Metro → La Riviera → papel → interior | Clics en Chrome con datos reales |
| WiZink → Movistar Arena → plano → fila → enlace en pestaña nueva | Clics en Chrome; vuelve a la misma fila |
| 19 carteles con nombres reales, paginación y sin fechas | Clics en Chrome; ninguna línea cortada |
| Diez interiores mirando a los cuatro lados; no se atraviesan muros ni muebles | Capturas y prueba de colisiones |
| 13 accesos del Arena y caminar por una fila | Clics en Chrome |
| 320, 390, 768 y 1440 px y móvil horizontal | Nueve pantallas por tamaño: sin desbordes ni botones tapados |
| Vuelta completa desde un marcador, dos dedos, teclado, foco, tres temas, guardados | Clics, toques y teclas en Chrome |
| Pérdida de WebGL en la ciudad y dentro de una sala | Contexto perdido a propósito: pasa a Canvas y CSS 3D |
| Nochevieja | Clic en un concierto del 31: no promete tren y enlaza al aviso |
| Dato de más de 48 h y red de Metro caducada | Reloj adelantado: marca «Revisar» y deja de calcular |

En total son 37 recorridos de navegador, repetibles con `pruebas/navegador/correr.py`, sin errores de consola en los que la
revisan. Las pruebas de Python se han pasado también con la versión 3.11.

Peso transferido la primera vez, con compresión:

| Entrada | Escritorio | Móvil |
|---|---|---|
| Mapa de Madrid | 10,6 MB | 5,2 MB (la referencia era 3,7) |
| Una fila del Arena | | 0,46 MB (la referencia era 0,6) |
| La Riviera por dentro | | 0,46 MB |
| Lista | | 0,25 MB |

El mapa se dibuja antes de terminar la descarga: la base llega primero y la ortofoto fina, los árboles y las farolas después.

## Estimado

- **Alturas.** De 81.483 edificios, 36.078 traen altura o plantas en el origen. En los otros 45.405 es una estimación.
- **Tejados.** 45.393 cubiertas inclinadas se deducen de la forma del edificio. No son las cubiertas LOD2 municipales.
- **Paseo al metro.** Se mide por las calles de OpenStreetMap desde la puerta, a 4 km/h. De La Riviera a Príncipe Pío
  salen 1.363 m y 21 minutos, no los 17 del ejemplo del encargo: la ruta rodea la estación por la glorieta de San Vicente.
- **Último tren.** Es el horario publicado por el CRTM, no tiempo real. En L9 y L10 las cifras del PDF se leyeron a la
  vista. En las líneas circulares se usa el último tren que completa el recorrido.
- **Festivos.** Se calculan los nacionales, regionales y locales habituales. Uno que caiga en viernes o sábado usa el
  horario más corto.
- **Nochebuena y Nochevieja.** No se calcula ninguna vuelta. El CRTM anuncia que Metro cambia de horario y para Nochevieja
  no concreta la hora de cierre. La ficha dice «Vuelta sin confirmar» y enlaza al aviso.
- **Hora según agenda.** 62 conciertos traen una hora sin decir si es de puertas o de inicio. Se muestra como
  «según agenda». Solo 9 traen hora de fin, así que casi todas las vueltas dicen «Sal antes de…» y no cuántos minutos sobran.

## Interpretación propia

- Fachadas, interiores, mobiliario, luces y carteles. Salen de los rasgos del encargo, no de planos ni mediciones, y se
  rotulan como recreación.
- El Movistar Arena es geometría propia con 9.330 butacas. No es el aforo ni el plano oficial de localidades.
- Luces de ventanas y copas de los árboles. De 65.594 farolas, 24.435 están en OpenStreetMap; el resto se reparte por las
  calles. Parte del arbolado de los parques también es relleno.

## Pendiente o bloqueado

| Qué | Por qué | Qué haría falta |
|---|---|---|
| Cubiertas LOD2 y arbolado del Ayuntamiento | `geoportal.madrid.es` rechaza la descarga (403) desde este entorno | Descargarlas desde tu equipo y adaptar `tools/prep/ciudad.py` |
| Las dos fotos con licencia | Wikimedia limita las descargas desde aquí (429). La ficha enlaza al original y usa un grabado | Ejecutar `tools/fotos.py` en tu equipo |
| Teléfono físico | Solo se ha emulado en Chrome | Probarlo en un móvil real, sobre todo fluidez y temperatura |
| Fluidez en una tarjeta gráfica real | Aquí se dibuja por software. El trabajo de la página es de unos 6 ms por fotograma; el de la tarjeta no se ha podido medir | Abrirlo en tu ordenador |
| Windows, Firefox y Safari | Probado solo en Linux con Chromium | Arrancarlo una vez en cada uno |
| `metromadrid.es` | Rechaza la lectura automática. Los avisos se leen del CRTM | Nada, salvo que Metro ofrezca otra vía |
| Fotos de sala | No hay permiso para copiarlas. Se enlazan las galerías oficiales | Permiso de cada sala |

## Mantenimiento que no es automático

1. Interpretar los avisos nuevos de Metro y corregir el horario cuando cambie la edición. El de L10 caduca el 10/01/2027.
2. Revisar el lector de una sala cuando su web cambie. La agenda anterior se conserva mientras tanto, marcada «Revisar».

## Para continuar

Las láminas y las decisiones de diseño están cerradas. Lo siguiente, por orden: probar en tu ordenador y en un móvil,
descargar las dos fotos y, si se consiguen, sustituir las cubiertas deducidas por las LOD2 municipales.
