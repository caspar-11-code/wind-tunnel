# Stan projektu: Wind Tunnel

Ostatnia zmiana: 2026-12-30. Repozytorium: `C:\Users\hkacp\dev\wind-tunnel` (kopia w OneDrive jest nieaktualna).

## Gdzie jesteśmy

- DONE: wersja 2.3 opublikowana 2026-12-30 (commit c6a91b7), a w niej transza 1, czyli zakładka 3D (beta). Kacper sprawdził ją na komputerze, telefonie i starszym iPadzie: działa płynnie, na telefonie nawet lepiej niż na komputerze.
- IN PROGRESS: wersja 2.4 na gałęzi `krowa-gesi-ekspert`, po uwagach Kacpra: krowa z niespodzianką (ogon, wymiona, język), klucz gęsi, konkretne wartości przy procentach, tryb ekspert z wpisywaniem, zadania 3D w Akademii i „Zgadnij”.
- Tryb „Zgadnij” ma 42 pytania, bez powtórek i z licznikiem poznanych (od wersji 2.2).
- Analiza, pomiary i lista zadań w transzach: `docs/analizy/2026-12-30-tunel-3d.md`.
- Kolejność ustalona z Kacprem: 1 zakładka z kształtami, 2 glina jak w Spore, 2b kanciaste bryły, 3 pliki 3D, potem skany z gotowych aplikacji i realne warunki.
- Następny krok: dokończyć 2.4, publikacja po słowie Kacpra, potem transza 2 (glina).
- Na później (osobne zadanie): Akademia rozbudowana w prawdziwy kurs krok po kroku, najpierw 2D, potem 3D. Opis w tym samym pliku analizy.

## Publikacja

- Push na `main` od razu publikuje stronę. Pliki rozchodzą się około minuty, każdy osobno, więc nowy `index.html` może przez chwilę dostać stary `i18n.js`, a przeglądarka pamięta go 4 godziny.
- Dlatego po większej zmianie: poczekaj, aż pliki na stronie będą zgodne z repozytorium, i drugim commitem podbij same numery `?v=` w `index.html` i `404.html`, a dla `sim3d.js` i `view3d.js` w `open3d()` w `app.js`.

## Jak działa zakładka 3D

- `sim3d.js` to solver (D3Q19, karta graficzna) i kształty z gliny, `view3d.js` to obraz, kamera, sterowanie i dobór siatki. `app.js` doczytuje oba dopiero po wejściu w zakładkę (`open3d`), a `host3d` to wszystko, co widok dostaje od strony.
- Auto mierzy kartę raz (pamięć `gt.tunnel.3d`), a gdy obraz tnie przez pięć sekund, schodzi na rzadszą siatkę i to zapamiętuje.
- Brak WebGPU, awaria karty i brak pamięci mają własne komunikaty (`msg3_…`). Po awarii ponowne kliknięcie zakładki uruchamia tunel od nowa.
- Testy: `node tools/verify-3d.js` (18 s), `node tools/verify-ui.js` (41 s, prawdziwy Chrome), `tools/verify-3d.html` w przeglądarce (17 s na RTX, 71 s na Intelu).
- Lokalnie nie używaj prostego serwera z Pythona: na Windows ucinał pliki powyżej 64 KB. `npx serve .` albo dowolny w Node.
- Podłoga bez tarcia zastępuje ruchomą drogę. Ruchoma ściana wysadzała obliczenia pod autem.

## Jak działa „Zgadnij”

- Bank pytań `QUIZ_BANK` i typy `QTYPES` są w `app.js`, teksty (`q_`, `st_`, `ex_`, `opt_`, `n_`) w `i18n.js`, po polsku i angielsku.
- Runda to 6 pytań rozłożonych na cztery rodziny (ślad, siła nośna, opór, miejsce). Pytanie wraca dopiero, gdy gracz odpowie na wszystkie.
- Poznane pytania pamięta przeglądarka (`gt.tunnel.quiz`, pole `seen`). Liczy się tylko pytanie, na które padła odpowiedź.
- 42 pytania to 7 pełnych rund. Przy dokładaniu trzymaj wielokrotność 6, a w każdej rodzinie co najmniej tyle pytań, ile rund, i najwyżej dwa razy tyle.
- Po zmianie pytań albo solvera uruchom `node tools/verify-quiz.js` (około 35 s). Czyta bank wprost z `app.js`.

## Decyzje

- Odpowiedź musi wynikać z solvera na obu siatkach (232x116 i 164x82), i w chwili werdyktu, i później.
- Odrzucone: „profil tyłem do wiatru”. Model przy małej liczbie Reynoldsa daje mniejszy opór tyłem, czyli odwrotnie niż prawdziwe skrzydło.
- Poprawione: elipsa 75/8 miała wpisaną ścieżkę wirową, a jej ślad jest gładki. Usunięte: walec 85/12, bo na telefonie ledwo drgał.
- Dwa walce różnej grubości muszą stać daleko od siebie (`off`), bo ślad grubego rozkołysuje cienki.
