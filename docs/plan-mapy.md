# Plán: cesty, zřícenina, rybník, město a statky

Stav k 29. 12. 2026: první verze všech šesti kroků i pěšin je postavená ve větvi `trasy-a-mapa` a čeká na projití ve hře. Text níže je původní návrh, skutečnost se liší v bodech pod tímto odstavcem.

- Trasy mají hladší vedení než náčrt. Přesné body jsou v `NEW_PATHS` v `src/terrain.js`, sklon je většinou do 16 %.
- Modrá schází od rozhledny obloukem na východ a pak kříží cestu od startu.
- Plošina zříceniny je 11 m nad zemí. Nahoru vede rampa kolem věže, dole kamenná, nahoře dřevěná.
- Voda: mělčina brzdí, z hloubky přes 0,95 m hra vrátí postavu na břeh. Je to návrh z plánu, konečné rozhodnutí zbývá.
- Pěšiny se na mapě objeví po projití většiny délky. Zkratka z města na hrad už existovala.
- Ke statkům vedou krátké polní cesty od modré.
- Zbývá změřit FPS na Intelu po posledních úpravách. Před nimi bylo u zříceniny a obilí kolem 50, jinde většinou 59 až 60.

**Proč:** lesy jsou hotové, ale mapa je mimo hlavní cestu prázdná a hráč nemá kudy a kam jet.

## Pořadí

1. Síť cest
2. Turistické značení (udělat rovnou s cestami)
3. Zřícenina s výhledem
4. Rybník s mlýnem
5. Město a hrad
6. Pole, sady a statky

Zůstáváme u dnešní mapy 1 × 1 km, místa je na ní dost. Zvětšení je odložené, viz konec plánu.

## 1. a 2. Čtyři značené trasy

![Náčrt tras](plan-mapy.png)

Sever je nahoře. Pilovité úseky náčrtu jsou prudké svahy, ve hře mají být vyhlazené.

| Trasa | Kudy | Délka | Ráz |
|---|---|---:|---|
| Červená | hory – start – město – hrad | 1,4 km | hlavní cesta, už existuje |
| Modrá | rozcestí u startu – rozhledna – pod severním koncem viaduktu – statky – hrad | 1,6 km | lesy a výhledy |
| Zelená | start – jižní lesy a louky – hráz rybníka – jihozápadní pole – město | 1,7 km | pohodová |
| Žlutá | rozhledna – horský les – zřícenina, za ní se napojí na zelenou | 1,1 km | lesní, skoro rovná, na rychlou jízdu |

K tomu **mlýnská cesta** z města rovnou k mlýnu, 0,3 km. Je to polní cesta pro povozy: širší než pěšiny, s vyjetými kolejemi, bez barevné značky a rozcestníky na ni neukazují. Se zelenou trasou dá kratší okruh město – mlýn – pole – město.

A **spojka pod viaduktem** mezi červenou a zelenou, 0,2 km, skoro rovná. Vede podél jižní části viaduktu, je široká jako značené trasy, bez barevné značky a rozcestníky na ni neukazují. Jižní okruh rozdělí na dva kratší: východní přes start a západní přes město a rybník.

Trasy tvoří dva velké okruhy, aby se hráč nevracel stejnou cestou.

- Nové cesty jsou užší pěšiny zaříznuté do svahu jako cesta na hrad (`carve` a `grade` v `src/terrain.js`).
- Značky: české pásové (bílá, barva, bílá) na stromech a sloupcích.
- Rozcestníky na křižovatkách s cíli a vzdálenostmi.
- Barevné trasy na minimapě i velké mapě (`src/hud.js`).
- Hlavní cesta a cesta na hrad zůstávají beze změny.

Orientační body tras (x, z), kladné x je východ a kladné z jih:

- Modrá: (165, 28), dál stávající cestou k rozhledně (215, −235), pak (90, −330), (−30, −290), (−190, −330), (−330, −260), (−340, −154)
- Zelená: (262, 32), (250, 200), (130, 300), (−30, 230), (−155, 300), (−215, 335), (−330, 400), (−410, 300), (−330, 200), (−170, 60)
- Žlutá: (215, −235), (330, −300), (410, −170), (380, 20), (400, 170), (300, 318), (250, 200)
- Mlýnská cesta: (−170, 60), (−215, 80), (−250, 110), (−230, 160), (−245, 205), (−255, 250), (−270, 305). Sklon většinou do 5 %, nejvýš kolem 12 %. Prvních asi 100 m z města má společných se zelenou, u mlýna ji zbývá dotáhnout na zelenou u hráze.
- Spojka pod viaduktem: (−45, 70), (−60, 115), (−75, 165), (−45, 220). Sklon většinou kolem 1 %, nejvýš asi 5 %.

Na co myslet:

- Nejhorší svah je pás mezi x = 50 a 200, sklon 25–45 %. Modrá i zelená ho musí překonat serpentinami nebo zářezem.
- Změna terénu a cest přesadí stromy, houby, květiny i padlé dřevo podél nich.
- `CASTLE_ROAD` a `CASTLE_TRAIL` jsou indexy do `pathPoints`, nové cesty proto přidávat na konec.
- Klávesa R vrací hráče na nejbližší cestu, bude tedy platit i pro nové trasy.

### Volitelně: neoficiální pěšiny

Vyšlapané zkratky a odbočky bez značek, až budou hotové značené trasy.

- Vzhled: úzký, místy přerušovaný pruh ušlapané hlíny a řidší trávy. Terén se kvůli nim neupravuje, takže můžou být prudší a hrbolatější než trasy.
- Bez značek a rozcestníků. Na mapě nejsou, nebo se objeví jako tenká tečkovaná čára, až je hráč projede.
- Každá musí být zkratka nebo někam vést: na houbové místo, k vyhlídce, na mýtinu.
- Stačí 4 až 6 krátkých. Padlé kmeny přes pěšinu jen v horách za startem.
- Klávesa R na ně nevrací, jen na cesty a značené trasy. Pěšiny proto nepatří do `pathPoints`, ale do vlastního seznamu.

Náměty, přesné vedení se teprve najde podle terénu:

- přímá zkratka od startu ke zřícenině
- přímý sešup od rozhledny ke startu
- propojka mezi modrou a červenou podél viaduktu, naváže na spojku k zelené
- odbočka ze žluté na houbové místo v horském lese
- strmá zkratka z města k hradu mimo točitou cestu
- obchůzka kolem rybníka po břehu naproti hrázi

## 3. Zřícenina s výhledem

Cíl žluté trasy, aby měl horský les na východě svůj důvod.

- Místo: kolem (290, 310). Kopec ve výšce 84 m, asi o 6 m nad okolím, kousek od napojení na zelenou trasu.
- Z přízemí výhled není, brání mu les. Podle výpočtu je hrad vidět z očí 8 m nad zemí a město z 11 m, při stromech vysokých 12 m a vykáceném okruhu 25 m. Plošina věže proto musí být aspoň 11 m vysoko. Ověřit ve hře.
- Podoba: pobořená věž s plošinou, zbytky hradeb, prázdné okno mířící na hrad, břečťan, mech a spadlé kameny.
- Nahoru se musí dostat obě postavy: Včela po schodech nebo rampě kolem věže, Kobylka i skoky po zdech.
- Objevení zříceniny může být další úkol, podobně jako vyhlídka na Hvozd.

## 4. Rybník s mlýnem

Jihozápad je prázdný a voda ve hře zatím nikde není.

- Místo: kolem (−215, 280). Je tam přirozená prohlubeň ve výšce 12–17 m, okolí je asi o 3 m výš, takže stačí málo kopat.
- Velikost asi 80–100 m, rákosí, molo a staré stromy na hrázi.
- Po hrázi na jižní straně vede zelená trasa. Na jejím západním konci, kolem (−270, 305), stojí mlýn, kam vede i mlýnská cesta z města.
- Hladina nejdřív jednoduchá, bez skutečných odrazů, kvůli výkonu na Intelu.

**Zbývá rozhodnout:** co se stane, když postava vjede do vody. Návrh: na mělkém kraji se jen zpomalí, z hloubky ji hra vrátí na břeh. Další možnost je odraz od hladiny.

## 5. Město a hrad

Oboje je zatím hodně jednoduché. Začít až po cestách, aby bylo jasné, odkud se do města přijíždí.

- Město: nejdřív náměstí s radnicí a kašnou.
- Hrad: hradby s bránou.

## 6. Pole, sady a statky

- **Severozápad:** statky a pastviny na otevřené louce kolem (−390, −280), druhé místo je (−230, −250). Okruh 60 m je bez lesa, sklon 8–11 %, modrá trasa vede kolem.
- **Jihozápad:** pole a sady za rybníkem, zhruba kolem (−380, 370). Mapa tam má žluté plochy už teď.
- Pár polí i u města.

Od nejsnazšího:

1. Sady: ovocné stromy v řadách, stačí jeden nový model.
2. Pole: barva a řádky v zemi, obilí stejnou technikou jako tráva.
3. Statky: dům už ve hře je, přibude stodola, plot a dvůr na srovnaném terénu.

Východ zůstane lesem. Kvůli statkům se nekácí: na východ od x = 100 není žádné otevřené mírné místo, jen svah se sklonem kolem 26 %.

## Odloženo: sektory a větší mapa

Teď se nedělá. Zapsané pro případ, že by dnešní mapa přestala stačit.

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
2. Mapa oblastí: pro každé místo určí les, louku, pole, sad, rybník nebo statek. Řídí se podle ní barva země, tráva, stromy i minimapa. Hodí se i bez zvětšení, založit ji nejpozději s rybníkem a poli.
3. Zvětšit na 2 km. Město, hrad a cesty zůstanou na místě, nová krajina přibude kolem.

## Později

- Sbírání hub a šišek do dílny, aby měl hráč důvod zajíždět do lesa.

## Ověření

- Po každém kroku změřit FPS na Intelu UHD 630. Cíl je držet 60 FPS jako teď.
- Snímky dělat v headless Chromu, okno otevírat jen krátce na měření.

## Druhé kolo úprav

Hotovo:

- Kamera se před zdí plynule přiblíží (čeká ji předem) a couvá až po chvilce volna, klávesa V přepíná pohled z očí. Ten sedí ve skutečné výšce hlavy (Kobylka 2,1 m, Včela 1,95 m a v rychlosti 1,7 m), Kobylka se za běhu mírně houpe a obzor se v zatáčce lehce nakloní.
- V těsnu (rampa zříceniny, hradby) se kamera svižněji dotáčí za záda a uhýbá zdi do strany, přiblíží se až potom. Pohyb myší dotáčení hned zastaví. Před zdí kamera uhne na volnou stranu i při řízení myší, směr jízdy se tím nemění.
- Za postavou víří listí nebo jehličí podle toho, co leží na zemi, i se šustěním. Na cestě zůstává prach, na louce odlétne při dopadu pár stébel.
- Rybník je nejvýš asi metr hluboký a dá se celý přebrodit, nikam nevrací.
- Modrá vede po úbočí a na červenou se napojuje pod hradním kopcem, bez náspu.
- Hradby jdou objet dokola: zídky, průchozí rohové věže, most za bránou.
- Hrad ([bezdez.js](../src/bezdez.js)) je podle Bezdězu: palác a kaple stojí zády přímo na hradbách, aby za nimi nevznikaly uličky. Palác, kaple a velká věž jsou opravené, cimbuří, brána, zeď po východním svahu a dolní věž se rozpadají. Kopec je zalesněný. Zašlost je zapečená do barev vrcholů, stín vrhá hrubý tvar (`finish` v [castle.js](../src/castle.js)).
- Zámek podle Lemberka zůstal v [castle.js](../src/castle.js) na pozdější použití jinde. Na kopci se ukáže s adresou `?lemberk`.
- Modrá cestou od rozhledny kříží sama sebe. Hlavní trasa na křížení odbočuje, smyčka k rozhledně má trojúhelníkové značky odbočky k vyhlídce a na křížení je jediný ukazatel, na Statky. Start na rozcestnících není ([trails.js](../src/trails.js)).
- Pásové značky jsou poloviční, na ostrých odbočkách a rozcestnících jsou šipky.
- Altánek stojí u křižovatky červené a žluté, červená u ní začíná.
- Městečko ([town.js](../src/town.js)): z náměstí vedou paprsčitě Hradní, Rybniční a východní ulice se souvislými řadami domů a krátká ulice na náměstíčko se studnou, lípou a kovárnou. Mezi nimi jsou užší zadní uličky, severní a jižní slepou ulici uzavírá dům. Do ulice nekouká plot, ale nízké stavení nebo zeď s vraty. Zahrady jsou vzadu, šikmé a některé rovné bez plotu ([yards.js](../src/yards.js)). Západní polní cesta se u kapličky napojí na zelenou, severovýchodní na červenou. Na posledním domě Hradní ulice je přilepený nízký domek a za ním mají sousedé společný dvorek (`COURT`) s velkým stromem, stolem, prádlem a záhony u zdí. Na hlavních ulicích, náměstíčku a nárožích sahá dlažba až ke zdem, v zadních uličkách je podél domů ušlapaná hlína. Kde z východní ulice odbočuje ulička k náměstíčku, je průjezd se stříškou (`passages`). Hradní je vydlážděná kus před město jako slavnostní příjezd k hradu, Rybniční jen k posledním domům. Kostel ([church.js](../src/church.js)) má okna s obloukem, pilíře a apsidu, vedle něj je hřbitůvek s průchodem na náměstí. V koutě u Rybniční stojí u zdi svatý s lavičkou (`NOOK`). V koutě u Hradní je litinová pumpa s korytem a kulatý kamenný truhlík s květinami (`WORKYARD`). Na severním kraji přechází město do louky volným ovocným sadem (`ORCHARD`), oplocené zahrady tam zbyly jen na východě. Dřevěné ploty jsou ze dvou vodorovných prken, zblízka i zdálky stejné. Statek u města a většina samostatných domků jsou zatím pryč, zbyl jeden u zelené.
- Značky ve městě jsou na lampách a nárožích domů, rozcestník je jen jeden, kamenný na náměstí, na kraji města žádný není. Hospoda je na východní straně náměstí.
- Po městě chodí čtyři chodci ve dvou okruzích (`ROUTES` v [people.js](../src/people.js)): zadními uličkami přes náměstíčko a Hradní ulicí k Rybniční.
- Větrný mlýn s balíky sena je východně od rybníka. K vodnímu mlýnu vede potok a náhon. Potok má koryto ve vlastní jemné síti výšek ([brookbed.js](../src/brookbed.js)).
- U pramene stojí studánka ([spring.js](../src/spring.js)). Vede k ní krátká úzká odbočka ze zelené s půlkruhovými značkami, bez rozcestníku.
- Kurýrní zakázka je ze hry pryč, o mechanice se ještě rozhodne. Zůstala vyhlídka a materiál.
- Na náměstí žijí lidé ([people.js](../src/people.js), model ve [folk.js](../src/folk.js)): dva prodavači u stánků a pět lidí, kteří nakupují, stojí u kašny a sedají na lavičky. Po trasách chodí tři skupinky turistů, dohromady čtyři lidé ([tourists.js](../src/tourists.js)). Mají cíle po celé mapě, nejčastěji hrad, a chvíli se tam zdrží. Mimo dohled je ze skupinky jen bod na mapě. Lidé před hráčem uskočí, srazit nejdou.
- V severním sadu a na společném dvorku bývá parta dětí ([children.js](../src/children.js)), celkem pět, a někdy na ně dohlíží jeden dospělý. Při každém spuštění a po každém odchodu hráče (nejdřív z dohledu všech) se rozmístí jinak, část může být doma, ale vždy jsou někde aspoň dvě. V sadu stojí jedno občas na žebříku (`LADDER` v [town.js](../src/town.js)), ostatní jedí jablka u košíků a pod stromy. Na dvorku se honí kolem stromu, sedí u stolu, u zdi nebo pod stromem. Místa střídají samy, na žebřík a od stolu dospělý přechází jen mimo dohled. Dětské proporce jsou `KID` ve [folk.js](../src/folk.js).
- V zahradách na kraji města a u pumpy bývají tři dospělí (`GARDENERS` v [children.js](../src/children.js)): jeden věší prádlo, druhý pleje nebo zalévá záhon, třetí nabírá kbelíkem vodu z koryta a zalévá truhlík. Role i zahrada se losují spolu s dětmi, ty si občas hrají v trávě za domem nebo se honí kolem stromu. Na západní, jižní i východní straně je obsazená nejvýš jedna zahrada. Celkem je kolem domů nejvýš devět lidí.
- Zvířata nemají pevná místa ([herds.js](../src/herds.js)). Pět skupin srnek, jedno stádo jelenů (nejraději na pasece, asi třetinu času) a šest rodin divočáků má každé několik míst pobytu stranou tras a přechází mezi nimi, při každém spuštění začínají jinde. Mimo dohled je ze stáda jen bod na mapě. Srnky utíkají k louce a vyhýbají se městu, hradu a statkům, jeleni a divočáci do lesa. Veverka je náhodná událost v lese, pokaždé jinak zbarvená, a zřídka se honí dvě. Ovce, psi a kočky zůstávají na místě ([animals.js](../src/animals.js)).
- Ptáci ([birds.js](../src/birds.js)): vysoko na obloze je naráz jedna událost, káně kroužící nad loukou či u hradu, hejnko nebo táhnoucí čápi, a mezi nimi 20 až 45 vteřin klidu. Nezávisle na nich visí nad poli a loukami poštolka. Na rybníku žije volavka, která přelétá sama i před hráčem, a kachny, které uhýbají a zblízka popolétnou. Kolem hráče sedí na bocích korun až tři zpěváci a občas na pár minut datel na kmeni, který tam buď už je, nebo přiletí ([songbirds.js](../src/songbirds.js)), jejich zvuk vychází přímo z nich, jen kukačka zůstává neviděná. Na stodole velkého statku hnízdí čapí pár ([stork.js](../src/stork.js)).

Zbývá změřit FPS na Intelu i GeForce, hlavně u zříceniny, obilí a ve městě.
