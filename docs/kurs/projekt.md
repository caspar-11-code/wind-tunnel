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
- Powietrze w scenach 3.1, 3.3, 3.4 i 3.6 jest rzadsze niż na suwakach (lepkość 0,0015 i mniej w jednostkach siatki), bo dopiero tam opór rośnie z kwadratem prędkości.
- Ciśnienie sondy liczymy od niezakłóconego wiatru przed ciałem, tak że prędkość do kwadratu plus ciśnienie daje tam dokładnie 1 (`still()` w `lab.js`).
- Pełne lekcje mają rozdziały 1-3. Rozdziały 4-7 to na razie dotychczasowe krótkie zadania pod przyszłymi numerami z planu.
