# Kurs w Akademii: jak jest zbudowany

Plan całości: `docs/analizy/2027-01-01-kurs-plan.md`. Tu jest to, co potrzebne przy pracy nad kodem. Źródła faktów: `docs/kurs/zrodla-1-3.md`.

## Pliki

| Plik | Co w nim jest |
|---|---|
| `lab.js` | laboratorium bez przeglądarki: sondy, opór rozłożony na nacisk i tarcie, wahania śladu, sceny (zwężka, płyta, walec, pudełko, auto), stół z jednym albo dwoma tunelami |
| `course.js` | lekcje bez tekstów: scena, suwaki, warunki zaliczenia, przykładowe rozwiązanie dla testu, źródła |
| `lessons.js` | teksty lekcji i testów, polskie i angielskie |
| `academy.js` | to, co widać: karta lekcji w pięciu krokach, mapa kursu, wykres, pole na wynik, test, stare krótkie zadania |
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
- Postęp: `gt.tunnel.course` = `{ v, done, tests, at, best }`. Przy pierwszym wejściu przejmuje stary `gt.tunnel.academy` (`moved()` w `course.js`). Przycisk „usuń dane lokalne” czyści też to, co strona ma w pamięci (`forget()`).
- Test rozdziału jest zaliczony od 4 z 5. Przy słabszym wyniku strona podaje lekcje do powtórki. Nic nie jest zablokowane: mapa prowadzi wszędzie.
- Pełne lekcje mają rozdziały 1-3. Rozdziały 4-7 to na razie dotychczasowe krótkie zadania pod przyszłymi numerami z planu.

## Nowa lekcja, krok po kroku

1. Scena, suwaki, warunki, przykładowe rozwiązanie i źródła w `course.js`, a numer lekcji w `CHAPTERS`. Rozdział z `full: true` dostaje też test (`TESTS`).
2. Teksty po polsku i angielsku w `lessons.js` (te same pola w obu językach). Nowy suwak: nazwa w `KNOB`, zapis liczby w `SAY` (`academy.js`).
3. `node tools/verify-course.js 4.2` pokazuje, czy zadanie nie jest zaliczone na starcie, czy da się je zrobić i jakie liczby wychodzą. Dopiero z nich bierz progi i liczby do tekstu.
4. `node tools/verify-ui.js course1` (lekcje do 2.3), `course2` (od 2.4), `course3` (testy, krótkie zadania, mapa, postęp, brak sieci), `layout` (27 rozmiarów ekranu). Każda część trwa poniżej minuty.
