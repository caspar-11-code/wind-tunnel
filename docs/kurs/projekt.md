# Kurs w Akademii: jak jest zbudowany

Plan całości: `docs/analizy/2027-01-01-kurs-plan.md`. Tu jest to, co potrzebne przy pracy nad kodem. Źródła faktów: `docs/kurs/zrodla-1-3.md` i `docs/kurs/zrodla-4-6.md`.

## Pliki

| Plik | Co w nim jest |
|---|---|
| `lab.js` | laboratorium bez przeglądarki: sondy, opór rozłożony na nacisk i tarcie, wahania śladu, sceny (zwężka, płyta, walec, pudełko, auto, skrzydło, para walców, pomost na sprężynie), wyścig obłoczków, miejsce oderwania powietrza, stół z jednym albo dwoma tunelami |
| `course.js` | lekcje bez tekstów: scena, suwaki, warunki zaliczenia, przykładowe rozwiązanie dla testu, źródła |
| `lessons.js` | teksty lekcji i testów, polskie i angielskie |
| `academy.js` | to, co widać: karta lekcji w pięciu krokach, mapa kursu, wykres, pole na wynik, test, powtórki, rekordy, dźwięk drutu, krótkie zadania |
| `tools/verify-course.js` | dla każdego zadania: nie jest zaliczone na starcie, a przykładowe rozwiązanie je zalicza, na siatce komputera i telefonu |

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
- Postęp: `gt.tunnel.course` = `{ v, done, tests, at, best, again }`. Przy pierwszym wejściu przejmuje stary `gt.tunnel.academy` (`moved()` w `course.js`). Przycisk „usuń dane lokalne” czyści też to, co strona ma w pamięci (`forget()`).
- Test rozdziału jest zaliczony od 4 z 5. Przy słabszym wyniku strona podaje lekcje do powtórki. Nic nie jest zablokowane: mapa prowadzi wszędzie.
- Powtórki: zła odpowiedź w teście trafia do `again` jako `{ "5.1": { d, g } }` (numer pytania liczony od zera, `d` to dzień, `g` odstęp). Wraca po 1, 3 i 7 dniach, po dobrej odpowiedzi odstęp rośnie, po trzeciej pytanie znika, po złej zaczyna od jutra. Na raz najwyżej 10. Nic nie jest wysyłane, przypomnienie widać tylko po wejściu do Akademii.
- Pełne lekcje mają rozdziały 1-6 (32 lekcje). Rozdział 7 i 10 to na razie dotychczasowe krótkie zadania (7.1, 7.2, 7.4, 10.1) pod przyszłymi numerami z planu, 8 i 9 są w budowie.

## Co przyszło z rozdziałami 4-6

- `anew` w scenie: każda zmiana zaczyna od równego wiatru. Potrzebne tam, gdzie powietrze pamięta poprzedni układ: dwa walce (4.5) mają dwa stany i bez tego wynik zależał od drogi.
- `need` w scenie: własna liczba próbek (4.5 potrzebuje 800). `swift`: film idzie szybciej, bo zjawisko rośnie powoli (most w 4.4, około 20 000 kroków).
- `S.kick(kolumna)` popycha powietrze w wybranym miejscu, w 4.5 w szczelinie między walcami. Bez tego ślad potrafił długo stać symetrycznie.
- Skrzydła (rozdziały 5 i 6) stoją przy Re około 150-400. Progi są dobrane do tego tunelu, a prawdziwe liczby lotnicze podajemy osobno i z tym zastrzeżeniem.
- Strzałki sił (`pull`) mają jedną skalę w obu tunelach i biorą ostatnią pewną średnią (`pulled()` w `academy.js`), więc nie migają po zmianie suwaka.
- Widok „Wiry” w lekcjach uśrednia trzy wiersze siatki (`renderField()` w `app.js`), bo przy małej lepkości siatka sama faluje z komórki na komórkę. Piaskownica jest bez zmian.
- Dźwięk drutu (4.2) to ton z WebAudio o wysokości z zadania i cicha oktawa wyżej, dopiero po naciśnięciu przycisku. Trwa około 2 s. Przycisk pojawia się po zaliczeniu całej lekcji.

## Nowa lekcja, krok po kroku

1. Scena, suwaki, warunki, przykładowe rozwiązanie i źródła w `course.js`, a numer lekcji w `CHAPTERS`. Rozdział z `full: true` dostaje też test (`TESTS`).
2. Teksty po polsku i angielsku w `lessons.js` (te same pola w obu językach). Nowy suwak: nazwa w `KNOB`, zapis liczby w `SAY` (`academy.js`).
3. `node tools/verify-course.js 4.2` pokazuje, czy zadanie nie jest zaliczone na starcie, czy da się je zrobić i jakie liczby wychodzą. Dopiero z nich bierz progi i liczby do tekstu.
4. `node tools/verify-ui.js course1` (lekcje do 2.3), `course2` (2.4 do końca rozdziału 3), `course4`, `course5`, `course6` (po rozdziale), `course0` (testy, powtórki, krótkie zadanie, mapa, postęp, brak sieci), `layout` (27 rozmiarów ekranu). Każda część trwa około minuty. Lekcja z rysowaniem potrzebuje w tym pliku własnych kresek.
