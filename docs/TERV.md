# Pótkör / Second Lap – terv

**Egy mondatban:** ha egy hallgató megbukik egy tárgyból, az app az egyeteme tantervéből és órarendjéből megmondja, felveheti-e ismét a rendes félévével együtt, és megmutatja a karnak, melyik egyetlen óra áthelyezése oldana meg a legtöbb ilyen helyzetet.

**Globális szoftver, nem Neptun-kiegészítő.** A számítómag csak egy nyílt, egyetemfüggetlen adatformátumot ismer (`docs/FORMAT.md`). A Miskolci Egyetem gépészkara az első valódi példaadat, a University of Maryland (USA) a második: ott nincs tankör, viszont nyilvános a szabad helyek száma. Bármely más egyetem adata CSV-ből, böngészőben tölthető be, és nem hagyja el a gépet.

## Miért ez a kérdés
A mintatanterv szerint haladó tankörök órarendjét a kar eleve ütközésmentesre tervezi. Aki viszont ismétel, két évfolyam óráit kapja egyszerre, és ezt senki sem ellenőrzi neki. A mintatanterv ellenőrzése benne marad az alkalmazásban, de a haszna itt van.

## Források az első példaadathoz (2026. 12. 29-én ellenőrizve)
Mind nyilvános, bejelentkezés nélkül: https://orarend.uni-miskolc.hu/gek/

| Mit | Hol |
|---|---|
| Őszi tanrend (kód, kredit, óraszám, előfeltétel) | `2026-27_elso_felev_osz/Tanrendek/geik_nappali_tanrendek_2026-27_1osz_(Simon_G).docx` |
| Őszi órarend (nap, óra, terem, tankör, tervezett létszám) | `2026-27_elso_felev_osz/ELOZETES/geik_tszi_ora_napp_aktualis6_2026osz.pdf` |
| Tavaszi tanrend | `2026-27_masodik_felev_Tavasz/Magyar_tanrendek/geik-nappali-tanrendek_27tavasz-26-10-21.docx` |
| Tavaszi órarend: a 2026/27-es még nincs kint, ezért a 2025/26-os | `2025-26_masodik_felev_Tavasz/ELOZETES/geik_tszi_ora_napp_aktualis2_2025-26_2t.pdf` |

**Nem nyilvános:** a kurzusok létszámkerete és szabad helye (Neptun). Az app ezt nem becsüli; a felhasználó kézzel jelölheti, ha egy gyakorlat betelt.
**Nem ismert:** hányan buknak meg egy tárgyból. Ezért *helyzeteket* számolunk (bukott tárgy × évfolyam/tankör), nem hallgatókat. A kar beírhatja a saját számait.

## Két nézet
1. **Hallgató:** tankör és bukott tárgyak → a következő azonos félév legjobb órarendje, a szükséges gyakorlatcserék, és ha nem fér be, pontosan melyik két óra ütközik.
2. **Kar:** minden egytárgyas ismétlés egy táblában → rangsorolt egyetlen áthelyezések, amelyeknél az érintett tankörök, az oktató és a terem is szabad.

## Szabályok
- Előfeltétel: ami a bukott tárgyra épül, az nem vehető fel, és ezt külön kiírjuk.
- Előadás kötött, gyakorlat más tankörrel is teljesíthető, ha a tárgykód azonos.
- Kéthetes órát minden hetinek veszünk (óvatos becslés). Időpont nélküli sort jelzünk, nem találgatunk.
- Oktatónév nem kerül a repóba: az importáló csak foglalt idősávokat ír ki.

## Külső kritika (Gemini, 2026. 12. 29.)
**Bekerül:** megosztható link a pontos állapotról · előtte/utána órarend a kari javaslatnál · csúszási lánc (mi tolódik el a bukás miatt) · több bukott tárgy együtt · három azonnal betölthető valódi példa · forrás- és módszerpanel · másolható kérvényszöveg a tanulmányi ügyintézőnek (az app nem küld semmit).
**A felhasználó döntése (dec. 29.): minden javaslat bekerül.** Naptárexport is, de minden eseményen ott áll, hogy a korábbi félév időpontja, tehát becslés · CSV-export a karnak · szabad adatfeltöltés.
**Második kör (globális követelmény).** Bekerül: perc pontosságú időpontok, a hét mind a hét napja, páros/páratlan vagy felsorolt hetek, VAGY-előfeltétel, társfeltétel, összetartozó kurzuscsomag, választható tárgyak, opcionális szabad hely; CSV-import oszloppárosítással és kihagyott sorok listájával; két valódi adatkészlet. Ezek is bekerülnek a mag után: időzóna-mező a naptárexporthoz, előfeltétel-gráf, módszer- és AI-napló.

**Sorrend:** 1. mag (importáló, két nézet, két valódi adatkészlet) · 2. CSV-import, megosztható link, előtte/utána nézet, példák · 3. naptár, CSV-export, gráf, több lépéses kari terv kísérleti jelzéssel · 4. szabványos importok (OneRoster, UniTime, FET), ha jan. 13-ig belefér. A 4. pont nem veszélyeztetheti a beadást.
**A kritika nyomán:** (1) „lehet, hogy betelt”: a gyakorlat betelt jelölésére az app új megoldást ad, és kiírja, hány tartalék csoport marad; (2) „egy szak, egy pillanatkép”: az importáló a kar többi alapszakát is olvassa, ha az adat hibátlanul párosítható; (3) saját ellenőrzés: két egymást követő őszi órarendből kimérjük, az órák mekkora része marad a helyén, mert ettől függ, mennyit ér az előrejelzés.

## Ütemezés
Dec. 29–31. importáló, számítómag, tesztek, két nézet · jan. 2–10. visszajelzés valódi hallgatóktól, finomítás (a Cloud9 jan. 12-ig elsőbbséget élvez) · jan. 13–16. videó és leírás · jan. 18. 23:00 beadási határidő.

## Kockázatok
Hibás névpárosítás (minden eltérés listázva és tesztelve) · elavuló órarend (a képernyőn látszik a forrás dátuma) · „hivatalos” látszat (jól látható: nem az egyetem alkalmazása).

## Állapot, 2026. dec. 30.
Kész: a mag, a CSV-import, az exportok, az előfeltétel-gráf, a többlépéses terv (22-ről 13-ra), a FET-, UniTime- és OneRoster-olvasó, a videó néma próbafelvétele. Hátravan: hallgatói visszajelzés, valódi UniTime-export kipróbálása, a szerző hangja, nyilvánossá tétel, regisztráció, beadás.
