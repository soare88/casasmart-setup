# CasaSmart

Aplicație Next.js pentru organizarea gospodăriei. Pentru dezvoltare locală, instalați dependențele cu pnpm install și porniți aplicația cu pnpm dev. Sunt necesare variabilele de mediu folosite de autentificare și baza de date.

## Configurarea resetării parolei

Resetarea trimite un link prin Resend. Înainte de publicare:

1. Verificați un domeniu de trimitere în contul Resend.
2. Creați o cheie API Resend.
3. În Vercel, deschideți proiectul CasaSmart, apoi Settings → Environment Variables.
4. Adăugați RESEND_API_KEY cu cheia Resend și RESEND_FROM_EMAIL cu expeditorul verificat, de exemplu CasaSmart <no-reply@domeniul-tau.ro>. Selectați Production și Preview.
5. Redeployați proiectul pentru ca funcția să citească variabilele noi.

Pentru dezvoltare locală, puneți aceleași variabile într-un fișier .env.local și reporniți serverul. Nu publicați cheia API în repository și nu folosiți un expeditor care nu este verificat la Resend.

Linkurile de resetare sunt valabile o oră. După schimbarea parolei, sesiunile active sunt revocate.
