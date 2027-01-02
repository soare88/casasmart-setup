# Starea lansării CasaSmart

Reverificată la 2 ianuarie 2027 pentru variabilele Vercel, PR-uri și deployment-uri. Verificările tehnice istorice sunt datate în punctele respective.

## Accesul contului proprietarului

- Vercel CLI 59.24.0 este autentificat în contul proprietarului și a găsit proiectul `casasmart-setup`.
- `BETTER_AUTH_SECRET` există în Production, Preview și Development. `BETTER_AUTH_URL`, `RESEND_API_KEY` și `AUTH_EMAIL_FROM` lipsesc din toate cele trei medii.
- Recuperarea parolei prin e-mail nu este disponibilă până când sunt configurate cheia Resend de trimitere, un domeniu expeditor verificat și URL-ul HTTPS al aplicației. Nu am schimbat parola sau datele gospodăriei în acest audit.
- Scriptul administrativ de resetare trebuie rulat doar după identificarea proiectului și mediului corect și după verificarea contului existent. Procedura schimbă acreditarea, revocă sesiunile și păstrează gospodăria și datele. Nu expune parola prin argumente sau printr-o rută web.

## Diagnosticare de autentificare

- În Vercel → Logs filtrează proiectul `casasmart-setup`, mediul Production și nivelul Error. În CLI: `vercel logs --project casasmart-setup --scope soaresoare88-3085s-projects --environment production --level error --since 1h`.
- Ruta `/api/auth/*` scrie evenimentul `auth_api_server_error` pentru răspunsuri 5xx, cu metoda, calea și codul HTTP. Nu loghează corpul cererii, e-mailul sau parola.
- Autentificările respinse cu 4xx nu sunt logate; verifică e-mailul/parola în interfață, fără să copiezi parola în loguri sau chat.
- La 26 decembrie 2026, interogarea Vercel pentru erori Production din ultimele 7 zile nu a returnat evenimente.

## Facturi și plăți

- CasaSmart permite înregistrarea și urmărirea facturilor. Primirea automată prin e-mail folosește un webhook Resend semnat, adrese cu token privat și confirmare manuală a fiecărei facturi extrase.
- La verificarea directă a variabilelor Production în Vercel, `INVOICE_INBOUND_DOMAIN` era configurată, `INVOICE_INBOUND_WEBHOOK_SECRET` exista dar avea valoare goală, iar `RESEND_INBOUND_API_KEY` lipsea. Prin urmare, inboxul automat nu este configurat funcțional. Verifică valoarea secretului în Vercel; pentru webhook se folosește signing secret-ul Resend (`whsec_...`), iar cheia inbound este separată de `RESEND_API_KEY`, folosită la trimiterea e-mailurilor.
- `DATABASE_URL` este atașată tuturor celor trei medii prin aceeași configurație Vercel. Nu crea și nu modifica facturi, vehicule sau alte date în Preview până când baza Preview nu este izolată de producție.
- Ghidul pentru activarea recepției și pașii pentru PPC, E.ON și ENGIE este în [`docs/detectare-automata-facturi.md`](detectare-automata-facturi.md).
- Plata SmartPay reală rămâne dezactivată implicit. Nu există variabile `SMARTPAY_*` în cele trei medii Vercel. Activarea cere acreditări de partener, certificat mTLS, beneficiari verificați și validare contractuală în sandbox.
- Demo-ul local simulează un rezultat numai cu baza temporară PostgreSQL WASM pe `127.0.0.1`. Nu trimite bani și nu marchează factura ca achitată. Guard-ul refuză Vercel și conexiunile către baze care nu sunt locale.

## Verificări tehnice

- `node scripts/test-all.mjs` a trecut cu 50 de teste, inclusiv testele pentru lista termenelor auto scadente și apropiate. Integrările PostgreSQL WASM pentru plăți, facturi, vehicule și buget au trecut.
- GitHub Actions run #58 și check-ul Vercel au trecut pentru actualizarea Auto; aceasta nu schimbă producția.
- `pnpm exec tsc --noEmit` a trecut.
- `pnpm exec next build --webpack` a trecut local. Logul local a avertizat că nu era configurat `BETTER_AUTH_URL` și a afișat avertismentul pentru secretul local implicit. În Vercel, `BETTER_AUTH_SECRET` există, dar `BETTER_AUTH_URL` lipsește.
- Personalizarea permite șase culori de accent salvate individual pe cont și categorii create de utilizator, partajate în gospodărie.
- Scannerul așteaptă cadre video înainte să confirme pornirea și încearcă o constrângere generală dacă preferința pentru camera din spate eșuează. Testul automat folosește flux video simulat; accesul la o cameră fizică Android nu este confirmat.
- Cererea HTTP anonimă către Preview este redirecționată la Vercel SSO (HTTP 302). Testarea în browser cere autentificarea în echipa Vercel; URL-ul Preview nu este public.
- Proiectul listează o resursă Neon, dar acest lucru nu confirmă ramuri separate pentru fiecare Preview. Integrarea Neon Vercel are modul „Link Existing Neon Account” pentru ramuri Preview; configurează-l pe o bază de test cu date sintetice. O ramură copy-on-write din producție poate conține datele personale din producție. Vezi [Neon pe Vercel](https://vercel.com/marketplace/neon) și [avertismentul Vercel despre date personale în medii efemere](https://vercel.com/i/ephemeral-environments).
- La 2 ianuarie 2027, deploymentul Production era Ready, cu aliasul `https://casasmart-setup.vercel.app`, pe commitul `20b445301a9876e8a9c4d69b1de4370d792dfec9` de pe `main`. Preview-ul PR #52 pentru commitul `0591bdae28fb36001cb50b12e7168995ce29b27a` era Ready la [`https://casasmart-setup-kdhhykhky-soaresoare88-3085s-projects.vercel.app`](https://casasmart-setup-kdhhykhky-soaresoare88-3085s-projects.vercel.app). Din cauza bazei partajate, Preview-ul nu este sigur pentru teste care scriu date.
- PR #45 a fost unit la 29 decembrie 2026. La ultima verificare, Production rula commitul `20b445301a9876e8a9c4d69b1de4370d792dfec9` de pe `main`.

## Ce rămâne pentru lansarea completă

1. Configurează integrarea Neon Preview cu o bază de test care conține doar date sintetice și verifică izolarea înainte de orice scriere.
2. Configurează recuperarea parolei prin Resend și URL-ul HTTPS, apoi testează un e-mail de recuperare fără a modifica datele gospodăriei.
3. Configurează inboxul Resend într-un mediu sigur, apoi testează primirea, extragerea și confirmarea unei facturi de probă.
4. Obține acces contractual și acreditări SmartPay sau ale unui agregator compatibil web/PWA, validează în sandbox și activează plățile reale numai după verificarea statusului final.
5. Configurează o sursă de reduceri cu prețuri verificate pe sucursală. Pagina Oferte rămâne fără rezultate până atunci.
6. Revizuiește și unește PR #52 după aprobarea modificărilor.
