# Lansarea CasaSmart

## Înainte de lansare

- Verifică rezultatul GitHub Actions pentru commitul care va fi lansat și previzualizarea Vercel. Testele locale folosesc SmartPay simulat.
- Confirmă că proiectul Vercel folosește baza de producție corectă și că există un backup restaurabil. Nu schimba sau publica valorile `DATABASE_URL` și `BETTER_AUTH_SECRET`.
- Păstrează `BETTER_AUTH_SECRET` stabil. Schimbarea lui invalidează sesiunile de vizitator. Cu acces public activ, fiecare browser primește o gospodărie separată. Datele existente ale proprietarului devin accesibile prin autentificare.
- Verifică accesul contului proprietarului la datele sale înainte de a comunica lansarea. Pentru recuperarea parolei, configurează `RESEND_API_KEY`, `AUTH_EMAIL_FROM` și `BETTER_AUTH_URL` conform [ghidului](password-recovery.md), apoi testează livrarea cu un cont de test.
- Linkurile vechi de invitație nu mai sunt acceptate. Generează linkuri noi după autentificare și verifică membrii gospodăriei. Datele de vizitator pot fi transferate în cont numai după confirmare.
- Menține checkoutul SmartPay dezactivat până la contract, certificate și verificarea sandbox. Urmează [ghidul plăților](utility-payment-integration.md) pentru configurare și reconciliere.

## După lansare

Rulează `CASASMART_BASE_URL=https://domeniul-aplicatiei node scripts/smoke-public.mjs` într-un shell POSIX. În PowerShell, folosește `$env:CASASMART_BASE_URL='https://domeniul-aplicatiei'; node scripts/smoke-public.mjs`. Verificarea face doar cereri GET publice pentru paginile de autentificare, manifest, sesiune anonimă și protecția utilităților.

Verifică separat autentificarea, inventarul, fotografiile și facturile cu un cont autorizat. Testează o plată numai în sandbox, cu date de test. Dacă apare o problemă, revino la deploymentul anterior în Vercel și verifică starea datelor. Transferurile confirmate din gospodăria unui vizitator către cont rămân în baza de date; revenirea codului nu le inversează.
