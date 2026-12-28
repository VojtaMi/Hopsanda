# Plán: cesty, rybník, město, statky a větší mapa

Stav k 29. 12. 2026: domluvený směr, zatím nic z toho není postavené. Trasy, umístění a podoba jsou návrh a dají se měnit.

**Proč:** lesy jsou hotové, ale mapa je mimo hlavní cestu prázdná a hráč nemá kudy a kam jet.

## Pořadí

1. Síť cest
2. Turistické značení (udělat rovnou s cestami)
3. Rybník s mlýnem
4. Město a hrad
5. Pole, sady a statky
6. Sektory a zvětšení mapy na 2 × 2 km

Nejdřív zaplnit dnešní 1 × 1 km, potom zvětšovat. Prázdné 2 km by byly horší než plný 1 km.

## 1. a 2. Čtyři značené trasy

![Náčrt tras](plan-mapy.png)

Sever je nahoře. Pilovité úseky náčrtu jsou prudké svahy, ve hře mají být vyhlazené.

| Trasa | Kudy | Délka | Ráz |
|---|---|---:|---|
| Červená | hory – start – město – hrad | 1,4 km | hlavní cesta, už existuje |
| Modrá | rozcestí u startu – rozhledna – pod severním koncem viaduktu – hrad | 1,6 km | lesy a výhledy |
| Zelená | start – jižní lesy a louky – hráz rybníka – jihozápadní pole – město | 1,7 km | pohodová |
| Žlutá | rozhledna – horský les – jihovýchodní statky, tam se napojí na zelenou | 1,1 km | skoro rovná, na rychlou jízdu |

Trasy tvoří dva velké okruhy, aby se hráč nevracel stejnou cestou.

- Nové cesty jsou užší pěšiny zaříznuté do svahu jako cesta na hrad (`carve` a `grade` v `src/terrain.js`).
- Značky: české pásové (bílá, barva, bílá) na stromech a sloupcích.
- Rozcestníky na křižovatkách s cíli a vzdálenostmi.
- Barevné trasy na minimapě i velké mapě (`src/hud.js`).
- Hlavní cesta a cesta na hrad zůstávají beze změny.

Orientační body tras (x, z), kladné x je východ a kladné z jih:

- Modrá: (165, 28), dál stávající cestou k rozhledně (215, −235), pak (90, −330), (−30, −290), (−190, −330), (−330, −260), (−340, −154)
- Zelená: (262, 32), (250, 200), (130, 300), (−30, 230), (−155, 300), (−215, 335), (−330, 400), (−410, 300), (−330, 200), (−170, 60)
- Žlutá: (215, −235), (330, −300), (410, −170), (380, 20), (400, 170), (330, 300), (250, 200)

Na co myslet:

- Nejhorší svah je pás mezi x = 50 a 200, sklon 25–45 %. Modrá i zelená ho musí překonat serpentinami nebo zářezem.
- Změna terénu a cest přesadí stromy, houby, květiny i padlé dřevo podél nich.
- `CASTLE_ROAD` a `CASTLE_TRAIL` jsou indexy do `pathPoints`, nové cesty proto přidávat na konec.
- Klávesa R vrací hráče na nejbližší cestu, bude tedy platit i pro nové trasy.

## 3. Rybník s mlýnem

Jihozápad je prázdný a voda ve hře zatím nikde není.

- Místo: kolem (−215, 280). Je tam přirozená prohlubeň ve výšce 12–17 m, okolí je asi o 3 m výš, takže stačí málo kopat.
- Velikost asi 80–100 m, rákosí, molo a staré stromy na hrázi.
- Po hrázi na jižní straně vede zelená trasa. U ní stojí mlýn, později třeba cíl další zakázky.
- Hladina nejdřív jednoduchá, bez skutečných odrazů, kvůli výkonu na Intelu.

**Zbývá rozhodnout:** co se stane, když postava vjede do vody. Návrh: na mělkém kraji se jen zpomalí, z hloubky ji hra vrátí na břeh. Další možnost je odraz od hladiny.

## 4. Město a hrad

Oboje je zatím hodně jednoduché. Začít až po cestách, aby bylo jasné, odkud se do města přijíždí.

- Město: nejdřív náměstí s radnicí a kašnou.
- Hrad: hradby s bránou.

## 5. Pole, sady a statky

- **Jihovýchod:** statky a pastviny, zhruba kolem (350, 300), u žluté a zelené trasy. Je to náhorní plošina ve výšce 75–90 m se sklonem kolem 10–16 %. Kvůli nim se vykácí část lesa. Horský les přímo za startem zůstane, i s padlými stromy.
- **Jihozápad:** pole a sady za rybníkem, zhruba kolem (−380, 370). Mapa tam má žluté plochy už teď.
- Pár polí i u města.

Od nejsnazšího:

1. Sady: ovocné stromy v řadách, stačí jeden nový model.
2. Pole: barva a řádky v zemi, obilí stejnou technikou jako tráva.
3. Statky: dům už ve hře je, přibude stodola, plot a dvůr na srovnaném terénu.

Severozápad (hrad a lesy) je taky dost prázdný, zatím pro něj není nápad.

## 6. Sektory a větší mapa

Zvětšení na 2 × 2 km je dobře zvládnutelné a stačí na něj jednoduché sektory. Donačítání za běhu řešit až kolem 4 × 4 km.

Měřeno na i5-8300H na starší verzi, ještě před loukami, houbami a větvemi. Jen procesor, bez FPS a grafiky. Před zvětšením změřit znovu.

| | 1 km (dnes) | 2 km | 4 km |
|---|---:|---:|---:|
| Příprava terénu a vegetace | 0,5 s | 1,6 s | 6 s |
| Stromy, keře a kameny | 7 300 | 33 000 | 138 000 |
| Jejich třídění v každém snímku | 0,2 ms | 1,1 ms | 9,5 ms |
| Body terénu | 160 tis. | 640 tis. | 2,5 mil. |

Na celý snímek je při 60 FPS 16,7 ms.

**Už připravené:** terén je v dílcích 125 × 125 m a mimo záběr se nekreslí, tráva se přesouvá s hráčem, kolize mají mřížku. Květiny, houby, větve a šišky jsou v dílcích 50 × 50 m.

**Co by brzdilo:**

- Stromy: v každém snímku se prochází všechny (`vegetationBatches` v `src/vegetation.js`).
- Květiny, houby, větve a šišky: mají pevná místa po celé mapě, takže s plochou poroste jejich počet, příprava i paměť.
- Budovy jsou jeden velký model, který se kreslí celý (`src/buildings.js`). Se statky by to bylo horší.
- Hory začínají už 430 m od středu (`rawHeight` v `src/terrain.js`), musely by se posunout dál.

**Postup:**

1. Sektory 125 m se seznamem stromů a budov, sektory mimo záběr se přeskočí celé.
2. Mapa oblastí: pro každé místo určí les, louku, pole, sad, rybník nebo statek. Řídí se podle ní barva země, tráva, stromy i minimapa. Hodí se už pro rybník a pole, takže ji založit nejpozději s nimi.
3. Zvětšit na 2 km. Město, hrad a cesty zůstanou na místě, nová krajina přibude kolem.

## Později

- Sbírání hub a šišek do dílny, aby měl hráč důvod zajíždět do lesa.

## Ověření

- Po každém kroku změřit FPS na Intelu UHD 630. Cíl je držet 60 FPS jako teď.
- Snímky dělat v headless Chromu, okno otevírat jen krátce na měření.
