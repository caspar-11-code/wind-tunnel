# Stan projektu: Wind Tunnel

Ostatnia zmiana: 2026-12-28. Repozytorium: `C:\Users\hkacp\dev\wind-tunnel` (kopia w OneDrive jest nieaktualna).

## Gdzie jesteśmy

- DONE: wersja 2.2 opublikowana (commit 5fabaa8). Tryb „Zgadnij” ma 42 pytania zamiast 20, bez powtórek i z licznikiem poznanych pytań.
- Następny krok: brak otwartych zadań.

## Publikacja

- Push na `main` od razu publikuje stronę. Pliki rozchodzą się około minuty, każdy osobno, więc nowy `index.html` może przez chwilę dostać stary `i18n.js`, a przeglądarka pamięta go 4 godziny.
- Dlatego po większej zmianie: poczekaj, aż pliki na stronie będą zgodne z repozytorium, i drugim commitem podbij same numery `?v=` w `index.html` i `404.html`.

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
