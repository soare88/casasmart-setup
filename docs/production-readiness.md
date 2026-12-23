# Starea lansării CasaSmart

Verificată la 23 decembrie 2026. Starea codului, testelor și deploymentului sunt raportate separat.

## Accesul contului proprietarului

- Înregistrarea anterioară din acest document afirma că parola contului proprietarului a fost resetată în producție la 21 decembrie și că datele gospodăriei au fost păstrate. Această verificare nu a putut fi repetată în auditul curent, deoarece conexiunea Vercel disponibilă nu listează proiectul CasaSmart și nu oferă acces la baza lui.
- Pagina „Am uitat parola” trimite mesaj numai când sunt configurate `RESEND_API_KEY` și `AUTH_EMAIL_FROM`. Fără acestea, formularul este dezactivat și explică faptul că recuperarea prin e-mail nu este disponibilă.
- Înregistrarea anterioară spunea că acele două variabile lipsesc din producție. Starea lor actuală nu poate fi confirmată prin conexiunea Vercel curentă.
- Scriptul administrativ de resetare trebuie rulat doar după identificarea proiectului și mediului corect și după verificarea contului existent. Procedura schimbă acreditarea, revocă sesiunile și păstrează gospodăria și datele. Nu expune parola prin argumente sau printr-o rută web.

## Facturi și plăți

- CasaSmart permite înregistrarea și urmărirea facturilor. Primirea automată prin e-mail folosește un webhook Resend semnat, adrese cu token privat și confirmare manuală a fiecărei facturi extrase.
- Activarea inboxului de e-mail cere `INVOICE_INBOUND_DOMAIN`, `INVOICE_INBOUND_WEBHOOK_SECRET` și `RESEND_INBOUND_API_KEY`, plus domeniul și webhookul de primire configurate în Resend. Folosește o cheie inbound separată de `RESEND_API_KEY`, care este rezervată trimiterii e-mailurilor de resetare. Configurația curentă din Vercel nu a putut fi inspectată.
- Ghidul pentru activarea recepției și pașii pentru PPC, E.ON și ENGIE este în [`docs/detectare-automata-facturi.md`](detectare-automata-facturi.md).
- Plata SmartPay reală rămâne dezactivată implicit. Ea cere acreditări de partener, certificat mTLS, beneficiari verificați și validare contractuală în sandbox.
- Demo-ul local poate simula o plată numai cu baza temporară PostgreSQL WASM pe `127.0.0.1`. Nu trimite bani și nu marchează factura ca achitată. Guard-ul refuză Vercel și conexiunile către baze care nu sunt locale.

## Verificări tehnice

- `pnpm test` a trecut cu 42 de teste. Include securitatea plăților și inboxului, catalogul, reducerile, vehiculele, finanțele gospodăriei și personalizarea.
- `pnpm test:guest:integration` a trecut cu PostgreSQL temporar. Verifică salvarea culorii pe cont, salvarea categoriilor pe gospodărie, izolarea dintre gospodării, ștergerea unei categorii cu mutarea produselor la „Altele”, factura și simularea fără plată reală.
- `pnpm exec tsc --noEmit` și `pnpm exec next build --webpack` au trecut local. Buildul folosește Webpack pentru compatibilitate cu Windows.
- Aplicația are o pagină Personalizare cu șase culori de accent salvate individual pe cont și categorii implicite protejate. Categoriile noi sunt partajate în gospodărie și pot fi eliminate.
- Scannerul încearcă o constrângere video generală dacă preferința pentru camera din spate eșuează. Așteaptă cadre video înainte să raporteze camera pornită și afișează o explicație dacă nu primește imagine în 10 secunde.
- GitHub Actions pentru PR #45, rularea 29, a trecut pentru commitul `98559a98e8cce53f912765392700f07370b352ec`, inclusiv testul de scanner cu flux video simulat. Testul nu verifică o cameră fizică Android.
- GitHub a raportat finalizarea deploymentului Vercel Preview pentru acel commit. Acest status nu verifică rutele sau variabilele runtime. Conectorul Vercel curent a returnat zero proiecte la căutarea CasaSmart și 404 la citirea deploymentului.
- PR #45 este încă draft și nu a fost unit. Codul său nu este confirmat ca fiind în producția publică.

## Ce rămâne pentru lansarea completă

1. Restaurează accesul la proiectul Vercel corect și verifică mediile și URL-ul bazei de date.
2. Confirmă starea contului proprietarului și configurează recuperarea prin e-mail cu domeniu expeditor verificat.
3. Configurează inboxul Resend într-un mediu sigur, apoi testează primirea, extragerea și confirmarea unei facturi de probă.
4. Obține acces contractual și acreditări SmartPay sau ale unui agregator compatibil web/PWA, validează în sandbox și activează plățile reale numai după verificarea statusului final.
5. Configurează o sursă de reduceri cu prețuri verificate pe sucursală. Pagina Oferte rămâne goală până atunci.
6. Revizuiește și unește PR #45 după aprobarea modificărilor.
