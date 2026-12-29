# Práce ve více instancích

- Na každý úkol, který mění soubory, si založ vlastní worktree a větev z aktuálního `main`. Na otázky a čtení kódu není potřeba.
- Ve worktree spusť `npm install` a pro `npm run dev` použij volný port. Uživateli vždy napiš adresu, na které si změnu může vyzkoušet.
- Commituj jen svoje změny.
- Až uživatel řekne, že je práce hotová, slouči do větve aktuální `main`, vyřeš konflikty a spusť `node --test` a `npm run build`.
- Když všechno projde, slouči větev do `main` a worktree i větev smaž.
- Když jsou v hlavní složce necommitnuté změny, které slučování brání, nesahej na ně a zeptej se.
- Do `main` slučuje vždy jen jedna instance. Na GitHub pushuj, jen když o to uživatel požádá.
