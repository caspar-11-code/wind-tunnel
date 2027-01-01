# Kurs w Akademii: jak jest zbudowany

Plan całości: `docs/analizy/2027-01-01-kurs-plan.md`. Tu jest to, co potrzebne przy pracy nad kodem. Źródła faktów: `docs/kurs/zrodla-1-3.md`, `zrodla-4-6.md`, `zrodla-7-9.md` i `zrodla-10-12.md`.

## Pliki

| Plik | Co w nim jest |
|---|---|
| `lab.js` | laboratorium bez przeglądarki: sondy, opór rozłożony na nacisk i tarcie, wahania śladu, sceny (zwężka, płyta, walec, pudełko, auto, skrzydło, para walców, pomost na sprężynie), wyścig obłoczków, miejsce oderwania powietrza, stół z jednym albo dwoma tunelami |
| `lab3.js` | to samo dla lekcji w tunelu 3D: średnie siły, zapamiętane pomiary, sonda, kształty zrobione na potrzeby lekcji (`c_wing`, `c_wheel`, `c_fan`, `c_engine`, `c_van`, `c_spoiler`, a dla projektów `c_cabin`, `c_glider`, `c_bare`) |
| `course.js` | lekcje bez tekstów: scena, suwaki, warunki zaliczenia, przykładowe rozwiązanie dla testu, źródła |
| `lessons.js` | teksty lekcji, testów i egzaminu, polskie i angielskie |
| `diploma.js` | rysunek dyplomu na płótnie, bez strony i bez sieci |
| `academy.js` | to, co widać: karta lekcji w pięciu krokach, mapa kursu, wykres, pole na wynik, test, powtórki, rekordy, dźwięk drutu, projekty z warsztatem, egzamin, okno dyplomu |
| `tools/verify-course.js` | dla każdego zadania: nie jest zaliczone na starcie, a przykładowe rozwiązanie je zalicza, na siatce komputera i telefonu. Lekcje 3D potrzebują karty graficznej, więc tu są tylko ich rachunki i kształty |

Pliki Akademii wczytują się dopiero po wejściu do zakładki, tak jak pliki 3D.

## Zasady

- Identyfikatory lekcji są takie jak w planie („3.4”) i się nie zmieniają, bo pod nimi zapisany jest postęp. Numer na ekranie liczy się z kolejności w rozdziale.
- Sceny lekcji mierzymy na obu siatkach: 232 x 116 i 164 x 82. Próg musi mieć zapas na obu.
- Dwa tunele naraz (2.3 to wyjątek) i lekcje z przyciskiem Zmierz (2.4, 3.4) stoją wszędzie na lżejszej siatce 164 x 82 (`light` w scenie, `PAIR` w `lab.js`). Porównanie oporu wymaga, żeby powietrze wiele razy przepłynęło obok ciała. Na 116 wierszach walec w 3.1 pokazywał po tym samym czasie 83% zamiast 42%.
- Liczba jest pewna po `B.need` próbkach (350 przy jednym tunelu, 500 przy dwóch, próbka co 10 kroków). Od 45% tego czasu strona pokazuje ją ze znakiem „≈”, ale zadania zalicza dopiero potem.
- Warunek porównuje to, co widać: `shown()` w `course.js` zaokrągla tak jak strona. Inaczej „60%” przy progu 60% potrafiło się nie zaliczyć.
- Obraz lekcji na innej siatce niż piaskownica rysuje osobna warstwa (`layerFor()` w `app.js`), bo płótno kolorów ma rozmiar siatki piaskownicy.
- „Najszybciej dotąd” i podobne liczby zbierają się dopiero po 1200 krokach, bo na starcie przez tunel przechodzi fala ciśnienia.
- Powietrze w scenach 3.1, 3.3, 3.4 i 3.6 jest rzadsze niż na suwakach (lepkość 0,0015 i mniej w jednostkach siatki), bo dopiero tam opór rośnie z kwadratem prędkości.
- Ciśnienie sondy liczymy od niezakłóconego wiatru przed ciałem, tak że prędkość do kwadratu plus ciśnienie daje tam dokładnie 1 (`still()` w `lab.js`).
- Postęp: `gt.tunnel.course` = `{ v, done, tests, at, best, again, exam, real, top }`. Przy pierwszym wejściu przejmuje stary `gt.tunnel.academy` (`moved()` w `course.js`). Przycisk „usuń dane lokalne” czyści też to, co strona ma w pamięci (`forget()`).
- Test rozdziału jest zaliczony od 4 z 5. Przy słabszym wyniku strona podaje lekcje do powtórki. Nic nie jest zablokowane: mapa prowadzi wszędzie.
- Powtórki: zła odpowiedź w teście trafia do `again` jako `{ "5.1": { d, g } }` (numer pytania liczony od zera, `d` to dzień, `g` odstęp). Wraca po 1, 3 i 7 dniach, po dobrej odpowiedzi odstęp rośnie, po trzeciej pytanie znika, po złej zaczyna od jutra. Na raz najwyżej 10. Nic nie jest wysyłane, przypomnienie widać tylko po wejściu do Akademii.
- Kurs jest pełny: 12 rozdziałów, 56 lekcji (20 w tunelu 3D), 11 testów i egzamin, razem 68 pozycji na mapie. Krótkich zadań już nie ma, a postęp dawnych (7.1, 7.2, 7.4, 10.1) liczy się dalej.

## Co przyszło z rozdziałami 4-6

- `anew` w scenie: każda zmiana zaczyna od równego wiatru. Potrzebne tam, gdzie powietrze pamięta poprzedni układ: dwa walce (4.5) mają dwa stany i bez tego wynik zależał od drogi.
- `need` w scenie: własna liczba próbek (4.5 potrzebuje 800). `swift`: film idzie szybciej, bo zjawisko rośnie powoli (most w 4.4, około 20 000 kroków).
- `S.kick(kolumna)` popycha powietrze w wybranym miejscu, w 4.5 w szczelinie między walcami. Bez tego ślad potrafił długo stać symetrycznie.
- Skrzydła (rozdziały 5 i 6) stoją przy Re około 150-400. Progi są dobrane do tego tunelu, a prawdziwe liczby lotnicze podajemy osobno i z tym zastrzeżeniem.
- Strzałki sił (`pull`) mają jedną skalę w obu tunelach i biorą ostatnią pewną średnią (`pulled()` w `academy.js`), więc nie migają po zmianie suwaka.
- Widok „Wiry” w lekcjach uśrednia trzy wiersze siatki (`renderField()` w `app.js`), bo przy małej lepkości siatka sama faluje z komórki na komórkę. Piaskownica jest bez zmian.
- Dźwięk drutu (4.2) to ton z WebAudio o wysokości z zadania i cicha oktawa wyżej, dopiero po naciśnięciu przycisku. Trwa około 2 s. Przycisk pojawia się po zaliczeniu całej lekcji.

## Lekcje w tunelu 3D (rozdziały 7-9)

- Lekcja ma `d3` (scena dla `view3d.js`), `view` (kamera, wraca po klawiszu 0) i `scene(v)`, czyli to, co zależy od suwaków. Widok dostaje od lekcji haczyki `own.lab`: `works`, `meter`, `tap`, `arrows`. Zakładka 3D zwiedzającego zostaje taka, jak była (`three.back()`).
- Siła jest pewna, gdy od zmiany przepłynęło `NEED` = 4,5 wysokości powietrza. Średnia liczy się od 2,5. `B.part()` mówi, ile już przeszło, wcześniej strona pisze „ustala się”.
- `note(v)` to nazwa, pod którą zapamiętuje się ustalony pomiar (`B.notes`), `take` daje z niego punkt na wykres. Po zmianie siatki pomiary znikają, bo na innej siatce liczby są trochę inne.
- Sonda czyta z karty 4 x 4 x 4 komórki obrazu powietrza i uśrednia je, a komórki ciała pomija. Zalicza dopiero w ustalonym przepływie (`B.sure()`). Kółko to prawdziwy przycisk (`#probe-ring`, 44 px), rusza się palcem, myszą i strzałkami po przekroju.
- Gdy karta nie nadąża, strona sama schodzi na rzadszą siatkę i pomiary zaczynają się od nowa. Testy robią wtedy to, co zwiedzający: mierzą jeszcze raz (`hand.tour` w `tools/verify-ui.js`). Mimo to nie puszczaj obok nich innych zadań na karcie graficznej.
- Progi muszą wychodzić na siatkach 48, 64 i 96. Testy grają telefon na 48, a komputer na tej, którą dobierze karta.
- Przycisk „do warsztatu” (`clay`) robi z kształtu lekcji własny kształt z tą samą wielkością. Warsztat jest ciaśniejszy od tunelu: `seat()` w `clay3d.js` przesuwa kształt na środek, a za duże skrzydło zmniejsza i strona o tym mówi.
- Lekcje 8.1, 8.4 i 9.5 liczą ze wzorów (`flight()`, `carCost()`), tunel pokazuje w nich tylko obraz. Ciąg i opór są tam narysowane 5 razy dłużej i strzałka to mówi.
- Bez WebGPU zamknięte są 24 z 68 pozycji mapy (lekcje 3D i testy rozdziałów, które ich potrzebują), a „Dalej” je omija. Egzamin pyta wtedy tylko o otwarte lekcje.

## Rozdziały 10-12: wzory, siatki, projekty, egzamin

- `rows` w scenie 2D: lekcja sama wybiera liczbę rzędów siatki (11.1). `sound()` i `corner()` w `course.js` to wzory dla 11.4 i 10.3, obraz w 11.4 rysuje strona, a nie tunel.
- Projekt ma pole `own`: `start` to kształt startowy, `h` to wysokość tunelu w metrach. O to, czy kształt stoi na drodze, pytają warunki 12.1 i 12.3 (`floor` w pomiarze). Przycisk „do warsztatu” robi z niego własny kształt, `#project-back` wraca z nim do lekcji i mierzy. Własne kształty zwiedzającego można też wybrać z listy.
- Pomiar startu zostaje w `B.notes`, a `B.grid` pamięta, z ilu komórek pochodzi. Bez tego wizyta w warsztacie kasowała start i nie było z czym porównać.
- Próg w projekcie musi przejść także to, co radzi podpowiedź, a nie tylko przykładowe rozwiązanie z `solve`, na siatkach 48, 64 i 96. Zmierzone warianty: `docs/kurs/zrodla-10-12.md`.
- Nowy kształt startowy najpierw zmierz w wersji poprawionej. W lepkim powietrzu za gruby albo za wąski profil nie niesie i wtedy dobra rada nic nie daje.
- Egzamin (`EXAM`): 20 pytań z całego kursu, zalicza 16. Bierze po jednym z dwóch własnych pytań na rozdział (`E.0`, `E.1`…), resztę z testów, a odpowiedzi tasuje. Zła odpowiedź trafia do tych samych powtórek co w testach.
- **Karta startowa** (`start()` w `academy.js`): pokazuje się przy pierwszym wejściu do Akademii po otwarciu strony. Powrót z innej zakładki prowadzi już prosto do lekcji. Ma przełącznik „Prawdziwy egzamin”, a gdy jest co kasować, także „Wyczyść postęp kursu”. Oba są też na mapie kursu, a przełącznik przed egzaminem.
- **Prawdziwy egzamin** (`real`, domyślnie wyłączony): zadania nie da się pominąć (`bound()`), krok 5 otwiera się dopiero po zadaniu, a egzamin czeka na wszystkie lekcje i testy, które da się tu otworzyć (`missing()`). Kolejność lekcji zostaje dowolna. Pominięta wcześniej lekcja nigdy nie była zaliczona, więc po włączeniu trzeba do niej wrócić. Zadanie już zrobione nie zatrzymuje przy powtórce. Podpowiedź z obliczeniem po dwóch złych wynikach działa jak zawsze.
- Zdany prawdziwy egzamin zapisuje się osobno (`top`), więc późniejszy zwykły z lepszym wynikiem go nie zastąpi. Dyplom ma wtedy złotą ramkę, pieczęć i dopisek w nawiasie pod tytułem. Bez WebGPU dopisek mówi, że to egzamin bez lekcji 3D (`flat`), a taki z lekcjami 3D jest więcej wart.
- **Kasowanie postępu** (`wipeBox()`): dwa pytania, a przy drugim przyciski zamieniają się miejscami, więc dwa szybkie stuknięcia niczego nie skasują. Znikają lekcje, testy, rekordy, powtórki i dyplom. Zostają przełącznik, własne kształty z warsztatu i „Zgadnij”.
- `host.gpu`: przy wczytaniu Akademii strona pyta przeglądarkę o kartę. Gdy WebGPU jest, a karty nie ma, lekcje 3D są od razu zamknięte. Inaczej prawdziwy egzamin czekałby tam na lekcje, których nie da się zrobić.
- Dyplom otwiera się po zdanym egzaminie. Imię wpisuje zwiedzający, zostaje w oknie, a plik PNG powstaje w przeglądarce. Nic nie jest wysyłane.

## Nowa lekcja, krok po kroku

1. Scena, suwaki, warunki, przykładowe rozwiązanie i źródła w `course.js`, a numer lekcji w `CHAPTERS`. Rozdział z `full: true` dostaje też test (`TESTS`).
2. Teksty po polsku i angielsku w `lessons.js` (te same pola w obu językach). Nowy suwak: nazwa w `KNOB`, zapis liczby w `SAY` (`academy.js`).
3. `node tools/verify-course.js 4.2` pokazuje, czy zadanie nie jest zaliczone na starcie, czy da się je zrobić i jakie liczby wychodzą. Dopiero z nich bierz progi i liczby do tekstu.
4. `node tools/verify-ui.js course1` (lekcje do 2.3), `course2` (2.4 do końca rozdziału 3), `course4` do `course11` (po rozdziale), `course12` (projekty, egzamin, dyplom), `course0` (testy, powtórki, mapa, postęp, brak sieci), `start` (karta startowa, prawdziwy egzamin, lepszy dyplom, kasowanie postępu), `layout` (27 rozmiarów ekranu). Każda część trwa około minuty. Lekcja z rysowaniem potrzebuje w tym pliku własnych kresek.
