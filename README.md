# Hopsanda

3D hra do prohlížeče o skákacích botách a elektrické jednokolce v české krajině. Hraješ za postavu inspirovanou hmyzem a volně se projíždíš krajinou. Krajina vychází ze severních Čech, hlavně z Jizerských a Lužických hor: jsou v ní lesy, louky, viadukt, městečko, hrad a vyhlídka na Hvozd.

Hra je hratelný prototyp a dál se vyvíjí.

## Postavy

- **Kobylka** má skákací boty. Vysoko skáče a umí plachtit.
- **Včela** jezdí na elektrické jednokolce. Je nejrychlejší a na cestě se dobíjí.

## Co dělat

- potkat lidi na náměstí a turisty na trasách nebo na hradě
- najít vyhlídku na Hvozd
- nasbírat pět kusů materiálu pro dílnu

Nebo se jen tak projíždět a skákat po krajině.

## Spuštění

Potřebuješ [Node.js](https://nodejs.org/) 22.12 nebo novější.

```sh
npm install
npm run dev
```

Pak otevři v prohlížeči adresu, kterou příkaz vypíše.

## Ovládání

| Klávesa | Akce |
| --- | --- |
| W A S D nebo šipky | Pohyb |
| Myš | Kamera |
| Mezerník nebo levé tlačítko myši | Skok, Kobylka podržením ve vzduchu plachtí |
| Shift | Sprint |
| 1, 2 | Výběr postavy |
| V | Pohled z očí postavy |
| F | Volná kamera a zpět k postavě |
| K | Zkopírovat odkaz na pohled |
| M | Mapa a teleport |
| R | Zpět na cestu |
| H | Nápověda |
| N | Zvuk |
| G | Režim grafiky |
| P | Výkon, FPS a souřadnice |
| Esc | Hlavní menu |

### Diagnostika

Když hra na cizím telefonu zlobí, pošli odkaz s `?diagnostika` na konci adresy a popros o snímek obrazovky. Výpis ukáže prohlížeč, natočení obrazu, stav hry a poslední chybu. Pod výzvou k otočení telefonu je vidět i bez toho.

### Volná kamera

Klávesa F odpojí kameru a postava zůstane stát. Kamera proletí zdmi, nejvýš 60 metrů nad zemí. Zvířata, ptáci a lidé zůstávají v okolí postavy.

| Klávesa | Akce |
| --- | --- |
| W A S D a myš | Let ve směru pohledu ve stálé výšce |
| Mezerník, C | Nahoru, dolů |
| Shift | Čtyřikrát rychleji |
| Kolečko myši | Základní rychlost |
| X | Povolit let pod terénem |
| Enter | Přenést postavu pod kameru |
| M | Přenést kameru na místo na mapě |

Klávesa K zkopíruje adresu s parametrem `?pohled=x,y,z,směr,sklon`, která otevře hru rovnou na stejném místě. Směr je azimut ve stupních, sklon dolů je záporný.

### Na telefonu a tabletu

Hraje se na šířku. Levý palec řídí joystickem, vytažením za okraj kruhu se sprintuje. Tažením vpravo se otáčí kamera a velké tlačítko je skok, podržením ve vzduchu Kobylka plachtí. Ťuknutím na mapu v rohu se otevře velká mapa. Malá tlačítka vedle ní otevřou menu, vymění postavu a přepnou pohled z očí. Prvním ťuknutím v menu se hra roztáhne na celou obrazovku, ven z ní vede systémové gesto nebo tlačítko zpět. Postavy jezdí o čtvrtinu pomaleji než na počítači. Grafiku, zvuk a FPS nastavíš v hlavním menu pod ozubeným kolem.

## Vývoj

Hra je napsaná v JavaScriptu s knihovnou [Three.js](https://threejs.org/) a sestavuje se pomocí [Vite](https://vite.dev/).

```sh
node --test      # testy
npm run build    # produkční sestavení do složky dist
```
