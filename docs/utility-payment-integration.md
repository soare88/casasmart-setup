# Integrarea plăților de utilități în CasaSmart

## Verificarea autentificării în sandbox

După înrolarea contractuală, configurează variabilele SmartPay în mediul local securizat, cu `SMARTPAY_ENV=sandbox` și plățile reale dezactivate. Rulează `node scripts/check-smartpay-sandbox.mjs --check-config` pentru verificarea certificatului și cheii. Pentru o cerere mTLS de autentificare în sandbox, rulează `node scripts/check-smartpay-sandbox.mjs --authenticate`. Scriptul nu inițiază plăți și nu afișează tokenuri sau certificate. Un rezultat pozitiv confirmă autentificarea, iar fluxul complet necesită separat testarea autorizării și decontării în sandbox.

## Identificatori SmartPay

Specificația publică [SmartPay OpenAPI](https://docs.pay.smartfintech.eu/swagger/sa-v2.yaml) declară `paymentId` ca întreg. Adaptorul păstrează cifrele exacte pentru valori care depășesc precizia sigură JavaScript și refuză identificatorii numerici deja rotunjiți. Testul `lib/payments/smartpay.test.mjs` acoperă aceste cazuri. Validarea cu răspunsuri reale rămâne necesară în sandbox.

## Semnătură suplimentară

Starea SmartPay `PATC` indică necesitatea unui semnatar suplimentar. După verificarea stării, aplicația poate afișa un link către autorizare numai dacă URL-ul HTTPS aparține exact domeniului SmartPay configurat. Linkul nu este salvat în baza de date. Dacă domeniul diferă sau linkul lipsește, utilizatorul este îndrumat către furnizor. Confirmă în sandbox domeniile efective ale linkurilor de semnare înainte de lansare.

## Starea curentă

CasaSmart poate înregistra facturi, scadențe și sume, apoi le poate marca manual ca achitate după ce plata a fost făcută în afara aplicației. Plățile online sunt dezactivate implicit. Integrarea opțională SmartPay necesită acces de partener și configurare server-side. Secțiunea Utilități cere autentificare; celelalte zone rămân publice.

## Simulare locală pentru testarea interfeței

Comanda `pnpm demo` activează butonul „Simulează plata” numai în procesul demo local, cu PostgreSQL WASM temporar ascultat pe `127.0.0.1`. Rezultatul este etichetat separat, nu contactează o bancă sau un furnizor, nu transferă bani și nu schimbă factura în achitată. Tabela de tranzacții se șterge când demo-ul se oprește. Aplicația refuză această cale pe Vercel, când lipsește flagul explicit sau când conexiunea bazei nu este PostgreSQL locală pe loopback. Aceasta este pentru testarea fluxului UI, nu o plată sandbox a unui partener.

Fundația bazei de date pentru integrarea viitoare este pregătită în PR-ul curent: registrul separat `utility_payment` păstrează starea tranzacției, suma copiată din factură, cheia de idempotency, referința furnizorului și ID-ul evenimentului de confirmare. Cheile unice previn procesarea dublă, iar o singură plată poate rămâne în starea `pending` sau `processing` pentru fiecare factură. Suma trebuie să fie pozitivă, moneda un cod ISO de trei litere, iar cheile furnizorului și de idempotency ne-goale. Adapterul viitor trebuie să refuze o factură deja achitată înainte de a crea o nouă tentativă. Tabela nu stochează date de card, tokenuri sau corpuri brute de webhook. Crearea registrului este idempotentă și legată de gospodărie/factură. O factură asociată unei tranzacții nu poate fi ștearsă, astfel încât istoricul plăților nu dispare odată cu factura. Inițierea și verificarea sunt disponibile prin acțiuni server atunci când integrarea este configurată. În lipsa configurării, facturile pot fi marcate manual.

## Opțiuni de parteneriat cercetate

| Opțiune | Rol publicat | Ce rămâne de confirmat pentru CasaSmart PWA |
|---|---|---|
| myb.expert | API B2B pentru încasarea facturilor, peste 30 de companii/furnizori | Suport web/redirect, identificarea facturii, metoda și statusul final al plății; accesul la API cere parteneriat și documente semnate |
| Pago B2B | Peste 400 de furnizori, integrare prin SDK white-label nativ | Compatibilitate PWA; pagina publică descrie SDK nativ, nu un API web public |
| SmartPay | Inițiere A2A și status pentru plată individuală, prin bănci suportate | Nu este catalog de facturi; trebuie deja cunoscute beneficiarul și referința facturii, iar accesul cere KYC, contract și mTLS X.509 |

Pentru CasaSmart PWA, myb.expert este prima opțiune de evaluat ca serviciu de facturi. SmartPay poate fi evaluat separat ca rail de plată dacă integrarea de facturi nu gestionează plata. Pago rămâne o opțiune dacă oferă explicit suport web/PWA sau dacă produsul devine aplicație nativă.


### myb.expert: API de facturi, prima opțiune de evaluat pentru CasaSmart web/PWA

Pagina oficială descrie infrastructură API B2B și colectare de facturi de la peste 30 de companii. Zona dezvoltatorilor spune explicit că specificațiile tehnice se văd după discuția de integrare și primirea unui cont de partener. Este prima opțiune de evaluat pentru CasaSmart. Informațiile publice nu precizează dacă fluxul tehnic suportă un client web/PWA, cum se identifică o factură și ce confirmare finală de plată primește platforma. Aceste puncte trebuie confirmate din specificația de partener înainte de implementarea checkoutului.

Surse oficiale verificate la 21 decembrie 2026: [catalog B2B myb.expert](https://myb.expert/en), [zona dezvoltatorilor](https://myb.expert/en/developers), [termeni](https://myb.expert/ro/termeni).

### Pago B2B: acoperire mai largă, integrarea publicată este nativă

Pagina B2B Pago descrie acces la peste 400 de furnizori și un SDK white-label integrat nativ. Procesul public include discuție, configurare, integrare asistată și testare împreună. CasaSmart rulează ca PWA web, iar pagina publică nu documentează suport web/PWA. Compatibilitatea trebuie cerută explicit; dacă soluția oferită cere SDK nativ, ar necesita o aplicație nativă sau un wrapper și nu se poate conecta direct în Next.js.

Sursă oficială: https://www.pago.ro/b2b

### SmartPay: componentă A2A pentru checkout, nu catalog de facturi

SmartPay publică o API de inițiere a plăților account-to-account. API-ul de plată individuală primește beneficiarul, IBAN-ul creditorului, suma, detaliile plății și URL-ul de întoarcere, apoi întoarce o adresă web de checkout către care aplicația redirecționează utilizatorul. Acest flux poate evita colectarea datelor de card de CasaSmart.

SmartPay nu identifică singur furnizorul și factura de utilitate: datele exacte ale beneficiarului și facturii trebuie obținute dintr-un serviciu de facturi sau din factura verificată de utilizator. Documentația curentă include atât inițierea unei plăți individuale, cât și un API de status pentru plata individuală, care solicită băncii debitoare statusul real. Este o cale documentată de verificare; interpretarea statusurilor care înseamnă plată finală și momentul în care factura poate fi marcată achitată trebuie mapate exact după specificația de partener. Un redirect de întoarcere singur nu este confirmare.

Integrarea SmartPay cere onboarding de partener, KYC și contract; client_id este asociat certificatului X.509 al partenerului, iar documentația cere certificat de sandbox separat de cel de producție. Tokenurile sunt legate de identificatorul plății; certificatele și tokenurile trebuie păstrate exclusiv server-side. Astfel, plata A2A poate fi evaluată ca rail după accesul contractual, dar nu înlocuiește registrul de facturare și identificarea furnizorului.

Sursa oficială: https://docs.pay.smartfintech.eu/

CasaSmart nu contactează furnizorii și nu presupune că are acces la API ori SDK. Pentru aplicația web/PWA, prima evaluare este myb.expert: să confirme furnizorii acoperiți, identificarea facturii, metoda și statusul de plată, plus compatibilitatea redirectului web. SmartPay poate fi evaluat separat ca rail A2A numai dacă fluxul de factură furnizează beneficiarul și referința necesară; API-ul său public descrie inițiere și status pentru o plată individuală, dar accesul este condiționat de onboarding. Pago are cea mai mare acoperire publicată, însă SDK-ul prezentat este nativ, deci nu se presupune compatibilitate cu PWA. Nu s-au trimis solicitări către parteneri.

## Cerințe înainte de lansarea plăților reale

- Utilizatorul trebuie să fie autentificat în secțiunea Utilități.
- Fiecare factură, tranzacție și acțiune trebuie limitată la gospodăria utilizatorului autentificat.
- Certificatele, cheile private, client_id și tokenurile rămân exclusiv server-side; nu se trimit către browser și nu se scriu în loguri.
- CasaSmart nu colectează și nu stochează numărul cardului sau CVV-ul.
- Suma și beneficiarul plății se citesc din factura stocată sau din răspunsul verificat al agregatorului, nu se acceptă din nou ca valori neverificate din browser.
- Se validează gazda redirectului returnat de partener; nu se folosește un URL furnizat direct de browser.
- URL-ul temporar de checkout nu se salvează în registru sau în loguri; după validarea gazdei, este returnat o singură dată utilizatorului autentificat.
- Plata are o stare separată de factura manual marcată achitată. Se salvează referința tranzacției, suma, moneda, starea, marcajul temporal și cheile de idempotency necesare, fără date de card.
- O factură se marchează ca plătită online doar după confirmarea finală autentică definită de partener. Un redirect de succes în browser sau o stare intermediară nu este confirmare de decontare.
- Până la configurarea și verificarea furnizorului, acțiunea disponibilă este marcarea manuală a unei facturi plătite extern.

## Datele facturii necesare înainte de checkout

Formularul păstrează furnizorul, tipul utilității, suma, moneda, scadența și perioada facturată. Dacă este configurată cheia de criptare, utilizatorul poate adăuga opțional o referință a facturii. Referința este introdusă manual și nu este validată la furnizor. Codul de client/loc de consum, codul de bare și datele exacte ale beneficiarului nu sunt colectate. Înregistrarea nu este suficientă pentru inițierea unei plăți.

Înaintea unui adapter de plată, specificația partenerului trebuie să clarifice dacă poate găsi factura după o referință de client sau dacă utilizatorul trebuie să o introducă. Nu colecta coduri de client până nu sunt necesare. Referința opțională este criptată cu AES-256-GCM și legată de gospodărie și factură. Interfața arată doar ultimele patru caractere când referința este suficient de lungă. Nu include referința în loguri. Retenția și câmpurile necesare plății se stabilesc după cerințele partenerului. Checkoutul nu se inițiază și beneficiarul nu se deduce doar din numele furnizorului.

## Runtime propus pe Vercel pentru stiva CasaSmart

CasaSmart folosește Next.js App Router și PostgreSQL. Vercel publică Route Handlers din `app/api/.../route.ts` ca Functions; pentru integrarea cu furnizorul se va folosi runtime-ul Node.js, potrivit pentru accesul actual la PostgreSQL și la bibliotecile Node ale aplicației. Endpointurile de checkout și cele pentru callback/status trebuie să fie server-side și separate de interfață. Sursa: https://vercel.com/docs/functions/functions-api-reference

Certificatele, cheile private, identificatorii de client și tokenurile vor fi configurate ca variabile Vercel de tip Secret pentru mediul necesar, numai pe server și fără prefix `NEXT_PUBLIC_`. Valorile de tip Secret nu sunt recuperabile din dashboard după salvare; după configurare este necesar un deployment nou. Sursă: https://vercel.com/changelog/environment-variables-now-use-config-and-secret-types

Arhitectura inițial propusă includea următoarele rute. Implementarea curentă folosește acțiuni server autentificate pentru inițiere și verificare la cerere:
- `POST /api/utilities/payments/checkout`: primește ID-ul facturii, verifică sesiunea și gospodăria, citește suma din PostgreSQL și cere checkoutul furnizorului folosind cheia de idempotency.
- `POST /api/utilities/payments/callback`: verifică autenticitatea notificării strict după specificația partenerului, apoi actualizează tranzacția și factura în aceeași tranzacție PostgreSQL. Un redirect al browserului nu este confirmare de plată.
- `GET /api/utilities/payments/[id]`: întoarce utilizatorului autentificat doar statusul tranzacției sale; la nevoie, confirmarea se recitește server-side de la furnizor.

Regiunea Function trebuie aleasă după verificarea regiunii PostgreSQL, pentru a limita latența. Protocolul de semnare, câmpurile, algoritmul anti-replay, tranzițiile de status și confirmarea finală se implementează numai după primirea specificațiilor furnizorului; valorile de mai sus nu pretind că descriu un API deja disponibil.

## Pașii tehnici după obținerea accesului de partener

1. Confirmă în scris suportul web/PWA, lista furnizorilor români, fluxul utilizatorului, redirectul de checkout și fluxul de confirmare a unei plăți simple.
2. Obține contractul, documentația, cheile sandbox, certificatele mTLS și regulile pentru status/callback/webhook.
3. Adaugă un adapter server-side pentru inițierea plății folosind exclusiv ID-ul facturii autentificate.
4. Adaugă endpointul de status/callback conform specificației reale, cu verificarea autenticității, protecție la replay și procesare idempotentă.
5. Leagă plata confirmată de factura exactă și gospodăria ei, într-o tranzacție de bază de date.
6. Testează anularea, expirarea, răspunsurile întârziate, plata dublă și rambursarea în sandbox înainte de activarea producției.
7. Activează plata în producție numai după verificarea contractuală, de securitate și operațională a întregului flux.

## Configurarea referinței opționale

Setează `UTILITY_BILL_REFERENCE_KEY` ca secret de server în mediul Vercel. Valoarea trebuie să fie o cheie aleatorie de 32 de octeți codificată Base64, de exemplu generată local cu `openssl rand -base64 32`. Păstrează cheia în gestiunea de secrete și o copie de recuperare protejată. Nu o publica în Git și nu o expune prin variabile `NEXT_PUBLIC_`.

Fără o cheie validă, câmpul nu este afișat, iar facturile obișnuite pot fi adăugate în continuare. Cheia trebuie să rămână disponibilă pentru decriptarea referințelor existente. Înainte de rotație, migrează datele cu cheia veche și verifică recuperarea. Nu există rotație automată.

## Adaptor SmartPay pregătit pentru sandbox

Înainte de inițiere, aplicația afișează beneficiarul verificat, IBAN-ul, suma și o referință mascată. Confirmarea este semnată pe server, legată de utilizator și de datele facturii și expiră după cinci minute. Inițierea verifică din nou datele sub blocare în baza de date. Dacă factura sau beneficiarul se schimbă, utilizatorul trebuie să confirme din nou.

`lib/payments/smartpay.mjs` implementează transportul HTTPS cu mTLS, autentificarea, inițierea, reîmprospătarea tokenurilor și citirea statusului conform [specificației publice SmartPay](https://docs.pay.smartfintech.eu/). Hosturile sunt fixe, redirectul este verificat, iar suma este exprimată în bani întregi la intrare. Numai ACSC/ACCC este clasificat ca decontare finală. `lib/payments/payment-secrets.mjs` oferă criptare autentificată pentru tokenuri, legată de gospodărie, factură și înregistrarea plății.

Adaptorul este conectat prin acțiuni server autentificate la registru și interfață. Este dezactivat implicit. Inițierea rezervă plata într-o tranzacție, păstrează tokenurile criptat și blochează o nouă încercare dacă rezultatul este incert. Verificarea statusului actualizează atomic factura doar după ACSC/ACCC în producție. Revenirea din browser nu confirmă plata. Operațiunile incerte fără referință necesită reconciliere manuală la partener.

### Configurare de test

Configurează exclusiv pe server, în mediul de test, `SMARTPAY_ENV=sandbox`, `SMARTPAY_CLIENT_ID`, `SMARTPAY_CERT_BASE64`, `SMARTPAY_KEY_BASE64`, `SMARTPAY_RETURN_URL` (HTTPS pe domeniul aplicației) și `UTILITY_PAYMENT_TOKEN_KEY` (32 de octeți aleatorii în Base64). Certificatele și credențialele se obțin numai prin înrolarea contractuală. Nu le publica în Git sau în variabile NEXT_PUBLIC_. Cheia de criptare trebuie păstrată pentru recuperarea tokenurilor și rotită prin migrare controlată. Producția necesită suplimentar `SMARTPAY_ENABLE_LIVE=true`; această setare singură nu conectează plata la aplicație.

Pentru testele fără rețea rulează `node --test lib/payments/smartpay.test.mjs`. Ele verifică fluxul cu transport simulat, blocarea redirecturilor nepermise, statusurile și criptarea tokenurilor. Nu verifică accesul mTLS real, formatul efectiv al răspunsului sandbox sau decontarea bancară. Confirmă aceste elemente cu sandboxul partenerului înainte de activare. Documentația descrie `transactionStatus` în payload generic, deci maparea răspunsului trebuie confirmată în sandbox. La reîmprospătare specificația transmite refresh_token în query; evită jurnalizarea URL-urilor în infrastructură.

### Activarea controlată

Setează `SMARTPAY_CHECKOUT_ENABLED=true` numai după validarea integrării în sandbox. `SMARTPAY_VERIFIED_PAYEES` este un tablou JSON de obiecte cu `provider` (eticheta exactă folosită în factură), `creditorName` și `creditorIban`. Operatorul trebuie să verifice independent fiecare beneficiar și IBAN cu furnizorul. Un nume introdus de utilizator nu stabilește destinația banilor. Nu adăuga conturi bancare din surse neverificate.

Folosește o bază de date separată pentru sandbox. Aplicația blochează sandboxul în mediul Vercel Production și nu marchează factura ca achitată la o plată de test. Pentru producție sunt necesare `SMARTPAY_ENV=production`, `SMARTPAY_ENABLE_LIVE=true`, credențiale de producție și activarea checkoutului după validarea contractuală și tehnică. Păstrează cheile disponibile pentru verificarea tranzacțiilor în curs. Nu comuta o bază de test la producție.

Factura și referința sunt introduse de utilizator și nu sunt validate automat la furnizor. Verifică sursa facturii și câmpurile cerute de partener înainte de lansare. Confirmarea în aplicație se face la apăsarea „Verifică starea plății”. Este necesară o procedură operațională de reconciliere pentru răspunsuri incerte, expirări și rambursări. Verifică în sandbox formatul răspunsului de status și comportamentul real al redirectului. Nu s-au efectuat plăți și nu s-a validat accesul bancar real.

## Reconciliere automată

Ruta `GET /api/cron/smartpay-reconciliation` verifică plățile existente, fără a iniția altele. Schedules rulează la 15 minute și procesează cel mult patru înregistrări pe execuție, cu maximum două cereri simultane. Înregistrările cu erori sunt mutate la sfârșitul cozii pentru a permite progresul celorlalte. Rezervările vechi de peste 15 minute fără referință de furnizor sunt închise ca eșuate. Inițierea trebuie să revendice atomic rezervarea înainte de orice cerere de plată.

Configurează `CRON_SECRET` cu un secret aleator de cel puțin 32 de caractere în Vercel și setează `SMARTPAY_RECONCILIATION_ENABLED=true` după validarea în sandbox. Ruta respinge cererile fără antetul Bearer corect. Cu reconcilierea dezactivată, ruta nu accesează baza de date sau furnizorul. Configurează monitorizarea execuțiilor cu HTTP 503 și a tranzacțiilor rămase în curs. Un răspuns incert al furnizorului rămâne blocat pentru verificare, fără reinițiere automată.

Programarea folosește [Vercel Schedules](https://vercel.com/docs/schedules), disponibil în beta. Verifică limitele planului și regulile furnizorului pentru frecvența cererilor înainte de activare. Execuțiile din producție nu verifică tranzacții din sandbox. Pentru un volum mai mare, ajustează capacitatea și monitorizarea înainte de lansare.

Testează autentificarea rutei cu `node --test lib/payments/cron-auth.test.mjs`. Reconcilierea reală necesită verificare cu baza de date și sandboxul partenerului.

## Test de integrare local

Rulează `pnpm test:payments:integration` după instalarea dependențelor. Testul pornește PostgreSQL WASM în memorie, ascultă doar pe localhost și simulează răspunsurile SmartPay. Nu are nevoie de credențiale și nu efectuează plăți reale.

Suita verifică izolarea gospodăriilor, prevenirea încercărilor duplicate, răspunsurile incerte, recuperarea rezervărilor abandonate, reconcilierea și diferența dintre sandbox și producție. Testele locale nu înlocuiesc verificarea mTLS, a contractului API și a decontării în sandboxul partenerului. PostgreSQL WASM nu reproduce toate condițiile de concurență ale unei baze PostgreSQL distribuite.

## Verificare completă locală

Rulează `pnpm test` pentru testele unitare și integrarea cu PostgreSQL în memorie și SmartPay simulat. Sunt necesare dependențele instalate și un port localhost disponibil. Nu se efectuează plăți reale. Testele disponibile sunt descoperite din `tests` și `lib/payments`.

## Referințe duplicate

La inițiere, aplicația verifică dacă aceeași referință de factură pentru același IBAN are deja o plată în curs sau confirmată în gospodărie. O factură marcată manual ca achitată este și ea luată în calcul. Inițierile concurente sunt serializate printr-un blocaj PostgreSQL. Referința este comparată exact după eliminarea spațiilor de la capete la salvare. Nu este verificată la furnizor. Dacă furnizorul reutilizează referința, verifică factura înainte de a încerca din nou.
