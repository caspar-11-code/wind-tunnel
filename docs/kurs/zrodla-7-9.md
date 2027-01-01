# Fakty i źródła: rozdziały 7-9

Stan na 2027-01-01. „Przeczytane” znaczy: otwarta strona albo plik, nie samo streszczenie z wyszukiwarki. Liczby z tunelu 3D
pochodzą ze stołu lekcji (`lab3.js`) na siatkach 48, 64 i 96, na karcie NVIDIA i Intel. Powtarza je `node tools/verify-ui.js course7 course8 course9`,
a rachunki z tekstów `node tools/verify-course.js 7.1 … 9.5`.

| Lekcja | Fakt | Źródła | Stan |
|---|---|---|---|
| 7.1 | Siła rośnie z zasłoniętym polem i z kwadratem prędkości | [NASA, równanie oporu](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation-2/) | przeczytane |
| 7.1 | Krowa bokiem: 2,2-2,6 raza większa siła, pole 2 razy większe | nasz pomiar | pomiar własnego modelu, lekcja mówi to wprost |
| 7.2 | Wiry opadają o 90-150 m na minutę, potrafią zostać ponad minutę, a odstęp dwóch minut to zwykła praktyka | [Wikipedia, Wake turbulence](https://en.wikipedia.org/wiki/Wake_turbulence) | przeczytane. Dokumentu FAA AC 90-23 i SKYbrary nie dało się otworzyć |
| 7.2 | Powietrze ucieka na końcach spod skrzydła na górę, zagięte końcówki oszczędzają paliwo | [NASA, opór indukowany](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/induced-drag-coefficient/), [NASA, winglety](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/winglets/) | przeczytane |
| 7.3 | Długie i wąskie skrzydło ma mniejszy opór indukowany. Najlepsze szybowce mają L/D około 60 | NASA jak wyżej, [Wikipedia, L/D](https://en.wikipedia.org/wiki/Lift-to-drag_ratio) | przeczytane |
| 7.3 | Skrzydło bez końców ma L/D 1,7-2 razy większe od najkrótszego | nasz pomiar (tabela niżej) | pomiar |
| 7.4 | Pelikany w kluczu: około 10-14% mniejszy wysiłek | [Audubon](https://www.audubon.org/magazine/why-birds-fly-v-formation-migration-science) | przeczytane (do 11%, inne badania 10-14%). Pracy w Nature 413:697 nie dało się otworzyć |
| 7.4 | Airbus: drugi samolot 5-10% mniej paliwa | [Wikipedia, V formation](https://en.wikipedia.org/wiki/V_formation) | przeczytane |
| 8.1 | W równym wznoszeniu siła nośna jest trochę mniejsza od ciężaru, a wznosi nadmiar ciągu | [NASA, siły we wznoszeniu](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/forces-in-a-climb), [NASA, cztery siły](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/four-forces-on-an-airplane/) | przeczytane |
| 8.1 | Cessna Skyhawk: opór bez siły nośnej 0,0319, największe L/D 11,6. Masa i pole jak w 6.5 | [NASA SP-468](https://www.nasa.gov/wp-content/uploads/static/history/SP-468/app-a2.htm) | przeczytane i przeliczone: najlepsze L/D 11,6, najwolniejsze opadanie 2,9 m/s przy 105 km/h |
| 8.2 | Ciąg = masa powietrza na sekundę razy przyrost prędkości. Za śmigłem w teorii pierwiastek z (1 + obciążenie) | [NASA, ciąg śmigła](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/propeller-thrust/) | przeczytane, nasz pomiar 1,64-1,73 przy teorii 1,61 |
| 8.3 | CFM56-7B: 307-355 kg powietrza na sekundę, 91,6-121,4 kN | [Wikipedia, CFM56](https://en.wikipedia.org/wiki/CFM_International_CFM56) | przeczytane |
| 8.4 | Ciąg w locie poziomym = ciężar przez L/D. 747: 17,7, Cessna 172: 10,9 | [NASA, L/D](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/lift-to-drag-ratio/), Wikipedia jak w 7.3 | przeczytane |
| 9.1 | Wlot powietrza do kabiny jest przed przednią szybą, bo tam jest nadciśnienie | [patent US 3157104](https://patents.google.com/patent/US3157104A/en), nasz pomiar +17 do +27% | przeczytane i pomiar |
| 9.2 | Furgon: zaokrąglone krawędzie z przodu -52%, osłonięty spód jeszcze 7%. Ciężarówka: zwężony tył i osłonięty spód około 15% | [NASA Spinoff](https://spinoff.nasa.gov/node/10568) | przeczytane. Raportu NASA/TP-1999-206574 nie otwarto |
| 9.3 | Koła to mniej więcej jedna czwarta oporu auta osobowego | [Chalmers](https://research.chalmers.se/en/publication/510629) | przeczytane (streszczenie pracy) |
| 9.3 | Toczące się koło ma mniejszą siłę nośną, a jego opór maleje | Fackrell i Harvey, opis w `docs/analizy/2026-12-31-skala-i-ruch.md` | u nas siła nośna maleje, a opór lekko rośnie. Lekcja mówi o tym wprost |
| 9.4 | Na silnym wietrze uważać mają ciężarówki, przyczepy i motocykle, najbardziej na odsłoniętych odcinkach | [National Highways](https://nationalhighways.co.uk/road-safety/travelling-in-severe-weather/travelling-in-high-winds/) | przeczytane |
| 9.5 | Energia na opór: siła w niutonach przez 36 to kWh na 100 km. Cd 0,3 i 2,2 m²: 8,5 kWh przy 100 km/h, 14,3 przy 130, 16,6 przy 140 | przeliczone | rachunek |
| 9.5 | Napęd auta elektrycznego traci 15-20% | [fueleconomy.gov](https://www.fueleconomy.gov/feg/atv-ev.shtml) | przeczytane. Udziału samego oporu powietrza tam nie ma, więc 7 kWh na resztę podajemy jako nasze założenie |

## Co zmierzył tunel

| Lekcja | Wielkość | Siatka 48 | 64 | 96 |
|---|---|---|---|---|
| 7.1 | siła na krowę bokiem względem przodu | 2,6 | 2,4-2,5 | 2,2-2,4 |
| 7.3 | L/D skrzydeł 1,2 / 1,8 / 2,4 / 3 / 4 m | 1,07 / 1,26 / 1,45 / 1,67 / 2,13 | 1,18 / 1,34 / 1,55 / 1,75 / 2,11 | 1,12 / 1,28 / 1,47 / 1,66 / 1,95 |
| 7.4 | opór pozostałych gęsi względem prowadzącej | 78% | 81% | 81% |
| 8.2 | prędkość za śmigłem (teoria 1,61) | 1,64 | 1,69 | 1,73 |
| 8.3 | przed wlotem / za dyszą przy 2,2 | 1,31 / 2,28 | 1,37 / 2,23 | 1,29 / 2,20 |
| 9.1 | przód / nad dachem / dół szyby | +102 / -55 / +17% | +98 / -49 / +23% | +106 / -47 / +20% |
| 9.2 | furgon z najdłuższym przodem względem pudełka, bez ogona i z ogonem | 72 / 72% | 76 / 78% | 66 / 64% |
| 9.3 | siła nośna koła, stoi / toczy się | 0,51 / 0,12 | 0,48 / 0,18 | 0,45 / -0,06 |
| 9.3 | udział kół, auto / bolid | 6 / 22% | 9 / 30% | 8 / 24% |
| 9.4 | siła boczna względem oporu przy 45 km/h z boku | 1,6 | 1,6 | 1,8-1,9 |

To wartości po przykładowym rozwiązaniu zadania. Między powtórkami różnią się o kilka procent, najwyżej o dziesięć. Każda lekcja przechodzi na siatce 48, 64 i 96.

## Czego nasz tunel nie pokazuje (i co o tym mówią lekcje)

- Zysku z długiego ogona (9.2). W planie lekcja nazywała się „Tył ważniejszy niż przód”. Nasz pomiar tego nie potwierdza (ogon zmienia opór o 0-4%),
  a próby NASA na prawdziwym furgonie też zaczęły się od przodu i to on dał najwięcej. Dlatego lekcja nazywa się „Najpierw przód, potem tył”.
- Spadku oporu toczącego się koła (9.3).
- Wirów z końców łopat śmigła (8.2): powietrze popycha cały krąg. Sprężania i spalania w silniku (8.3).
- Prawdziwych wartości L/D. Powietrze w tunelu jest za lepkie, liczy się kolejność.
- Ciśnienia z otwartej drogi (9.1): przód ma u nas ponad 100%, bo tunel jest ciasny.
- Podmuchów, przyczepności i wywrotki (9.4).

## Świadomie pominięte

- Ile procent energii auta elektrycznego zabiera opór powietrza: nie znaleziono źródła z liczbą.
- Dokładny zysk gęsi: w źródłach są pelikany, więc tak piszemy.
