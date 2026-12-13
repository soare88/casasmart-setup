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
