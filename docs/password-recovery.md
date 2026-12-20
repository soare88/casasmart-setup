# Recuperarea parolei

## Resetare asistată de operator

Un operator autorizat cu acces la baza corectă poate rula local `node scripts/reset-password-admin.mjs` într-un terminal interactiv cu `DATABASE_URL` furnizat securizat. De exemplu, după autentificarea CLI în echipa Vercel corectă, se poate folosi `vercel env run -e production --project casasmart-setup -- node scripts/reset-password-admin.mjs` cu scope-ul echipei potrivite. Verifică proiectul și mediul înainte de confirmare. Utilizatorul introduce personal parola nouă, care nu este afișată sau transmisă prin argumente. Scriptul actualizează acreditarea contului existent, revocă sesiunile și linkurile de resetare ale acelui cont și păstrează gospodăria, facturile și inventarul. Nu publica scriptul ca rută HTTP. Testează cu `node --test tests/auth-admin-reset.test.mjs`.
Configurează în Vercel, pentru producție:
- RESEND_API_KEY — cheia Resend cu drept de trimitere.
- AUTH_EMAIL_FROM — expeditor dintr-un domeniu verificat în Resend.
- BETTER_AUTH_URL — adresa HTTPS publică exactă a aplicației.

Reimplementează aplicația după configurare. Din autentificare, apasă „Am uitat parola”. Linkul expiră după o oră și schimbarea parolei revocă sesiunile existente. Verifică livrarea cu un cont de test. Dacă trimiterea eșuează, verifică jurnalul funcției și configurația Resend. Cheia nu se publică în Git.
