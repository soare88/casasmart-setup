# Catalog local de produse și coduri de bare

## Cum se populează

Catalogul local CasaSmart crește la utilizare:

1. La scanare, aplicația caută mai întâi codul exact în `product_catalog`.
2. Dacă nu există acolo, caută codul în inventarul gospodăriei curente.
3. Dacă nici inventarul nu are produsul, cere detaliile după codul exact de la Open Food Facts.
4. Un rezultat extern cu nume este salvat în catalog pentru scanările viitoare.

Căutarea după nume începe după introducerea a cel puțin trei caractere și caută numai în catalogul local și în produsele cu cod de bare deja existente în inventarul gospodăriei. Catalogul caută în nume, marcă și categoriile produsului; numele exacte și potrivirile de început sunt recomandate primele. Căutarea „bere” recunoaște și etichetele de categorie Open Food Facts în engleză („beer”, „beers”), astfel poate recomanda produsele categorisite ca bere chiar dacă numele comercial nu conține cuvântul. Căutarea „salam” verifică în același fel etichetele „salam”/„salami” atunci când sunt prezente în produsul importat. Rezultatele afișează numele, marca, cantitatea și categoriile disponibile.

Chiar și înainte de popularea bazei PostgreSQL, căutarea „bere” sau „salam” oferă exemple orientative din `lib/product-name-suggestions.ts` (tipuri și câteva mărci). Aceste exemple nu sunt înregistrări verificate de produs, nu au cod de bare și nu confirmă disponibilitatea în magazine. Selectarea lor completează numele pentru inventarul gospodăriei; utilizatorul poate scana sau completa codul de bare ulterior.

## Catalog inițial pentru România

Eșantionul suplimentar din `lib/data/romanian-category-seed.ts` conține produse pentru căutările „bere” și „salam”, selectate dintr-un export local filtrat pentru România. Etichetele sunt deduse din numele produsului și pot fi imperfecte. Codurile cu circulație restricționată sunt excluse din acest eșantion. Datele provin din Open Food Facts și sunt oferite sub ODbL 1.0, cu atribuirea de mai sus.

Pentru regenerare dintr-un export JSONL local, rulează `node scripts/build-romanian-category-seed.mjs <export.jsonl>`. Scriptul exclude codurile deja incluse în eșantionul inițial și nu scrie în baza de date.

La prima folosire a catalogului, aplicația inserează 585 de produse dintr-un eșantion al exportului pentru România. Codurile au fost filtrate după lungime și cifra de control GTIN, iar înregistrările existente au prioritate. Un cod valid nu garantează că numele sau marca sunt corecte. Eticheta de căutare „bere” este dedusă din nume și poate necesita corectare. Datele nu confirmă stocuri sau prețuri.

Eșantionul provine din [exportul Feed Me pentru România](https://www.feed-me-app.com/open-food-data/v1/off-ro.c169bcfd.txt), derivat din Open Food Facts. Exportul din 23 noiembrie 2026 are SHA-256 `c169bcfd9ddb604b5ce2c438d463e4d5db79f8efea5920146c0225a159187491`. Au fost păstrate codul, numele și marca, iar unele produse au primit o etichetă de căutare pentru bere. Fotografiile și datele nutriționale nu sunt incluse.

Conține informații de la contribuitorii Open Food Facts, disponibile sub [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Conținutul individual este disponibil sub [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/). [Feed Me descrie modificările și limitele exportului](https://www.feed-me-app.com/open-data.html). Datele derivate din eșantion sunt oferite sub ODbL 1.0. Verifică obligațiile ODbL înainte de distribuirea unei baze derivate.

## Limite

- Catalogul nu descarcă date la runtime. Eșantionul inițial este inclus în codul serverului, iar scanările îl populează treptat. Administratorul poate rula separat scriptul de import filtrat pentru România.
- Produsele introduse manual în inventar rămân în inventarul gospodăriei; numele lor nu sunt copiate în catalogul comun.
- Open Food Facts furnizează informațiile despre produs, nu prețuri de magazin. Prețurile pe sucursală rămân o integrare separată, autorizată.
- Pagina Oferte și filtrele de 50%, 60% și 70% folosesc doar prețuri dintr-un flux configurat și verificat pe sucursală. Vezi [formatul și condițiile fluxului de oferte](./oferte-si-reduceri.md).
- Căutarea după nume în CasaSmart caută în datele deja salvate local. Dacă produsul lipsește, utilizatorul poate introduce numele și continua căutarea manuală pe Monitorul Prețurilor.

## Sursa, licența și popularea inițială

Integrarea folosește endpointul exact pentru cod de bare din API-ul Open Food Facts v3. API-ul este recomandat de documentația curentă; datele sunt furnizate de comunitate și pot fi incomplete sau incorecte, deci CasaSmart nu le prezintă ca informații garantate. Sursa și fișa produsului sunt păstrate împreună cu rezultatul. [Documentația oficială API](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)

Baza Open Food Facts este sub Open Database License (ODbL), conținutul individual sub Database Contents License, iar imaginile produselor sub CC BY-SA. Orice extindere a cache-ului sau import trebuie să păstreze atribuirea și să respecte condițiile de reutilizare. Documentația API cere și informarea proiectului despre modul de folosire; importurile mari trebuie făcute din exportul CSV/JSONL pus la dispoziție, nu prin cereri individuale repetate. Căutările API sunt limitate la 10 cereri pe minut și nu trebuie folosite pentru autocomplete la fiecare tastă. [Licențele și regulile oficiale de reutilizare](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/), [reguli și limite API](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)

Pentru un catalog inițial, Open Food Facts publică exportul JSONL comprimat `https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz`. Scriptul `scripts/import-openfoodfacts-romania.mjs` îl citește în flux, păstrează doar produsele cu eticheta de țară România și coduri EAN/GTIN de lungime acceptată, împreună cu până la 12 etichete de categorie pentru căutare; nu copiază imaginile și nu încarcă fișierul în memoria aplicației. Modul implicit este simulare, cu număr și mostre, iar scrierea în PostgreSQL cere explicit `--apply`. Importul trebuie făcut întâi într-o bază de staging, după verificarea condițiilor ODbL și a datelor de atribuire. Produsele rămân date comunitare, nu o bază completă sau garantat corectă.


## Rulare manuală a importului inițial

Pe Windows, descarcă exportul oficial și verifică mai întâi ce produse ar fi importate:

```powershell
curl.exe --fail --location "https://static.openfoodfacts.org/data/openfoodfacts-products.jsonl.gz" --output openfoodfacts-products.jsonl.gz
node scripts/import-openfoodfacts-romania.mjs --file .\openfoodfacts-products.jsonl.gz
```

După ce ai verificat previzualizarea, setează `DATABASE_URL` către o bază PostgreSQL de staging și adaugă `--apply` pentru a importa loturile. Scriptul este reluabil: actualizează rândurile create de importurile lui anterioare și cele din eșantionul inițial; datele mai noi salvate prin scanarea individuală și rândurile cu alte surse sunt păstrate. Nu rula importul pe producție înainte să verifici licența, atribuirea și rezultatele staging.
