# Fakty i źródła: rozdziały 10-12

Stan na 2027-01-01. „Przeczytane” znaczy: otwarta strona albo plik, nie samo streszczenie z wyszukiwarki. Liczby z tunelu pochodzą ze stołu
lekcji (`lab.js`, `lab3.js`): lekcje 3D na siatkach 48, 64 i 96, na karcie NVIDIA i Intel. Powtarza je `node tools/verify-ui.js course10 course11 course12`,
a rachunki z tekstów i lekcje 2D `node tools/verify-course.js 10.1 … 12.3`.

| Lekcja | Fakt | Źródła | Stan |
|---|---|---|---|
| 10.1 | Docisk rośnie z kwadratem prędkości i kosztuje opór | [Wikipedia, Downforce](https://en.wikipedia.org/wiki/Downforce) | przeczytane |
| 10.1 | Od 2011 do 2025 roku bolid F1 otwierał na prostej tylne skrzydło, od 2026 na prostych kładą się oba skrzydła | [Wikipedia, DRS](https://en.wikipedia.org/wiki/Drag_reduction_system), [Silverstone](https://www.silverstone.co.uk/news/active-aero-explained-f101-beginners-guide-f1s-aerodynamics-2026) | przeczytane |
| 10.2, 12.3 | Bolid F1 przy około 150 km/h jest dociskany tak mocno, ile waży, a większość docisku daje podłoga | [Mercedes F1](https://mercedesamgf1.com/news/feature-downforce-in-formula-one-explained) | przeczytane. To liczba zespołu, a lekcja mówi o tym wprost. Nazwy serii i zespołu są tylko w źródłach, w tekście ich nie ma (ustalenie z `docs/analizy/2026-12-30-tunel-3d.md`) |
| 10.2 | Spojler zwykłego auta ma najczęściej zmniejszyć opór albo unoszenie, wiele to ozdoba | [Wikipedia, Spoiler](https://en.wikipedia.org/wiki/Spoiler_(car)) | przeczytane |
| 10.3 | W zakręcie prędkość² = przyczepność × g × promień, a masa się skraca | [OpenStax 6.3](https://openstax.org/books/university-physics-volume-1/pages/6-3-centripetal-force) | przeczytane i przeliczone |
| 10.3, 12.3 | Przyczepność 1,5 opony wyścigowej | brak pewnego źródła z liczbą | nasze założenie, lekcja mówi to wprost. Bolid 800 kg: [Wikipedia, F1 car](https://en.wikipedia.org/wiki/Formula_One_car) podaje najmniej 798 kg |
| 10.4 | Płyty na końcach działają jak dłuższe skrzydło, liczy się ich wysokość | [SAE 2002-01-3292](https://saemobilus.sae.org/content/2002-01-3292) | przeczytane (streszczenie pracy) |
| 10.4 | Płyta ogranicza wir na końcu skrzydła | [F1technical](https://f1technical.net/features/20279), [NASA, winglety](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/winglets/) | przeczytane (pierwsza strona artykułu) |
| 11.1 | Wynik sprawdza się na co najmniej trzech siatkach, a z ostatnich dwóch liczy się pewniejszą wartość | [NASA](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html), [Wikipedia, Richardson](https://en.wikipedia.org/wiki/Richardson_extrapolation) | przeczytane. Wzór w zadaniu zakłada siatki 2 razy gęstsze i rząd 2 |
| 11.2 | Rytm wirów walca nie zmienia się, gdy zasłania mniej niż 6% tunelu, a rośnie przy 6-16% | [West i Apelt 1982](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/effects-of-tunnel-blockage-and-aspect-ratio-on-the-mean-flow-past-a-circular-cylinder-with-reynolds-numbers-between-104-and-105/2FF7B31C0A3D078B78C77821802B2F07) | przeczytane (streszczenie pracy) |
| 11.2 | Poprawki na zasłonięcie dla aut działają rozsądnie do około 10% | [SAE 2025-01-8771](https://saemobilus.sae.org/articles/consideration-factors-influencing-blockage-corrections-road-vehicles-closed-jet-wind-tunnels-2025-01-8771) | przeczytane (streszczenie pracy) |
| 11.3 | Opór gładkiej kuli spada nagle przy dużej liczbie Reynoldsa, a dołki piłki golfowej przesuwają ten spadek niżej | [NASA, kula](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/drag-of-a-sphere/), [Wikipedia, Drag crisis](https://en.wikipedia.org/wiki/Drag_crisis), [Li i in. 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC6044256) | przeczytane. Li: piłka z dołkami 0,51 i 0,24 przy Re 43 000 i 110 000 |
| 11.3 | O podobieństwie modelu i prawdziwej rzeczy decyduje liczba Reynoldsa | [NASA, podobieństwo](https://www.grc.nasa.gov/www/k-12/airplane/airsim.html) | przeczytane |
| 11.4 | Poniżej około 0,3 prędkości dźwięku ściskanie powietrza można pominąć | [NASA, Mach](https://www.grc.nasa.gov/www/k-12/airplane/mach.html) | przeczytane |
| 11.4 | Dźwięk: 340 m/s przy ziemi (15 °C), 295 m/s na 11 km | [NASA, prędkość dźwięku](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/speed-of-sound-interactive/), [NASA, model atmosfery](https://www.grc.nasa.gov/www/k-12/airplane/atmosmet.html) | przeczytane i przeliczone w `sound()` |
| 11.4 | Opór rośnie szybko od około 0,8 prędkości dźwięku | [Wikipedia, Transonic](https://en.wikipedia.org/wiki/Transonic) | przeczytane |
| 11.4 | Concorde: około 2160 km/h | [Wikipedia, Concorde](https://en.wikipedia.org/wiki/Concorde) | ze streszczenia strony. Zadanie liczy 600 ÷ 295 = 2,03 |
| 12.1 | Nowe auta mają średnio Cd 0,25-0,3, Volkswagen XL1 około 0,19 | [Wikipedia, Cd aut](https://en.wikipedia.org/wiki/Automobile_drag_coefficient) | przeczytane |
| 12.1 | XL1: 0,9 l na 100 km według producenta, 2,3 l w próbie na drodze | [Wikipedia, XL1](https://en.wikipedia.org/wiki/Volkswagen_XL1) | przeczytane |
| 12.2 | Dobre szybowce mają L/D ponad 50, Eta ponad 70, a długie skrzydło zmniejsza opór indukowany | [Wikipedia, L/D](https://en.wikipedia.org/wiki/Lift-to-drag_ratio), [NASA, opór indukowany](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/), [NASA, kąt szybowania](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/glide-angle/) | przeczytane |
| 12.3 | W Formule 1 tylne skrzydło dobiera się do toru i pogody | [Wikipedia, F1 car](https://en.wikipedia.org/wiki/Formula_One_car) | przeczytane |

Wszystkie odnośniki z lekcji (88 adresów w całym kursie) otwierały się 2027-01-01.

## Co zmierzył tunel

| Lekcja | Wielkość | Siatka 48 | 64 | 96 |
|---|---|---|---|---|
| 10.2 | auto unoszone / bolid dociskany (współczynnik) | 0,42 / 0,26 | 0,47 / 0,38 | 0,28 / 0,57 |
| 10.2 | nad tylnym skrzydłem / pod nim | +40 / −15% | +36 / −19% | +55 / −33% |
| 10.4 | docisk i opór z płytami, klapa 45° | 910 N, 980 N | 1250 N, 930 N | 1260 N, 860 N |
| 10.4 | ile docisku dodają płyty przy 45° | 27% | 22% | 20% |
| 11.3 | Cd auta przy Re około 1200 | 1,01 | 1,08 | 0,78 |
| 12.1 | objętość i opór: same suwaki (60 × 14 × 14) | 103%, 55% | 113%, 47% | 115%, 41% |
| 12.1 | objętość i opór: przykładowe rozwiązanie | 114%, 43% | 116%, 42% | 105%, 37% |
| 12.2 | L/D wobec startu: samo dłuższe skrzydło | 2,1 | 1,7 | 1,7 |
| 12.2 | L/D wobec startu: dłuższe i cieńsze | 3,8 | 1,9 | 1,9 |
| 12.3 | docisk i opór wobec startu, skrzydła przechylone o 30° | 44%, 172% | 46%, 178% | 38%, 174% |
| 12.3 | to samo, 22° | 6%, 168% | 13%, 168% | unosi 17%, 158% |

| Lekcja | Wielkość | Wynik |
|---|---|---|
| 11.1 | opór walca na 24 / 48 / 64 / 82 rzędach | 3,10 / 2,54 / 2,41 / 2,32. Na około 100 rzędach jeszcze 3% mniej (2,24) |
| 11.2 | St walca, który zasłania 10 i 22% tunelu | 0,17 i 0,21 |

Na rzadkiej siatce objętość kształtu skacze o kilkanaście procent, bo brzeg liczy się całymi komórkami. Dlatego progi w projektach mają zapas.

## Zmiana progów w projektach (2027-01-01)

Pierwsza wersja projektów przechodziła z przykładowym rozwiązaniem, ale nie z tym, co radziła podpowiedź. Sprawdziliśmy to na innych kształtach:

- 12.1: zwykłe pudełko z suwaków dawało na siatce 48 i 64 od 47 do 58% oporu, a próg wynosił 45%. Teraz wynosi 60%.
- 12.2: startowy szybowiec miał krótkie i bardzo grube skrzydło. Na siatce 96 samo wydłużenie nie poprawiało L/D wcale (0,9 raza), bo taki gruby profil prawie nie niesie
  w lepkim powietrzu. Teraz skrzydło startowe jest szersze i smuklejsze, a próg to 1,5 raza.
- 12.3: przykład miał małe skrzydła i na siatce 48 ledwo przechodził (22% przy progu 20%). Teraz skrzydła są większe, a opór może sięgnąć 200%.

## Czego nasz tunel nie pokazuje (i co o tym mówią lekcje)

- Docisku z podłogi bolidu (10.2). Szczelina pod autem jest węższa niż komórka siatki.
- Nagłego spadku oporu kuli i piłki golfowej (11.3). Zaczyna się przy liczbie Reynoldsa kilkadziesiąt razy większej, niż mieści się w siatce.
- Ściskania powietrza i huku (11.4). Obraz w tej lekcji powstaje ze wzoru, a nie z tunelu, i lekcja mówi to na początku.
- Zysku ze smukłego kadłuba szybowca (12.2): zmiana L/D o 0-10%, raz w górę, raz w dół.
- Prawdziwych wartości L/D i Cd. Liczą się porównania i o tym jest cała lekcja 11.3.

## Świadomie pominięte

- Przyczepność konkretnych opon: znalezione strony podawały różne liczby bez źródła.
- Przeciążenia bolidu w zakrętach: wartość ze streszczenia, więc nie ma jej w tekstach. Zadanie z 12.3 liczy własny przykład.
- Zalecenie „najwyżej 5% zasłonięcia” jako norma: dokumentu AGARD-AG-336 nie dało się otworzyć. W zadaniu 11.2 te 5% jest podane jako warunek zadania.
