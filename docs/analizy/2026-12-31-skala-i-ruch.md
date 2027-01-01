# Prawdziwa skala i to, co się rusza (2026-12-31)

Prośba Kacpra: prędkość w km/h, widać, że można ją kliknąć, rozmiary jak naprawdę i zgodne między 2D i 3D. Koła, śmigło
i silniki odrzutowe mają działać na powietrze. Do tego dopracowane modele. Akademia dopiero po tym.

## 1. Skala

Solver liczy w komórkach i zna tylko liczbę Reynoldsa. Skala jest więc samym przeliczeniem: zmiana km/h na m/s albo
prawdziwej wielkości na mały model nie rusza przepływu ani współczynników (sprawdza to `verify-ui.js scale`).

- `scale.js` trzyma dla każdego gotowego kształtu prawdziwą długość, prędkość na końcu suwaka i, gdy jest dobrze znany, współczynnik oporu.
- Suwak kończy się przy prędkości, z jaką taka rzecz naprawdę się porusza. Samoloty mają prędkości wznoszenia, nie przelotu,
  bo przy przelotowej odrzutowiec ściskałby powietrze, a tego model nie liczy.
- Pary 2D i 3D są tej samej wielkości i mają tę samą prędkość: walec i kula 22 cm (piłka), profil i skrzydło 1,6 m, płyta i sześcian 1 m.
- Własny kształt ma na początku tunel wysoki na 5 m i wiatr do 100 km/h. Kopia gotowego kształtu dziedziczy jego skalę.
  Długość ustawia suwak od 5 cm do 100 m. Skala jest zapisana przy kształcie, w pliku i w linku (`&s=wysokość,prędkość`).
- Pytania i zadania zostały przy małym modelu, bo ich teksty mówią o metrach na sekundę i milimetrach.

| Kształt | Wielkość | Koniec suwaka | Cd w prawdziwym powietrzu |
| --- | --- | --- | --- |
| auto | 4,6 × 1,9 × 1,5 m | 130 km/h | 0,25-0,35 |
| bolid | 5,6 × 2 × 1,5 m | 300 km/h | 0,7-1,1 |
| ciężarówka | 8 × 3,1 × 3,7 m | 90 km/h | 0,6-1 |
| awionetka | 8,3 m, rozpiętość 11,1 m | 140 km/h | nie podajemy |
| odrzutowiec | 39,5 m, rozpiętość 36,6 m | 290 km/h | nie podajemy |
| gęś | 85 cm | 75 km/h | nie podajemy |
| krowa | 2,4 × 1,7 m | 100 km/h | nie podajemy |
| kula, walec 2D | 22 cm | 110 km/h | 0,2-0,5 i 0,3-1,2 |
| sześcian, płyta 2D | 1 m | 100 km/h | 1,05 i 1,9-2,1 |
| skrzydło, profil 2D | 1,6 m | 200 km/h | zależy od kąta |
| elipsa 2D | 2 m | 100 km/h | nie podajemy |

Ciężarówka jest szersza niż prawdziwa (2,55 m), a bolid wyższy (przepisy F1: poniżej 1 m), bo cienkie części muszą mieć
co najmniej komórkę siatki. Strona podaje dla nich tylko te wymiary, które się zgadzają.

**Uczciwość.** Prawdziwe auto ma liczbę Reynoldsa kilku milionów, a siatka udźwignie na suwakach kilka tysięcy. Powietrze w tunelu
jest więc tysiące razy bardziej lepkie. Strona mówi to wprost pod lepkością i podaje prawdziwy opór, gdy go znamy.
W trybie ekspert można wpisać 1, czyli prawdziwe powietrze. Najmniejsze wiry są wtedy tylko szacowane.

## 2. Koła

- Koło to pionowy krążek, który stoi na drodze. Program znajduje je sam, więc toczy się też koło ulepione z gliny.
- Powierzchnia koła porusza się tak szybko, jak droga. Jego komórki są schodkami, a schodek dmuchałby albo ssał, dlatego w każdej komórce
  suma jest sprowadzana do zera: koło ciągnie powietrze, ale go nie wytwarza. W szczelinach węższych niż dwie komórki koło nie pcha wcale,
  bo pęd odbijałby się tam bez końca.
- Udział kół w oporze strona liczy osobno i podaje w procentach.

| Siatka | auto stoi / jedzie | bolid stoi / jedzie | ciężarówka stoi / jedzie | udział kół: auto, bolid, ciężarówka |
| --- | --- | --- | --- | --- |
| 48 | 1,10 / 1,05 | 1,24 / 1,49 | 1,28 / 1,21 | 6%, 22%, 4% |
| 96 | 0,89 / 0,85 | 1,33 / 1,53 | 1,10 / 1,09 | 8%, 24%, 8% |

Pojedyncze koło na siatce 96: siła nośna spada z 0,48 do 0,14, gdy się toczy. Zgadza się to z pomiarami Fackrella i Harveya. W ich pomiarach
spada też trochę opór, a u nas rośnie (0,97 na 1,04). Liczba Reynoldsa jest u nas dużo mniejsza, a koło ma schodki. Prawdziwe koła dają
około jednej czwartej oporu auta, u nas mniej, bo szczeliny w nadkolach są węższe niż komórka.

## 3. Śmigło

Śmigło to krąg, który pcha powietrze do tyłu i je skręca (teoria krążka, łopaty rozmazane). Ciąg i moment w jednostkach
1/2 ρ v² razy pole kręgu: 0,95 i 0,19. Policzone ręcznie dla lekkiego samolotu: 160 KM, wznoszenie 38 m/s, 2500 obr./min, średnica 1,9 m.
To wartości przyjęte, nie zmierzone na konkretnym śmigle.

Pomiar na siatce 64, tuż za kręgiem: 1,24 wiatru (bez śmigła 0,82) i skręcenie 0,12 wiatru, a przed kręgiem prawie bez skręcenia.
Opór samolotu rośnie w strumieniu śmigła z 1,59 na 1,88. Ciąg podajemy osobno.

## 4. Silniki odrzutowe

- Silnik wciąga powietrze z przodu i wyrzuca z tyłu dwa razy szybciej niż wiatr, tyle samo, ile wciągnął. Bez podgrzewania.
- Ilość powietrza wynika z prawdziwego pola wylotu, więc jest taka sama na każdej siatce.
- Silnik nie dmucha w szczeliny pod skrzydłem i przy kadłubie ani tam, gdzie droga jest zasłonięta. Pompowanie powietrza w zamkniętą kieszeń
  wysadzało obliczenia.
- **Szachownica przed wlotem.** Rzadkie powietrze odpowiadało na szybkie zasysanie szachownicą szybkich i wolnych komórek, której w naturze nie ma
  (na osi 0,85, 0,40, 0,67 wiatru). Teraz cztery komórki przed wlotem mają bardziej lepkie powietrze (`THICK` w `sim3d.js`) i prędkość rośnie gładko:
  1,00, 1,05, 1,19, 1,36. Opór zmienił się o najwyżej 4%, a siła nośna na siatkach 64 i 96 o mniej niż 1%.
- Kąt odrzutowca to teraz 12° zamiast 10°. Na siatce 48 przy 10° pracujące silniki zabierały tyle siły nośnej, że strona pokazałaby „brak”.

## 4a. Koszt i testy

Ruchome części spowalniają obliczenia na zintegrowanej karcie Intela o około 1%, a na RTX, która ma duży zapas, o 6-9% (siatka 64).

Sprawdzone na obu kartach: siły każdego kształtu (`#forces`: 48 i 64 na Intelu, od 48 do 128 na RTX), skrajne wiatry (`#limits`), pytania i zadania 3D
(`#quiz`: 48 i 64 na Intelu, 96 i 128 na RTX), ruch (`#moves`: 48 i 64 na Intelu, 48 i 96 na RTX, na 128 tylko odrzutowiec), w tym awionetka i odrzutowiec
w dziesięciu ustawieniach w rzadkim powietrzu. Do tego w całości `verify-ui.js`, `verify-3d.js`, `verify-clay.js`, `verify-loose.js`, `verify-model.js`, `verify-quiz.js`
i `verify-wide.js`.

## 5. Modele

Cieńsze i szersze skrzydła gęsi, klucz trochę węższy (skrajne ptaki stały za blisko ściany), wentylator odrzutowca z łopatami i spiralą,
łagodniejsza krawędź gondoli, ciemne obrzeża nadkoli auta, tylne skrzydło bolidu niżej o 0,013. Docisk bolidu został na każdej siatce:
−0,25 (48), −0,38 (64), −0,59 (96), −0,61 (128).

## 6. Czego nie sprawdzono

- Na telefonie i iPadzie nikt tego jeszcze nie próbował. Układ i dotyk sprawdzone tylko w Chrome udającym telefon.
- Prędkość lotu gęgawy (75 km/h na końcu suwaka) to rząd wielkości dla dużych gęsi, bez źródła dla tego gatunku.
- Ciąg śmigła i silników rośnie z kwadratem wiatru. Prawdziwy silnik ma stałą moc, więc przy małej prędkości ciągnąłby mocniej.

## 7. Źródła

- Koło toczące się i stojące (Fackrell i Harvey): https://www.sciencedirect.com/science/article/abs/pii/S0167610515001968
- Udział kół w oporze auta: https://www.mdpi.com/1996-1073/12/17/3340 i https://publications.lib.chalmers.se/records/fulltext/176302/176302.pdf
- Współczynniki oporu: https://www.engineeringtoolbox.com/drag-coefficient-d_627.html, https://en.wikipedia.org/wiki/List_of_automobile_drag_coefficients
- Cessna 172: https://epicflightacademy.com/cessna-172/
- Boeing 737-800: http://www.b737.org.uk/powerplant.htm
- Gęgawa: https://en.wikipedia.org/wiki/Greylag_goose, prędkości ptaków: https://pubmed.ncbi.nlm.nih.gov/17645390/

## 8. Pomysły, nie zrobione

Podziałka albo sylwetka człowieka na obrazie, moc silnika zamiast stałego współczynnika, porównanie z ciałem Ahmeda.

## 9. Wersja 3.1: szprychy i wiatr do 1000 km/h (2027-01-01)

**Szprychy.** W każdym kole auta jedna z pięciu szprych była czarna. Kształt był dobry, błąd był w farbie: ciemny pas progu (`paint` w `shapes3d.js`) sięgał na koła,
a odkąd koła się kręcą, plama jechała z nimi. Teraz próg jest w trzech kawałkach i omija koła, a `pieces()` w `move3d.js` daje kołu tylko farbę, która jest na nim
wyśrodkowana. Druga zmiana naprawia też kopie auta przerobione wcześniej z gliny (w samym warsztacie, gdzie koła stoją, stara kopia ma nadal swoją starą farbę). Pilnuje tego test w `tools/verify-3d.js` (auto i ciężarówka: koło, cały kształt, kopia z gliny).

**Wiatr.** Kacper poprosił o 1000 m/s albo o prędkość Boeingów, zaokrągloną. Jest 1000 km/h (278 m/s). Boeing 737-800 leci zwykle z liczbą Macha 0,785, czyli
około 840 km/h. 1000 m/s to prawie trzykrotna prędkość dźwięku: tam powstają fale uderzeniowe, których ten model nie liczy, więc obraz byłby zmyślony.

| Co | Jak od 3.1 |
|---|---|
| Opis pod suwakami | do 1000 km/h, a powyżej 360 km/h powietrze się ściska, czego model nie liczy, i prawdziwy opór byłby większy |
| Porównanie z prawdziwym Cd i z „tym samym przepływem w zwykłym powietrzu” | znika powyżej 360 km/h (`SLOW` w `app.js`), bo te dane są z wolniejszego powietrza |
| Nazwa wiatru | od 720 km/h „mniej więcej tak lecą samoloty pasażerskie” zamiast huraganu |
| Śmigło i silniki szybciej, niż taki samolot się wznosi | strona dopisuje, że prawdziwe pchałyby dużo słabiej, bo u nas ciąg rośnie z wiatrem |
| Siły od miliona niutonów | w MN |

Sprawdzone: `verify-wide.js` (58 przebiegów 2D, także 1000 km/h wokół ciała w tunelu wysokim na 300 m), `#limits` na siatce 48 (Intel) i 64 (RTX), `verify-3d.js`,
`verify-clay.js` i wszystkie części `verify-ui.js`. Nie sprawdzono na prawdziwym telefonie i iPadzie.

Źródła prędkości: [Flyaway Simulation](https://flyawaysimulation.com/ask/answers/boeing-737-800-airbus-a340-300-cruise-speeds/),
[Qantas](https://qantas.com/au/en/qantas-experience/onboard/seat-maps/boeing-737-800.html), [Aerocorner](https://aerocorner.com/aircraft/b738).
