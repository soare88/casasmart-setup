# Testează CasaSmart fără să atingi datele reale

Preview-ul Vercel folosește în prezent aceeași adresă de bază PostgreSQL ca producția. Nu îl folosi pentru a crea sau edita date până când configurarea bazei Preview nu este izolată. Nu am partajat și nu am schimbat accesul protejat la Preview.

## Demonstrație locală temporară

1. În terminal, deschide directorul proiectului CasaSmart și rulează pnpm install --frozen-lockfile.
2. Construiește aplicația cu pnpm build.
3. Pornește demonstrația cu node scripts/start-local-demo.mjs.
4. Deschide adresa locală afișată în terminal și creează un cont de test cu un e-mail și o parolă demonstrative.
5. Testează inventarul, lista de cumpărături, fotografiile și camera pe dispozitivul local, apoi Auto, Utilități, importul local de text/PDF și schimbarea parolei.
6. Oprește demonstrația cu Ctrl+C. Baza temporară este ștearsă; conturile și facturile adăugate în acest mod nu se păstrează.

Demonstrația folosește PostgreSQL WASM în memoria procesului, legat numai la localhost. Nu folosește DATABASE_URL, baza Neon, cheile Better Auth din Vercel, SmartPay sau secrete Resend. Checkoutul este dezactivat. Numele de model, codurile și referințele introduse sunt doar date de test.

Aceasta permite evaluarea locală a interfeței și a funcțiilor fără a conecta conturi reale la operatori. Preluarea facturilor prin e-mail, autentificarea Resend și plățile reale necesită integrarea și credentialele menționate în ghidurile de lansare.
