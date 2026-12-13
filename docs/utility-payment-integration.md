# Integrarea plăților de utilități în CasaSmart

## Starea curentă

CasaSmart poate înregistra facturi, scadențe și sume, apoi le poate marca manual ca achitate după ce plata a fost făcută în afara aplicației. Nu inițiază și nu confirmă plăți online. Facturile sunt accesibile doar cu o sesiune Better Auth sau cu linkul privat al familiei; celelalte zone rămân publice.

## Opțiuni de parteneriat cercetate

### myb.expert: API de facturi, prima opțiune de evaluat pentru CasaSmart web/PWA

Pagina oficială descrie un API B2B de încasare a facturilor pentru aplicații, site-uri și platforme digitale, cu peste 30 de furnizori de utilități în România. Documentația API este furnizată după stabilirea parteneriatului și semnarea documentelor. Acest model pare potrivit pentru un frontend Next.js/PWA, dar compatibilitatea tehnică și comercială, fluxul de onboarding al utilizatorului și acoperirea furnizorilor trebuie confirmate înainte de integrare.

Sursă: https://myb.expert/ro/api-services/romania-utility-bill-payment-api

### Pago B2B: acoperire mai largă, compatibilitatea web trebuie clarificată

Pagina publică Pago descrie o integrare white-label cu peste 400 de furnizori din România, printr-un SDK nativ și un proces de parteneriat/configurare/testare. Informațiile publice nu confirmă că SDK-ul nativ poate fi folosit într-o aplicație web/PWA Next.js.

Sursă: https://www.pago.ro/en/b2b

### SmartPay: componentă A2A pentru checkout, nu catalog de facturi

SmartPay publică o API de inițiere a plăților account-to-account. API-ul de plată simplă primește beneficiar, IBAN-ul creditorului, suma, detaliile plății și URL-ul de întoarcere, apoi întoarce o adresă web de checkout către care aplicația redirecționează utilizatorul. Acest flux poate evita colectarea datelor de card de CasaSmart.

SmartPay nu identifică singur furnizorul și factura de utilitate: datele exacte ale beneficiarului și facturii trebuie obținute dintr-un serviciu de facturi autorizat sau din factura verificată de utilizator. Documentația publică afișează un API de verificare a statusului pentru plăți în lot; documentația vizibilă nu stabilește suficient fluxul de confirmare finală pentru o plată simplă de factură. Nu trebuie marcată o factură ca plătită până nu există confirmarea finală specificată pentru partener.

Integrarea SmartPay cere onboarding de partener, KYC, contract, certificat X.509 client și un client_id asociat certificatului. Pentru sandbox sunt enumerate NDA și certificat de test separat. API-urile folosesc mTLS, iar tokenurile sunt asociate identificatorului de plată. Aceste cerințe exclud o integrare sigură doar cu o cheie API publică și trebuie implementate server-side.

Sursa: https://docs.pay.smartfintech.eu/

CasaSmart nu contactează furnizorii și nu presupune că are acces la API ori SDK. Prima evaluare tehnică trebuie să clarifice dacă un singur partener de facturi poate și încasa plata prin redirect web sau dacă e nevoie de un API de facturi împreună cu un furnizor A2A separat. Compatibilitatea web/PWA, acoperirea furnizorilor, confirmarea plății simple și condițiile contractuale sunt criterii obligatorii de go/no-go.

## Cerințe înainte de lansarea plăților reale

- Utilizatorul trebuie să aibă o sesiune Better Auth validă sau cookie-ul obținut din linkul privat; facturile nu sunt servite anonim.
- Fiecare factură, tranzacție și acțiune trebuie limitată la gospodăria utilizatorului autentificat.
- Certificatele, cheile private, client_id și tokenurile rămân exclusiv server-side; nu se trimit către browser și nu se scriu în loguri.
- CasaSmart nu colectează și nu stochează numărul cardului sau CVV-ul.
- Suma și beneficiarul plății se citesc din factura stocată sau din răspunsul verificat al agregatorului, nu se acceptă din nou ca valori neverificate din browser.
- Se validează gazda redirectului returnat de partener; nu se folosește un URL furnizat direct de browser.
- Plata are o stare separată de factura manual marcată achitată. Se salvează referința tranzacției, suma, moneda, starea, marcajul temporal și cheile de idempotency necesare, fără date de card.
- O factură se marchează ca plătită online doar după confirmarea finală autentică definită de partener. Un redirect de succes în browser sau o stare intermediară nu este confirmare de decontare.
- Până la conectarea și verificarea furnizorului, acțiunea disponibilă este doar marcarea manuală a unei facturi plătite extern.

## Acces pentru familie fără autentificare interactivă

CasaSmart acceptă accesul la Utilități fie prin sesiune, fie printr-un link privat al gospodăriei. Pentru al doilea mod, setează `CASASMART_PUBLIC_ACCESS=true` și configurează în proiectul Vercel variabila `CASASMART_UTILITIES_LINK_SECRET` ca Secret, numai pentru Production.

Generează un token aleator de 32 de octeți (43 caractere Base64URL), de exemplu local cu Node.js:

```bash
node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Folosește aceeași valoare ca secret Vercel și construiește linkul privat:

```
https://casasmart-setup.vercel.app/utilities/access#access=TOKENUL_GENERAT
```

Trimite linkul numai familiei, printr-un canal privat. Tokenul este în fragmentul URL, iar pagina îl schimbă într-un cookie HttpOnly, SameSite Strict, valabil 7 zile; fragmentul este eliminat din adresă înainte de schimb. Oricine primește linkul poate accesa facturile gospodăriei, deci tratează-l ca pe o cheie de acces. Linkul nu identifică separat membrii familiei. Pentru revocare, rotește secretul în Vercel și redeployează; cookie-urile și linkurile anterioare nu vor mai fi acceptate. Dacă secretul lipsește ori nu are formatul cerut, accesul privat rămâne dezactivat.

`CASASMART_UTILITIES_LINK_SECRET` nu trebuie introdus în cod, în variabile cu prefix `NEXT_PUBLIC_`, în loguri sau în conversații publice.

## Runtime propus pe Vercel pentru stiva CasaSmart

CasaSmart folosește Next.js App Router și PostgreSQL. Vercel publică Route Handlers din `app/api/.../route.ts` ca Functions; pentru integrarea cu furnizorul se va folosi runtime-ul Node.js, potrivit pentru accesul actual la PostgreSQL și la bibliotecile Node ale aplicației. Endpointurile de checkout și cele pentru callback/status trebuie să fie server-side și separate de interfață. Sursa: https://vercel.com/docs/functions/functions-api-reference

Certificatele, cheile private, identificatorii de client și tokenurile vor fi configurate ca variabile Vercel de tip Secret pentru mediul necesar, numai pe server și fără prefix `NEXT_PUBLIC_`. Valorile de tip Secret nu sunt recuperabile din dashboard după salvare; după configurare este necesar un deployment nou. Sursă: https://vercel.com/changelog/environment-variables-now-use-config-and-secret-types

Rutele propuse, care nu sunt încă implementate:
- `POST /api/utilities/payments/checkout`: primește ID-ul facturii, verifică sesiunea și gospodăria, citește suma din PostgreSQL și cere checkoutul furnizorului folosind cheia de idempotency.
- `POST /api/utilities/payments/callback`: verifică autenticitatea notificării strict după specificația partenerului, apoi actualizează tranzacția și factura în aceeași tranzacție PostgreSQL. Un redirect al browserului nu este confirmare de plată.
- `GET /api/utilities/payments/[id]`: întoarce utilizatorului autorizat prin sesiune sau link privat doar statusul tranzacției gospodăriei sale; la nevoie, confirmarea se recitește server-side de la furnizor.

Regiunea Function trebuie aleasă după verificarea regiunii PostgreSQL, pentru a limita latența. Protocolul de semnare, câmpurile, algoritmul anti-replay, tranzițiile de status și confirmarea finală se implementează numai după primirea specificațiilor furnizorului; valorile de mai sus nu pretind că descriu un API deja disponibil.

## Pașii tehnici după obținerea accesului de partener

1. Confirmă în scris suportul web/PWA, lista furnizorilor români, fluxul utilizatorului, redirectul de checkout și fluxul de confirmare a unei plăți simple.
2. Obține contractul, documentația, cheile sandbox, certificatele mTLS și regulile pentru status/callback/webhook.
3. Adaugă un adapter server-side pentru inițierea plății folosind exclusiv ID-ul facturii autentificate.
4. Adaugă endpointul de status/callback conform specificației reale, cu verificarea autenticității, protecție la replay și procesare idempotentă.
5. Leagă plata confirmată de factura exactă și gospodăria ei, într-o tranzacție de bază de date.
6. Testează anularea, expirarea, răspunsurile întârziate, plata dublă și rambursarea în sandbox înainte de activarea producției.
7. Activează plata în producție numai după verificarea contractuală, de securitate și operațională a întregului flux.
