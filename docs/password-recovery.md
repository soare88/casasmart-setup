# Recuperarea parolei
Configurează în Vercel, pentru producție:
- RESEND_API_KEY — cheia Resend cu drept de trimitere.
- AUTH_EMAIL_FROM — expeditor dintr-un domeniu verificat în Resend.
- BETTER_AUTH_URL — adresa HTTPS publică exactă a aplicației.

Reimplementează aplicația după configurare. Din autentificare, apasă „Am uitat parola”. Linkul expiră după o oră și schimbarea parolei revocă sesiunile existente. Verifică livrarea cu un cont de test. Dacă trimiterea eșuează, verifică jurnalul funcției și configurația Resend. Cheia nu se publică în Git.
