# Starea lansării în producție

Ultima verificare: 21 decembrie 2026. Starea este specifică proiectului Vercel CasaSmart verificat de echipa configurată în CLI.

## Accesul contului

- Contul existent al proprietarului a fost verificat în baza de producție și parola a fost resetată prin procedura administrativă locală. Gospodăria, facturile și restul datelor contului au fost păstrate. Autentificarea cu noua parolă a fost testată, iar sesiunea de verificare a fost închisă.
- Proiectul de producție nu are variabile RESEND_API_KEY sau AUTH_EMAIL_FROM. Pagina de recuperare confirmă că resetarea prin e-mail nu este disponibilă. Urmează configurarea descrisă în password-recovery.md.
- Sesiunea persistentă de 90 de zile și setările contului sunt incluse în PR #45. Devine cod de producție doar după unirea și publicarea PR-ului. Resetarea parolei a avut loc independent de acel deployment.

## Facturi

- Facturile manuale și testele plăților sandbox sunt disponibile în cod.
- În proiectul Vercel inspectat nu există secrete SMARTPAY_*, UTILITY_BILL_REFERENCE_KEY sau UTILITY_PAYMENT_TOKEN_KEY. Plata online reală este oprită și nu a fost validată cu SmartPay.
- Preluarea de e-mail din PR #45 are nevoie de INVOICE_INBOUND_DOMAIN, INVOICE_INBOUND_WEBHOOK_SECRET și RESEND_API_KEY, de o configurare de primire și de webhook Resend. Aceste variabile lipsesc.
- Selectorul operatorilor și inboxul de e-mail nu dovedesc o conexiune directă la portalul unui furnizor. Pentru agregare directă trebuie obținute accesul, contractul și specificația partenerului. Ghidul de plăți și opțiunile cercetate sunt descrise în utility-payment-integration.md.

## Ce a fost verificat

- TypeScript, cele 27 de teste Node, testele PostgreSQL WASM pentru plăți și testele noi pentru tabelele auto/inbox au trecut local.
- Buildul Next.js cu Webpack a trecut local.
- Pentru commitul PR-ului 10083b1, GitHub Actions și verificarea Vercel au raportat succes.
- Deploymentul Preview Ready aferent commitului documentației este protejat de autentificarea Vercel. Testul anonim a primit redirectul HTTP 302 așteptat de protecție, deci nu confirmă funcționarea rutelor aplicației din browser.
- Aceste verificări nu constituie o plată reală la un operator și nu configurează serviciile de e-mail.
