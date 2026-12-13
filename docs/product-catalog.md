# Catalog local de produse și coduri de bare

## Cum se populează

Catalogul local CasaSmart crește la utilizare:

1. La scanare, aplicația caută mai întâi codul exact în `product_catalog`.
2. Dacă nu există acolo, caută codul în inventarul gospodăriei curente.
3. Dacă nici inventarul nu are produsul, cere detaliile după codul exact de la Open Food Facts.
4. Un rezultat extern cu nume este salvat în catalog pentru scanările viitoare.

Căutarea după nume începe după introducerea a cel puțin trei caractere și caută în catalogul local și în produsele cu cod de bare deja existente în inventarul gospodăriei. Rezultatele pot completa numele, categoria, marca, cantitatea și codul de bare.

## Limite

- Nu importăm un dump uriaș de produse și nu inventăm corespondențe între coduri și produse. Catalogul se populează din rezultate cu cod exact și din inventarul gospodăriei.
- Produsele introduse manual în inventar rămân în inventarul gospodăriei; numele lor nu sunt copiate în catalogul comun.
- Open Food Facts furnizează informațiile despre produs, nu prețuri de magazin. Prețurile pe sucursală rămân o integrare separată, autorizată.
- Căutarea după nume în CasaSmart caută în datele deja salvate local. Dacă produsul lipsește, utilizatorul poate introduce numele și continua căutarea manuală pe Monitorul Prețurilor.

## Sursa, licența și popularea inițială

Integrarea folosește endpointul exact pentru cod de bare din API-ul Open Food Facts v3. API-ul este recomandat de documentația curentă; datele sunt furnizate de comunitate și pot fi incomplete sau incorecte, deci CasaSmart nu le prezintă ca informații garantate. Sursa și fișa produsului sunt păstrate împreună cu rezultatul. [Documentația oficială API](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)

Baza Open Food Facts este sub Open Database License (ODbL), conținutul individual sub Database Contents License, iar imaginile produselor sub CC BY-SA. Orice extindere a cache-ului sau import trebuie să păstreze atribuirea și să respecte condițiile de reutilizare. Documentația API cere și informarea proiectului despre modul de folosire; importurile mari trebuie făcute din exportul CSV/JSONL pus la dispoziție, nu prin cereri individuale repetate. Căutările API sunt limitate la 10 cereri pe minut și nu trebuie folosite pentru autocomplete la fiecare tastă. [Licențele și regulile oficiale de reutilizare](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/), [reguli și limite API](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)

Prin urmare, o bază inițială de sute sau mii de produse trebuie importată dintr-un export oficial și verificată pentru relevanță România, atribuire și utilizare permisă. CasaSmart nu descarcă un dump masiv în bundle-ul aplicației și nu pretinde că are un catalog complet. Până la un asemenea import, catalogul se completează progresiv prin scanări.
