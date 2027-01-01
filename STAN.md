# Stan projektu: Wind Tunnel

Ostatnia zmiana: 2027-01-01. Repozytorium: `C:\Users\hkacp\dev\wind-tunnel` (kopia w OneDrive jest nieaktualna).

## Gdzie jesteśmy

- DONE: wersja 2.3 opublikowana 2026-12-30 (commit c6a91b7), a w niej transza 1, czyli zakładka 3D (beta). Kacper sprawdził ją na komputerze, telefonie i starszym iPadzie: działa płynnie, na telefonie nawet lepiej niż na komputerze.
- DONE: wersja 2.4 opublikowana 2026-12-30 (commity 49c26ef i 9b401f4), sprawdzona na działającej stronie w Chrome na komputerze. W środku: krowa z niespodzianką (ogon, wymiona, język), klucz gęsi, prawdziwe jednostki przy procentach, tryb ekspert z wpisywaniem, 12 pytań 3D w „Zgadnij”, rozdział 6 Akademii w 3D. Czeka na próbę Kacpra na telefonie i iPadzie.
- DONE: wersja 2.5 opublikowana 2026-12-30 (commity 1f64b9b i d4e4ad9), sprawdzona na działającej stronie w Chrome na komputerze i w widoku telefonu, po polsku i angielsku. Czeka na próbę Kacpra na telefonie i iPadzie. W środku: gęsi z góry i zmiany na prowadzeniu, duże zakresy w trybie ekspert (do 100 m/s), współczynnik i siła w nawiasach przy oporze i sile nośnej, m/s na skali kolorów, podpis krowy „szalona”, trzy poprawki pomiaru w 3D (niżej) i dwa wymienione pytania 3D.
- DONE: wersja 2.6, czyli transze 2 i 2b (własne kształty w zakładce 3D), opublikowana 2026-12-31 (commity 2fc79d9 i c5e2d6e), sprawdzona na działającej stronie w Chrome na komputerze i w widoku telefonu, po polsku i angielsku: bryły, rysunek, zapis pliku na dysk i wczytanie, link, szerokie suwaki. Czeka na próbę Kacpra na telefonie i iPadzie. W środku: przesuwanie i rozciąganie części, dolepianie, lustro, cofanie, 12 własnych kształtów w przeglądarce, link z całym kształtem, przerabianie gotowych kształtów, a od 2026-12-31 także kostka, walec, stożek, klin i skrzydło, obracanie części, rysowanie z boku i wyciąganie albo obracanie rysunku w bryłę, zapis do pliku i wczytanie, suwaki o szerokim zakresie i dowolne rysowanie w trybie ekspert, porównania wiatru i lepkości pod suwakami. Mysz, dotyk i klawiatura, PL i EN. Sprawdzone w Chrome na komputerze (RTX i Intel) i w widoku telefonu. Nie sprawdzone na prawdziwym telefonie i iPadzie.
- DONE: wersja 2.7, czyli transza 2c, opublikowana 2026-12-31 (commity ff5d8e2 i 80ef59d), sprawdzona na działającej stronie w Chrome na komputerze (PL) i w układzie telefonu (EN): gęstość dymu, rysunek z góry, droga i powietrze z cofaniem, nazwa w linku i w pliku, podpowiedź o zwykłym powietrzu w 2D i 3D. W środku: suwak gęstości linii dymu w 3D, przełącznik „na drodze albo w powietrzu”, nazwy kształtów (lista, plik, link), rysowanie z boku, z góry i z przodu, podpowiedź „ten sam przepływ w zwykłym powietrzu”. Solver bez zmian. Czeka na próbę Kacpra na telefonie i iPadzie.
- DONE: wersja 2.8, dopracowane modele, opublikowana 2026-12-31 (commity 224a2f0 i da21d6a), sprawdzona na działającej stronie w Chrome na komputerze (PL, RTX) i w układzie telefonu (EN, Intel): 9 kafelków i krowa, dokładny obraz każdego modelu z osobnego wątku po 0,3-1,6 s, kształt z linku. W środku: auto, bolid, gęsi i krowa z detalami, nowe ciężarówka, awionetka i odrzutowiec. Testy przechodzą, pytania 3D sprawdzone na RTX (siatki 48, 64, 96 i 128) i na Intelu (48 i 64). Decyzje i pomiary: `docs/analizy/2026-12-31-modele.md`. Czeka na próbę Kacpra na telefonie i iPadzie.
- Kacper wypróbował 2.8 na tablecie i telefonie (2026-12-31): wszystko działa.
- DONE: wersja 2.9 opublikowana 2026-12-31 (commity 25e4797 i b262a10), sprawdzona na działającej stronie w Chrome na komputerze (PL, RTX) i w układzie telefonu (EN, Intel): docisk bolidu, wczytanie STL, OBJ i GLB z teksturą, obrót, modele po ponownym wejściu, zaokrąglone krawędzie, stary link. Czeka na próbę Kacpra na telefonie i iPadzie. W środku: poprawione siły, pojedyncze krawędzie w glinie, modele z plików. Opis, pomiary i to, czego nie sprawdzono: `docs/analizy/2026-12-31-pliki-3d.md`.
- DONE: wersja 3.0, prawdziwa skala i to, co się rusza, opublikowana 2026-12-31 (commity 5645706 i 9224b8c), sprawdzona na działającej stronie w Chrome na komputerze (PL, RTX) i w układzie telefonu (EN, Intel): przyciski prędkości i wielkości w 2D i 3D, koła, śmigło, silniki, zatrzymanie, stary link z nową skalą, „Zgadnij” przy małym modelu. Czeka na próbę Kacpra na telefonie i iPadzie. W środku: km/h albo m/s i prawdziwa wielkość albo mały model po jednym kliknięciu (2D i 3D zgodne), toczące się koła z udziałem w oporze, śmigło z ciągiem i skręconym powietrzem, silniki, które wciągają i wyrzucają powietrze, przełącznik „W ruchu / Zatrzymane”, dopracowane gęsi, odrzutowiec, auto i bolid. Decyzje, pomiary, źródła i to, czego nie sprawdzono: `docs/analizy/2026-12-31-skala-i-ruch.md`.
- DONE: wersja 3.1 opublikowana 2027-01-01 (commity 3b2b9ba i d0c393c), sprawdzona na działającej stronie w Chrome na komputerze (PL, RTX) i w układzie telefonu (EN, Intel). Czeka na próbę Kacpra na telefonie i iPadzie. W środku: piąta szprycha w kołach auta, wiatr w trybie ekspert do 1000 km/h. Opis i testy: rozdział 9 w `docs/analizy/2026-12-31-skala-i-ruch.md`.
- DONE: wersja 4.0, cały kurs w Akademii (transze A-D, rozdziały 1-12), opublikowana 2027-01-01 (commity f58baf1 i 5eed968), sprawdzona na działającej stronie w Chrome na komputerze (PL, RTX) i w układzie telefonu (EN, Intel): 11 lekcji z rozdziałów 1, 2, 4, 5, 7 i 9-12, dwa projekty z warsztatem, egzamin niezdany i zdany, dyplom, mapa, przejęcie postępu z 3.1, piaskownica, „Zgadnij” i zakładka 3D. Czeka na próbę Kacpra na telefonie i iPadzie. W środku: 56 lekcji w pięciu krokach (Zgadnij, Sprawdź, Zrozum, Zrób, Pamiętaj), 11 testów i egzamin z dyplomem, razem 68 pozycji na mapie.
  - Rozdziały 1-6 (32 lekcje, tunel 2D): sonda, dwa tunele obok siebie, pomiary z wykresem, zadania rachunkowe, rysowanie z rekordem, śpiewający drut z dźwiękiem, most Tacoma, wyścig obłoczków, projekt skrzydła, powtórki złych odpowiedzi po 1, 3 i 7 dniach, przejęcie starego postępu.
  - Rozdziały 7-9 (13 lekcji w tunelu 3D, `lab3.js`): krowa na wietrze, wiry za skrzydłem, długie i krótkie skrzydła, klucz gęsi, cztery siły, śmigło, silnik odrzutowy, ciąg w locie, ciśnienie na aucie, furgon z zaokrąglonym przodem i ogonem, koła, boczny wiatr, energia na 100 km. Sonda na przekroju, strzałki sił, przycisk do warsztatu gliny.
  - Rozdziały 10-12 (11 lekcji): cena docisku, bolid w tunelu, przyczepność w zakręcie, tylne skrzydło z płytami, siatka, ściany tunelu, dlaczego nasze auto ma za duży opór, szybkość dźwięku. Potem trzy projekty w warsztacie (oszczędny pojazd, szybowiec, bolid), które tunel porównuje z kształtem startowym, egzamin (20 pytań, zalicza 16) i dyplom jako obraz PNG (`diploma.js`). Imię na dyplomie i plik nie opuszczają urządzenia.
  - Zmiany wobec planu: 9.2 nazywa się „Najpierw przód, potem tył” (szczegóły w `docs/kurs/zrodla-7-9.md`). W projektach progi są dobrane tak, żeby przechodziło też to, co radzi podpowiedź, na siatkach 48, 64 i 96 (`docs/kurs/zrodla-10-12.md`).
  - Plan: `docs/analizy/2027-01-01-kurs-plan.md`, budowa: `docs/kurs/projekt.md`, źródła: `docs/kurs/zrodla-1-3.md`, `zrodla-4-6.md`, `zrodla-7-9.md`, `zrodla-10-12.md`.
  - Testy z 2027-01-01: wszystko przechodzi. `verify-ui.js` w całości (685 sprawdzeń, 12 minut), `verify-course.js` (56 lekcji, z lekcji 3D tylko rachunki i kształty), `verify-3d.js`, `verify-clay.js`, `verify-loose.js`, `verify-model.js`, `verify-wide.js`, `verify-quiz.js`, a na karcie NVIDIA i Intel `tools/verify-3d.html#moves`, `#forces` i `#quiz` (na Intelu bez dwóch najdłuższych prób `#moves` na siatce 96, na NVIDII wszystkie). Lekcje 3D i projekty zagrane na siatkach 48, 64 i 96, po polsku i angielsku, na ekranie komputera i telefonu. Wszystkie 88 odnośników do źródeł się otwiera.
  - Nie sprawdzono: prawdziwego telefonu i iPada, dźwięku na słuch, wydruku dyplomu, zgodności z podstawą programową fizyki w liceum (dokumentu nie udało się otworzyć).
- IN PROGRESS: wersja 4.1 na gałęzi `akademia-41`. Kacper kazał opublikować ją od razu po testach (2027-01-01).
  - Akademia zaczyna się kartą startową: przełącznik „Prawdziwy egzamin” (bez pomijania zadań, egzamin po wszystkich lekcjach i testach), złoty dyplom z dopiskiem w nawiasie, kasowanie postępu z dwoma pytaniami. Zasady: rozdział o egzaminie w `docs/kurs/projekt.md`.
  - Krowa zakłada lotnicze gogle od 60 km/h i zdejmuje je, gdy wiatr słabnie (`goggles` w `shapes3d.js`, `worn` w `loose3d.js`). Przy małym modelu, czyli w Akademii i „Zgadnij”, wiatr jest za słaby, więc gogli tam nie ma.
  - Ogon i język: im mocniejszy wiatr, tym mocniej się odchylają, szybciej i szerzej trzepoczą (`quick`, `lash`, `blow` w `loose3d.js`). Przy 33 km/h zwisają, przy 100 km/h leżą prawie poziomo. W trybie ekspert rosną jeszcze do około 160 km/h.
  - Na urządzeniu z WebGPU, ale bez karty, lekcje 3D są zamknięte od razu po wczytaniu (`host.gpu`).
  - Testy z 2027-01-01: wszystko przechodzi. `verify-ui.js` w całości (708 sprawdzeń, 12 minut; dwa nowe lub stare sprawdzenia poprawione i powtórzone), `verify-course.js`, `verify-3d.js`, `verify-loose.js`, `verify-clay.js`, `verify-model.js`, `verify-wide.js`, `verify-quiz.js`. Nowa część `start` gra kartę startową, prawdziwy egzamin i kasowanie na komputerze i telefonie.
  - Poprawiony test, nie strona: „the picture fills the tunnel” w 11.4 brał kolor z jednego piksela i w co piątej chwili trafiał w krąg dźwięku. Nieznana nazwa części w `verify-ui.js` kończy się teraz błędem, a nie napisem „All checks passed”.
  - Nie sprawdzono: prawdziwego telefonu i iPada.
- Przy okazji naprawiony tunel 2D w piaskownicy: po przesunięciu suwaka wiatru opór był do czasu restartu nawet o ćwierć za mały albo o połowę za duży, bo stary wiatr zostawał w tunelu. Teraz nowy wiatr obejmuje od razu całe powietrze (`scaleFlow()` w `sim.js`). W 3D ten ślad to 4-6%, zostawiony na później.
- Tryb „Zgadnij” ma 42 pytania 2D i 12 pytań 3D, bez powtórek i z licznikiem poznanych, osobnym dla każdej talii. Akademia ma 68 pozycji w dwunastu rozdziałach (bez WebGPU 44).
- Analiza, pomiary i lista zadań w transzach: `docs/analizy/2026-12-30-tunel-3d.md`.
- Kolejność ustalona z Kacprem: 1 zakładka z kształtami, 2 glina jak w Spore, 2b kanciaste bryły, 2c dodatki do własnych kształtów, 3 pliki 3D, potem skany z gotowych aplikacji i realne warunki.
- Następny krok: uwagi Kacpra do kursu po próbie na telefonie i iPadzie. Później: skany z gotowych aplikacji (`docs/analizy/2026-12-30-tunel-3d.md`).

## Publikacja

- Push na `main` od razu publikuje stronę. Pliki rozchodzą się około minuty, każdy osobno, więc nowy `index.html` może przez chwilę dostać stary `i18n.js`, a przeglądarka pamięta go 4 godziny.
- Dlatego po większej zmianie: poczekaj, aż pliki na stronie będą zgodne z repozytorium, i drugim commitem podbij same numery `?v=` w `index.html` i `404.html`, a dla plików zakładki 3D w liście `FILES3` w `app.js`. Po wersji 4.0 są to: styles 31, i18n 26, scale 2, sim 21, app 48, shapes3d 10, sim3d 14, move3d 6, loose3d 4, clay3d 10, pad3d 6, model3d 2, load3d 6, build3d 12, view3d 20, mesh3d 4, a pliki Akademii (lista `FILESA`: lab, lab3, course, lessons, diploma, academy) wszystkie 2.
- Po pushu sprawdź `git ls-remote origin refs/heads/main`. Przy 2.8 połączenie zerwało się w trakcie, git napisał „Everything up-to-date”, a na GitHubie nadal był stary commit. Pomogło zwykłe powtórzenie.
- Cloudflare dokleja na końcu `index.html` i `404.html` własny skrypt (`__CF$cv$params`). Przy porównywaniu strony z repozytorium trzeba go pominąć. Nasza polityka bezpieczeństwa go blokuje, stąd jeden komunikat w konsoli.

## Jak działa zakładka 3D

- `sim3d.js` to solver (D3Q19, karta graficzna) i to, z czego są kształty, `shapes3d.js` to opisy gotowych kształtów, `mesh3d.js` to osobny wątek, który liczy dokładną siatkę obrazu (`refine()` w `view3d.js`), `loose3d.js` to dyndające części krowy, `view3d.js` to obraz, kamera, sterowanie i dobór siatki. `app.js` doczytuje je dopiero po wejściu w zakładkę (`open3d`), a `host3d` to wszystko, co widok dostaje od strony.
- Auto mierzy kartę raz (pamięć `gt.tunnel.3d`), a gdy obraz tnie przez pięć sekund, schodzi na rzadszą siatkę i to zapamiętuje.
- Brak WebGPU, awaria karty i brak pamięci mają własne komunikaty (`msg3_…`). Po awarii ponowne kliknięcie zakładki uruchamia tunel od nowa.
- Części kształtu z `flow: true` widzi tylko powietrze, z `skin: true` tylko obraz. Dyndające części (`loose`) są czystą zabawą i nie zmieniają przepływu ani odczytów.
- Wybór siatki kliknięty w trakcie budowania innej czeka na swoją kolej (`wanted` w `view3d.js`). Gdy karta nie nadąża i werdykt w pytaniu 3D zapada po 20 s, liczb nie pokazujemy (`quiz.late`).
- Kilka ciał naraz (gęsi, pary w pytaniach): kształt ma `apart`, czyli środki ciał, a `measure()` oddaje siły każdego osobno.
- Sceny z pytań i zadań idą przez `three.show()`, a `three.back()` oddaje zwiedzającemu jego własne ustawienia.
- Testy: `node tools/verify-3d.js` (około 20 s), `node tools/verify-loose.js` (8 s), `node tools/verify-ui.js` (z całym kursem około 12 minut, więc po małej zmianie puść tylko jej część, na przykład `verify-ui.js course7`; prawdziwy Chrome, najwyżej dwie części 3D naraz, przy sześciu przeglądarkach lekcje nie zdążały zebrać pomiarów), `tools/verify-3d.html` w przeglądarce (19 s na RTX, 52 s na Intelu), `tools/verify-3d.html#quiz` dla pytań i zadań 3D (48, 64 i 96: 63 s na RTX, 48 i 64: 77 s na Intelu, sama 128: 106 s na RTX), `tools/verify-3d.html#limits` dla dużych zakresów (25 s na RTX, na Intelu `#limits,48` 30 s).
- Lokalnie nie używaj prostego serwera z Pythona: na Windows ucinał pliki powyżej 64 KB. `npx serve .` albo dowolny w Node.
- Siła w 3D to średnia z dwóch ostatnich kroków (`measure()` w `sim3d.js`). Przy rzadkim powietrzu siła skacze między krokiem parzystym i nieparzystym, na siatce 48 nawet o 44%. Wersja 2.4 mierzyła jeden krok, więc bywała przesunięta.
- W szczelinie szerokiej na jedną komórkę (między kołem a nadwoziem bolidu) powietrze nie płynie w poprzek (`SLIT` w `sim3d.js`). Bez tego pęd odbijał się tam bez końca i przesuwał opór. Od 2.9 zamknięte są też przejścia na ukos między komórkami, które stykają się tylko krawędzią (`ASLANT`).
- Gęsi: kształt ma `flock: true`, zmiany liczy `flock()` w `loose3d.js` (co 11 s, zmiana trwa 5 s). Tylko w zakładce 3D, nigdy w pytaniach i zadaniach. W czasie zmiany pomiar siły czeka.
- Nowy gotowy kształt: opis w `shapes3d.js` (limity są na górze pliku), ikona `s-…` i kafelek w `index.html`, nazwa `sh3_…` w `i18n.js`, listy kształtów w `tools/verify-clay.js`, `tools/verify-ui.js` i `tools/verify-3d-gpu.js`. Części cieńsze niż komórka (0,0105 połowy grubości) dostają zastępstwo `flow: true`, a same są `skin: true`. Nie zostawiaj w środku wnęk wysokich na jedną komórkę.
- Dym: `SMOKING` i `LINES` w `view3d.js`. Liczba linii jest w `gt.tunnel.3d` jako `lines`. Gdy karta nie nadąża przy ponad 108 liniach, strona prosi o mniej linii (`lines-note`) i nie rusza siatki.
- Co się rusza: `move3d.js`. `drive()` dostaje maskę i dokłada listę liczb, które solver dodaje do powietrza przed każdym krokiem (`built.moves`). Koła znajduje samo (`wheels()`), śmigło i silniki są w opisie kształtu (`engines`), a części z polem `on` obracają się na obrazie. `ctl.works` to przełącznik, w pytaniach i zadaniach wszystko zawsze pracuje. Komórki z `THICK` (przed wlotem silnika) mają bardziej lepkie powietrze.
- Testy ruchu: `tools/verify-3d.html#moves` (siatka 48: 17 s na RTX, 36 s na Intelu; część osobno: `#moves,96,wheels`, `plane` albo `jet`) i część `make no air` w `verify-3d.js`.
- Podłoga bez tarcia zastępuje ruchomą drogę. Ruchoma ściana wysadzała obliczenia pod autem.

## Jak działa glina

- `clay3d.js` to sam model (części, granice, lustro, tekst kształtu, skóra liczona po kawałku), bez strony. `build3d.js` to warsztat: gesty, uchwyty, klawisze, bryły, lista kształtów, link i pliki. `pad3d.js` to szkicownik, czyli szyba nad obrazem widzianym z boku, z góry albo z przodu. `view3d.js` daje im obraz i powietrze przez obiekt `env`. Decyzje i pomiary: `docs/analizy/2026-12-31-glina.md`.
- Własne kształty są w pamięci przeglądarki `gt.tunnel.clay` (najwyżej 12), każdy jako tekst wersji 1. Ten sam tekst jest w linku po `#3d=`, a nazwa po `&n=`. Format musi się otwierać zawsze: wzorcowe teksty trzyma `tools/clay-links.json`. Kolejność `KINDS` jest częścią formatu, nowe rodzaje tylko na końcu. Ten sam tekst jest w pliku JSON (`format: "wind-tunnel-clay"`).
- Rysunki to rodzaje `cut` (wyciągnięty) i `spin` (obrócony), z polem `draw`. Klin i stożek to gotowe rysunki. `table()` w `sim3d.js` liczy rysunek raz do tabeli odległości. Limity: 8 obrysów, 96 punktów, 500 w całym kształcie.
- Kształt z linku przy pełnej liście pokazuje się jako gość i nie jest zapisany. Kopia gotowego kształtu, w której nic nie zmieniono, znika po „Gotowe”.
- Pod palcem skóra odświeża się w każdej klatce tylko tam, gdzie coś się zmieniło. Gdy trwa to ponad 20 ms, na czas ruchu wchodzi grubsza siatka (`mold.draft`). Powietrze dostaje kształt w trzech krokach (`breathe()`), a po puszczeniu dokładnie (`stamp()`).
- Testy: `node tools/verify-clay.js` (około 15 s, z liczbą na końcu inna seria losowa) i `node tools/verify-ui.js clay draw own` (około 80 s, `draw` to bryły, rysunki i pliki, `own` to nazwy, droga i powietrze, trzy kierunki rysowania, linie dymu i podpowiedź o powietrzu).

## Jak działają modele z plików

- `model3d.js` czyta pliki i przygotowuje kształt (pola odległości dla czterech siatek, obraz, miniatura). Ten sam plik działa jako osobny wątek, skrypt strony i moduł Node; `serve()` odpowiada w wątku i na stronie tak samo. `load3d.js` to kafelki, panel `#model-box` i pamięć IndexedDB `gt.tunnel` (magazyny `models` i `meshes`, najwyżej 8 modeli).
- Kształt z pliku ma pole `model` i trafia do `T.SHAPES` pod kluczem `model…`. `view3d.js` daje dla niego `env.swell()` (sam obraz w innej wielkości), `env.renew()` i `env.scrap()`.
- Życzenia z panelu zbierają się w `again()`: w trakcie liczenia czeka najwyżej jedno, zawsze najnowsze.
- Testy: `node tools/verify-model.js` (około 50 s; części `bodies ready files damage look` można puścić obok siebie) i `node tools/verify-ui.js models rims` (około 40 s).
- Wszystkie siatki dzielą jeden zestaw krążków w cienkich ścianach (`middle` w `prepare()`), układany od najgęstszej siatki do najrzadszej. Po zmianie próbkowania sprawdź test z długimi trójkątami (`slivers`) i czas na prawdziwych plikach CAD.

## Jak działa „Zgadnij”

- Bank pytań `QUIZ_BANK` i typy `QTYPES` są w `app.js`, teksty (`q_`, `st_`, `ex_`, `opt_`, `n_`) w `i18n.js`, po polsku i angielsku.
- Runda to 6 pytań rozłożonych na cztery rodziny (ślad, siła nośna, opór, miejsce). Pytanie wraca dopiero, gdy gracz odpowie na wszystkie.
- Poznane pytania pamięta przeglądarka (`gt.tunnel.quiz`, pole `seen`). Liczy się tylko pytanie, na które padła odpowiedź.
- 42 pytania to 7 pełnych rund. Przy dokładaniu trzymaj wielokrotność 6, a w każdej rodzinie co najmniej tyle pytań, ile rund, i najwyżej dwa razy tyle.
- Po zmianie pytań albo solvera uruchom `node tools/verify-quiz.js` (około 35 s). Czyta bank wprost z `app.js`.

## Pytania 3D

- Bank `QUIZ3_BANK` i typy `QTYPES3` są w `app.js`, zaraz za bankiem 2D. 12 pytań to dwie pełne rundy, przy dokładaniu trzymaj wielokrotność 6.
- Po zmianie pytań, kształtów albo solvera otwórz `tools/verify-3d.html#quiz` (inne siatki: `#quiz,48,64,96,128`; strona może wybrać każdą z czterech). Siłę próbkuje tak często jak strona. Sprawdza odpowiedzi w tym samym oknie czasu co gra i to, na czym stoją lekcje 7.1 i 7.2.
- Odrzucone: auto kontra bolid, bo wyniki są za blisko siebie. Kropla kontra kula: na siatce 48 mają ten sam opór, więc od 2.5 jest kropla kontra cienka tarcza. Kula kontra sześcian: na siatce 48 był remis, pomogły bryły większe o 24% (wynik zależy od zaokrąglenia do komórek, więc po każdej zmianie rozmiaru sprawdź wszystkie siatki).

## Jednostki i tryb ekspert

- Prawdziwa skala (od 3.0): `scale.js` ma wielkości i prędkości gotowych kształtów, `realNow()` w `app.js` mówi, czy strona ją pokazuje (piaskownica i zakładka 3D, pamięć `gt.tunnel.scale`), a `gt.tunnel.wind` pamięta km/h albo m/s. Przepływ się od tego nie zmienia. Własny kształt trzyma skalę w polach `h` i `top` (pamięć, plik, link `&s=`). Testy: `node tools/verify-ui.js scale`. Inne części tego testu włączają mały model (`SMALL`).
- Mały model: najmocniejszy wiatr to 1 m/s, tunel ma 10 cm wysokości (tunel 2D na telefonie 7 cm). Z tego wynika lepkość w mm²/s, więc prędkość, lepkość i liczba Reynoldsa zgadzają się ze sobą. Stałe `MS`, `TUNNEL_MM` i `CELL_MM` są w `app.js`.
- Zwykłe powietrze (15 mm²/s) mieści się w zakresie suwaków tunelu 3D, w 2D nie (tam od 115 mm²/s). W trybie ekspert mieści się w obu.
- Duże zakresy (tylko piaskownica i zakładka 3D, `wide()` w `app.js`): wiatr 0,5-1000 km/h (od 3.1), lepkość 1–10 000 mm²/s, kąty ±180°. Od 2.6 obejmują je też same suwaki, w skali logarytmicznej (`stretch()`, `spot()`, `read()`), a liczba Reynoldsa ma własny suwak.
- Pod wiatrem jest km/h i nazwa ze skali Beauforta, pod lepkością porównanie z prawdziwymi płynami (`FORCES`, `FLUIDS` w `app.js`). Skąd te liczby: `docs/analizy/2026-12-31-glina.md`. Akademia i „Zgadnij” trzymają zakres suwaków, bo w nim sprawdzono progi. Po wyłączeniu trybu wartości wracają do suwaków (`tame()`).
- Liczy się tylko liczba Reynoldsa, więc `lattice()` w `sim.js` zamienia mocny wiatr na wolniejszy w rzadszym powietrzu. Na suwakach nie zmienia nic, co do bitu. Od 100 m/s (`SLOW` w `app.js`) powietrze się ściska, a tego metoda nie liczy, więc strona mówi to wprost i przestaje porównywać z prawdziwymi rzeczami.
- 2D poniżej lepkości suwaków przechodzi na drugi krok obliczeń z modelem najmniejszych wirów (`collideFine()`), a wiatr na siatce ma tam najwyżej 0,06. Przy 0,09 kształty zasłaniające pół tunelu wysadzały obliczenia. Sprawdza to `node tools/verify-wide.js` (około 40 s).
- Liczby w nawiasach (`paintForces()`): współczynnik od powierzchni, jaką ciało wystawia na wiatr, i siła w powietrzu 1,2 kg/m³. 2D liczy sam nacisk, bez tarcia (ciało szerokie na 10 cm), 3D całą siłę. Słowo, pasek i L/D biorą tę samą wygładzoną wartość co liczba.
- Pomysł na później: tarcie także w 2D. Pełny opór profilu przy Re 35 wychodzi około trzech razy większy niż sam nacisk (2,2 zamiast 0,7). Wymaga nowych progów w Akademii i nowego sprawdzenia pytań.
- Tryb ekspert włącza klasa `expert` na `<html>`, pamięć `gt.tunnel.expert`. Wartość spoza zakresu ustawia najbliższą możliwą i zaznacza pole na czerwono.

## Decyzje

- Odpowiedź musi wynikać z solvera na obu siatkach (232x116 i 164x82), i w chwili werdyktu, i później.
- Odrzucone: „profil tyłem do wiatru”. Model przy małej liczbie Reynoldsa daje mniejszy opór tyłem, czyli odwrotnie niż prawdziwe skrzydło.
- Poprawione: elipsa 75/8 miała wpisaną ścieżkę wirową, a jej ślad jest gładki. Usunięte: walec 85/12, bo na telefonie ledwo drgał.
- Dwa walce różnej grubości muszą stać daleko od siebie (`off`), bo ślad grubego rozkołysuje cienki.
- Fizyka ogona, wymion i języka to własny mały plik zamiast biblioteki (2026-12-30): około 40 punktów, ćwierć milisekundy na klatkę. Od 4.1 to samo miejsce rysuje też gogle. Gotowe silniki są wielokrotnie większe, a strona obiecuje „bez zależności”.
- Odległość od cienkiej elipsoidy (`ballDist()` w `sim3d.js`) jest za jej brzegiem nie mniejsza niż do pudełka wokół niej (2026-12-31). Inaczej cienkie części zlewały się z oddalonymi i skóra miała dziury.
- Pytania i zadania zostają przy małym modelu, bo ich teksty podają m/s i mm (2026-12-31).
- Samoloty mają na końcu suwaka prędkość wznoszenia, nie przelotu, bo przelotowa ściska powietrze (2026-12-31).
- Przy starcie zakładki 3D stoi auto, krowa z gwiazdką ma podpis „szalona”, po angielsku „crazy” (Kacper, 2026-12-30).
