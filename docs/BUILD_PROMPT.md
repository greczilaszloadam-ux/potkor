# Fejlesztési prompt (saját magamnak)

Építs **Second Lap / Pótkör** néven kétnyelvű (angol, magyar) statikus webalkalmazást, amely **bármely egyetem** adatával működik. A Miskolci Egyetem és a University of Maryland csak példaadat; a számítómagban és a felületen nem lehet egyetemfüggő feltételezés (tankör, Neptun, kétórás sáv, hétfő–péntek). Szerver, fizetős szolgáltatás, futásidejű AI és külső függőség nélkül. A döntéseket a `TERV.md` rögzíti.

1. **Importáló** (`scripts/`): a letöltött tanrendből és órarendből `data/*.json`. A nyers fájl és az oktatónév soha nem kerül a repóba. Minden nem párosított tárgyat és időpont nélküli sort írj ki. Találgatni tilos.
   Külön modul a böngészős CSV-import: oszloppárosítás, sorhibák listája, semmi sem töltődik fel sehová.
2. **Számítómag** (`src/engine.js`): tiszta függvények, DOM nélkül.
   - `closure`: mely tárgyak esnek ki az előfeltétel miatt.
   - `solve`: pontos keresés; elsőként a teljesített kredit, másodikként a kevesebb gyakorlatcsere számít. Az ismételt tárgy kötelező.
   - `explain`: ha nem fér be, a legkisebb ütköző óracsoport.
   - `rankMoves`: egyetlen szekció áthelyezése; csak ha az érintett tankörök, az oktató és a terem szabad; levonja, amit elront.
3. **Tesztek** (`node --test`): kézzel ellenőrzött kis példák, nyers erővel összevetett véletlen példák, és a valódi adatok épségének ellenőrzése.
4. **Felület:** az órarend a főszereplő. Nincs kártyarács, színátmenet, emoji vagy marketingszöveg. Az ismételt tárgy és az ütközés nem csak színnel különül el. Billentyűzettel és 360 px szélesen is használható, világos és sötét módban.
5. **Őszinteség:** látszik a forrás és a dátuma; „helyzet”, nem „hallgató”; látszik, mit nem tudunk (szabad hely); nem hivatalos alkalmazás.

**Kész, ha:** a tesztek zöldek, a rangsor első javaslatát a nyers órarendben kézzel is visszaellenőriztem, és mindkét nézetet megnéztem böngészőben telefonon és asztali méretben.
