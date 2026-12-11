# Integrarea plăților de utilități în CasaSmart

## Starea curentă

CasaSmart poate înregistra facturi, scadențe și sume, apoi le poate marca manual ca achitate după ce plata a fost făcută în afara aplicației. Nu inițiază și nu confirmă plăți online.

## Integrarea vizată: Pago B2B

Pagina publică Pago B2B descrie o integrare white-label pentru facturi, cu acces la peste 400 de furnizori din România. Procesul publicat începe cu o discuție de parteneriat, apoi configurare, integrarea SDK-ului și testare împreună înainte de lansare. Pago descrie un SDK nativ, suport L2 și un model comercial de revenue share. Pagina publică nu precizează dacă SDK-ul funcționează într-o aplicație web/PWA Next.js.

Sursă: https://www.pago.ro/b2b

CasaSmart nu contactează Pago și nu presupune că are acces la API ori SDK. Înainte de dezvoltarea conectării efective, sunt necesare documentația de partener, accesul sandbox, confirmarea compatibilității web/PWA, fluxul de identificare a furnizorilor, confirmarea webhook-urilor și termenii comerciali.

## Cerințe înainte de lansarea plăților reale

- Utilizatorul trebuie să fie autentificat în secțiunea Utilități.
- Fiecare factură și acțiune trebuie limitată la gospodăria utilizatorului autentificat.
- Secretele partenerului rămân exclusiv în variabile de mediu server-side.
- CasaSmart nu colectează și nu stochează numărul cardului sau CVV-ul.
- Suma și furnizorul plății se citesc din factura stocată, nu se acceptă din nou ca valori neverificate din browser.
- Statusul „achitată prin Pago” se acordă numai după confirmarea semnată a procesatorului; webhook-urile trebuie verificate și procesate idempotent.
- Până la conectarea furnizorului, acțiunea disponibilă este doar marcarea manuală a unei facturi plătite extern.

## Pașii tehnici după primirea accesului de partener

1. Confirmă că SDK-ul Pago suportă web/PWA sau oferă un checkout găzduit.
2. Adaugă un adapter server-side pentru inițierea unei plăți folosind ID-ul facturii.
3. Adaugă endpoint de callback/webhook cu verificarea semnăturii și protecție la replay.
4. Înregistrează referința tranzacției, starea, suma confirmată și orele de inițiere/confirmare, fără date de card.
5. Leagă plata confirmată de factura exactă și gospodăria ei.
6. Testează anularea, expirarea, răspunsurile întârziate, plata dublă și rambursarea în sandbox înainte de activarea producției.
