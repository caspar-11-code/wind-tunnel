# Stan projektu: Wind Tunnel

Ostatnia zmiana: 2026-12-30. Repozytorium: `C:\Users\hkacp\dev\wind-tunnel` (kopia w OneDrive jest nieaktualna).

## Gdzie jesteśmy

- DONE: wersja 2.3 opublikowana 2026-12-30 (commit c6a91b7), a w niej transza 1, czyli zakładka 3D (beta). Kacper sprawdził ją na komputerze, telefonie i starszym iPadzie: działa płynnie, na telefonie nawet lepiej niż na komputerze.
- DONE: wersja 2.4 opublikowana 2026-12-30 (commity 49c26ef i 9b401f4), sprawdzona na działającej stronie w Chrome na komputerze. W środku: krowa z niespodzianką (ogon, wymiona, język), klucz gęsi, prawdziwe jednostki przy procentach, tryb ekspert z wpisywaniem, 12 pytań 3D w „Zgadnij”, rozdział 6 Akademii w 3D. Czeka na próbę Kacpra na telefonie i iPadzie.
- TODO, drobne: w zakładce 3D gęsi widać prawie z boku, więc zasłaniają je strzałki i przekrój. Pomysł: po wybraniu gęsi kamera z góry, jak w zadaniu 18.
- Tryb „Zgadnij” ma 42 pytania 2D i 12 pytań 3D, bez powtórek i z licznikiem poznanych, osobnym dla każdej talii. Akademia ma 18 zadań w sześciu rozdziałach (bez WebGPU 15 w pięciu).
- Analiza, pomiary i lista zadań w transzach: `docs/analizy/2026-12-30-tunel-3d.md`.
- Kolejność ustalona z Kacprem: 1 zakładka z kształtami, 2 glina jak w Spore, 2b kanciaste bryły, 3 pliki 3D, potem skany z gotowych aplikacji i realne warunki.
- Następny krok: uwagi Kacpra po próbie 2.4, potem transza 2 (glina jak w Spore).
- Na później (osobne zadanie): Akademia rozbudowana w prawdziwy kurs krok po kroku, najpierw 2D, potem 3D. Opis w tym samym pliku analizy.

## Publikacja

- Push na `main` od razu publikuje stronę. Pliki rozchodzą się około minuty, każdy osobno, więc nowy `index.html` może przez chwilę dostać stary `i18n.js`, a przeglądarka pamięta go 4 godziny.
- Dlatego po większej zmianie: poczekaj, aż pliki na stronie będą zgodne z repozytorium, i drugim commitem podbij same numery `?v=` w `index.html` i `404.html`, a dla `sim3d.js`, `loose3d.js` i `view3d.js` w `open3d()` w `app.js`.

## Jak działa zakładka 3D

- `sim3d.js` to solver (D3Q19, karta graficzna) i kształty z gliny, `loose3d.js` to dyndające części krowy, `view3d.js` to obraz, kamera, sterowanie i dobór siatki. `app.js` doczytuje je dopiero po wejściu w zakładkę (`open3d`), a `host3d` to wszystko, co widok dostaje od strony.
- Auto mierzy kartę raz (pamięć `gt.tunnel.3d`), a gdy obraz tnie przez pięć sekund, schodzi na rzadszą siatkę i to zapamiętuje.
- Brak WebGPU, awaria karty i brak pamięci mają własne komunikaty (`msg3_…`). Po awarii ponowne kliknięcie zakładki uruchamia tunel od nowa.
- Części kształtu z `flow: true` widzi tylko powietrze, z `skin: true` tylko obraz. Dyndające części (`loose`) są czystą zabawą i nie zmieniają przepływu ani odczytów.
- Wybór siatki kliknięty w trakcie budowania innej czeka na swoją kolej (`wanted` w `view3d.js`). Gdy karta nie nadąża i werdykt w pytaniu 3D zapada po 20 s, liczb nie pokazujemy (`quiz.late`).
- Kilka ciał naraz (gęsi, pary w pytaniach): kształt ma `apart`, czyli środki ciał, a `measure()` oddaje siły każdego osobno.
- Sceny z pytań i zadań idą przez `three.show()`, a `three.back()` oddaje zwiedzającemu jego własne ustawienia.
- Testy: `node tools/verify-3d.js` (około 20 s), `node tools/verify-loose.js` (8 s), `node tools/verify-ui.js` (około 70 s, a gdy inne programy zajmują kartę, do 150 s; prawdziwy Chrome; część osobno: `verify-ui.js tasks`), `tools/verify-3d.html` w przeglądarce (19 s na RTX, 52 s na Intelu), `tools/verify-3d.html#quiz` dla pytań i zadań 3D (16 s na RTX).
- Lokalnie nie używaj prostego serwera z Pythona: na Windows ucinał pliki powyżej 64 KB. `npx serve .` albo dowolny w Node.
- Podłoga bez tarcia zastępuje ruchomą drogę. Ruchoma ściana wysadzała obliczenia pod autem.

## Jak działa „Zgadnij”

- Bank pytań `QUIZ_BANK` i typy `QTYPES` są w `app.js`, teksty (`q_`, `st_`, `ex_`, `opt_`, `n_`) w `i18n.js`, po polsku i angielsku.
- Runda to 6 pytań rozłożonych na cztery rodziny (ślad, siła nośna, opór, miejsce). Pytanie wraca dopiero, gdy gracz odpowie na wszystkie.
- Poznane pytania pamięta przeglądarka (`gt.tunnel.quiz`, pole `seen`). Liczy się tylko pytanie, na które padła odpowiedź.
- 42 pytania to 7 pełnych rund. Przy dokładaniu trzymaj wielokrotność 6, a w każdej rodzinie co najmniej tyle pytań, ile rund, i najwyżej dwa razy tyle.
- Po zmianie pytań albo solvera uruchom `node tools/verify-quiz.js` (około 35 s). Czyta bank wprost z `app.js`.

## Pytania 3D i rozdział 6

- Bank `QUIZ3_BANK` i typy `QTYPES3` są w `app.js`, zaraz za bankiem 2D. 12 pytań to dwie pełne rundy, przy dokładaniu trzymaj wielokrotność 6.
- Po zmianie pytań, kształtów albo solvera otwórz `tools/verify-3d.html#quiz` (inne siatki: `#quiz,48,64,96`). Sprawdza odpowiedzi w tym samym oknie czasu co gra i progi zadań 16 i 17.
- Odrzucone: auto kontra bolid, bo wyniki są za blisko siebie. Kropla kontra kula wymaga najmocniejszego wiatru i lepkości 0.

## Jednostki i tryb ekspert

- Skala: najmocniejszy wiatr to 1 m/s, tunel ma 10 cm wysokości (tunel 2D na telefonie 7 cm). Z tego wynika lepkość w mm²/s, więc prędkość, lepkość i liczba Reynoldsa zgadzają się ze sobą. Stałe `MS`, `TUNNEL_MM` i `CELL_MM` są w `app.js`.
- Zwykłe powietrze (15 mm²/s) mieści się w zakresie tunelu 3D, w 2D nie (tam od 115 mm²/s).
- Tryb ekspert włącza klasa `expert` na `<html>`, pamięć `gt.tunnel.expert`. Wartość spoza zakresu ustawia najbliższą możliwą i zaznacza pole na czerwono.

## Decyzje

- Odpowiedź musi wynikać z solvera na obu siatkach (232x116 i 164x82), i w chwili werdyktu, i później.
- Odrzucone: „profil tyłem do wiatru”. Model przy małej liczbie Reynoldsa daje mniejszy opór tyłem, czyli odwrotnie niż prawdziwe skrzydło.
- Poprawione: elipsa 75/8 miała wpisaną ścieżkę wirową, a jej ślad jest gładki. Usunięte: walec 85/12, bo na telefonie ledwo drgał.
- Dwa walce różnej grubości muszą stać daleko od siebie (`off`), bo ślad grubego rozkołysuje cienki.
- Fizyka ogona, wymion i języka to własny mały plik zamiast biblioteki (2026-12-30): około 40 punktów, ćwierć milisekundy na klatkę. Gotowe silniki są wielokrotnie większe, a strona obiecuje „bez zależności”.
- Przy starcie zakładki 3D stoi auto, krowa jest niespodzianką z gwiazdką (Kacper, 2026-12-30).
