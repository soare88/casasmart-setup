# Integrarea plăților de utilități în CasaSmart

## Starea curentă

CasaSmart poate înregistra facturi, scadențe și sume, apoi le poate marca manual ca achitate după ce plata a fost făcută în afara aplicației. Nu inițiază și nu confirmă plăți online. Secțiunea Utilități cere autentificare; celelalte zone rămân publice.

## Opțiuni de parteneriat cercetate

### myb.expert: API de facturi, prima opțiune de evaluat pentru CasaSmart web/PWA

Pagina oficială descrie un API B2B de încasare a facturilor pentru aplicații, site-uri și platforme digitale, cu peste 30 de furnizori de utilități în România. Documentația API este furnizată după stabilirea parteneriatului și semnarea documentelor. Acest model pare potrivit pentru un frontend Next.js/PWA, dar compatibilitatea tehnică și comercială, fluxul de onboarding al utilizatorului și acoperirea furnizorilor trebuie confirmate în scris înainte de integrare.

Sursă: https://myb.expert/ro/api-services/romania-utility-bill-payment-api

### Pago B2B: acoperire mai largă, compatibilitatea web trebuie clarificată

Pagina publică Pago descrie o integrare white-label cu peste 400 de furnizori din România, printr-un SDK nativ și un proces de parteneriat/configurare/testare. Informațiile publice nu confirmă că SDK-ul nativ poate fi folosit într-o aplicație web/PWA Next.js.

Sursă: https://www.pago.ro/en/b2b

### SmartPay: inițiere A2A, nu catalog de furnizori

SmartPay publică documentație API pentru plăți account-to-account (A2A), inclusiv pentru facturi și utilități. Este o componentă posibilă pentru inițierea unei plăți bancare, dar nu înlocuiește un serviciu de identificare/validare a furnizorului și a facturii. Înainte de folosire trebuie confirmate onboardingul B2B, acreditările și cerințele de certificare.

Sursă: https://docs.pay.smartfintech.eu/

CasaSmart nu contactează furnizorii și nu presupune că are acces la API ori SDK. Prima evaluare tehnică ar trebui să compare accesul la facturieri și suportul web/PWA al myb.expert cu acoperirea și SDK-ul Pago. SmartPay poate fi evaluat separat doar dacă este nevoie de un flux A2A complementar.

## Cerințe înainte de lansarea plăților reale

- Utilizatorul trebuie să fie autentificat în secțiunea Utilități.
- Fiecare factură și acțiune trebuie limitată la gospodăria utilizatorului autentificat.
- Secretele partenerului rămân exclusiv în variabile de mediu server-side.
- CasaSmart nu colectează și nu stochează numărul cardului sau CVV-ul.
- Suma și furnizorul plății se citesc din factura stocată, nu se acceptă din nou ca valori neverificate din browser.
- O factură este marcată ca plătită online doar după confirmarea autentică a furnizorului. Callback-urile trebuie verificate și procesate idempotent.
- Până la conectarea furnizorului, acțiunea disponibilă este doar marcarea manuală a unei facturi plătite extern.

## Pașii tehnici după obținerea accesului de partener

1. Confirmă în scris suportul web/PWA, lista furnizorilor români, fluxul de autentificare și găzduirea checkout-ului.
2. Obține documentația, cheile sandbox și specificația callback/webhook.
3. Adaugă un adapter server-side pentru inițierea plății folosind ID-ul facturii.
4. Adaugă endpointul webhook cu verificarea semnăturii, protecție la replay și idempotency key.
5. Înregistrează referința tranzacției, starea, suma confirmată și orele de inițiere/confirmare, fără date de card.
6. Leagă plata confirmată de factura exactă și gospodăria ei.
7. Testează anularea, expirarea, răspunsurile întârziate, plata dublă și rambursarea în sandbox înainte de activarea producției.
