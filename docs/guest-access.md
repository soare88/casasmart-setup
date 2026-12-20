# Acces public și datele gospodăriei

Cu `CASASMART_PUBLIC_ACCESS=true`, vizitatorii pot folosi inventarul și lista de cumpărături într-o gospodărie separată pentru fiecare browser. Sesiunea este identificată printr-un cookie semnat, HTTP-only, cu durata de 180 de zile. În producție cookie-ul este Secure și folosește prefixul `__Host-`. Păstrează `BETTER_AUTH_SECRET` configurat cu cel puțin 32 de octeți aleatorii. Dacă secretul lipsește, accesul de vizitator este refuzat.

Datele existente ale proprietarului rămân în gospodăria lui și sunt disponibile după autentificare. Vizitatorii nu primesc acces la acestea. Utilitățile și invitațiile cer în continuare autentificare. Ștergerea cookie-ului sau expirarea lui poate împiedica recuperarea datelor de vizitator.

După autentificare, dacă browserul are inventar sau listă de cumpărături de vizitator, aplicația oferă transferul lor în gospodăria contului. Transferul cere confirmare, păstrează înregistrările și nu mută facturi sau plăți. Pentru date partajate între dispozitive, autentifică membrii familiei și folosește invitațiile.

Pentru testare, rulează `pnpm build`, apoi `pnpm test:guest:integration`. Testul pornește Next.js și PostgreSQL în memorie pe localhost, verifică izolarea a doi vizitatori, accesul la fotografii, protecția utilităților și transferul către un cont local. Nu folosește date de producție.
