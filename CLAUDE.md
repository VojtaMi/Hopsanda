# Práce ve více instancích

- Na každý úkol, který mění soubory, si založ vlastní worktree a větev z aktuálního `main`. Na otázky a čtení kódu není potřeba.
- Ve worktree spusť `npm install` a pro `npm run dev` použij volný port. Uživateli vždy napiš adresu, na které si změnu může vyzkoušet.
- Po testování zavři celé Chromium, které jsi spustil, nejen kartu. Na cizí okna nesahej.
- Commituj jen svoje změny.
- Až uživatel řekne, že je práce hotová, slouči do větve aktuální `main`, vyřeš konflikty a spusť `node --test` a `npm run build`.
- Když všechno projde, slouči větev do `main` a worktree i větev smaž.
- Když jsou v hlavní složce necommitnuté změny, které slučování brání, nesahej na ně a zeptej se.
- Do `main` slučuje vždy jen jedna instance. Na GitHub pushuj, jen když o to uživatel požádá.

# Výkon

Hra má běžet i na staré integrované grafice (Intel HD 3000), tam v úsporném režimu (klávesa G) aspoň na 25–30 FPS. FPS ukazuje klávesa P.

- Co se opakuje nebo je vidět zdálky, má mít jednoduchý tvar do dálky: `createLod` (`src/lod.js`) nebo `scatter` (`src/vegetation.js`).
- Velké celky děl na dílce (`Builder.tiles`), ať se mimo záběr nekreslí.
- Tenká stébla v dálce rozšiř a kývání uklidni přes `THIN` z `src/lod.js`, jinak zrní.
- Nikdy nevykresluj celý svět naráz, slabá grafika to nevydrží a ztratí se kontext WebGL. Shadery připravuje `warmUp` v `src/main.js`.
- FPS měř, jen když přibude něco vidět zdálky nebo ve velkém počtu, nebo když se mění shadery, stíny či terén. U zvuků, chování a jednotlivých malých staveb neměř.
- Když měříš, změř FPS před změnou a po ní, i v úsporném režimu. Hra otevřená v jiném okně měření zkreslí.
- FPS měří vždy jen jedna instance. Před měřením vytvoř zámek `mkdir /tmp/hopsanda-mereni`. Když už existuje, počkej. Hned po měření ho smaž. Zámek starší než 10 minut je zapomenutý a můžeš ho smazat.
- Dokud zámek existuje, nespouštěj hru, testy ani build.
- Před měřením ověř, že neběží jiná hra, testy ani build. Cizí procesy neukončuj, počkej.
- Měř ve stejném Chromiu a na stejném místě v pořadí před – po – před. Když se obě měření „před“ liší o víc než 5 %, měření zahoď a zopakuj.
