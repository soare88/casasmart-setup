# Testează CasaSmart fără să atingi datele reale

Preview-ul Vercel folosește în prezent aceeași adresă de bază PostgreSQL ca producția. Nu îl folosi pentru a crea sau edita date până când configurarea bazei Preview nu este izolată. Nu am partajat și nu am schimbat accesul protejat la Preview.

## Demonstrație locală temporară

1. În terminal, deschide directorul proiectului CasaSmart și rulează `pnpm install --frozen-lockfile`.
2. Rulează `pnpm demo`. Comanda pregătește OCR-ul, construiește aplicația cu Webpack pentru compatibilitate Windows și pornește baza PostgreSQL temporară.
3. Deschide adresa locală afișată în același calculator și creează un cont de test cu un e-mail și o parolă demonstrative.
4. Testează inventarul, lista de cumpărături, fotografiile și camera, apoi Auto, Utilități, importul local de text/PDF și schimbarea parolei. În Utilități poți încerca „Simulează plata” pentru o factură de test.
5. Oprește demonstrația cu Ctrl+C. Baza temporară este ștearsă. Conturile și facturile adăugate în acest mod nu se păstrează.

Demonstrația folosește PostgreSQL WASM în memoria procesului, legat numai la localhost. Nu folosește `DATABASE_URL`, baza Neon, cheile Better Auth din Vercel, SmartPay sau secrete Resend. Checkoutul și reconcilierea cu SmartPay sunt dezactivate. Simularea locală înregistrează doar un rezultat de test, fără transfer de bani, și nu marchează factura ca achitată. Numele de model, codurile și referințele introduse sunt doar date de test. Dacă terminalul are `DATABASE_URL`, `NODE_ENV=production` sau variabilele Vercel definite, scriptul se oprește intenționat ca să prevină conectarea accidentală la date reale.

Pentru verificarea automată a fluxului de plată locală, rulează `pnpm test:guest:integration`. Testul folosește PostgreSQL temporar, autentifică un cont de probă, adaugă o factură, simulează plata, verifică prevenirea repetării și confirmă că factura rămâne neachitată.

Adresa `127.0.0.1` funcționează numai pe calculatorul pe care rulează demo-ul. Android nu o poate deschide prin shortcut. Pentru testarea camerei de pe telefon este necesar un URL HTTPS către demo. Nu folosi Vercel Preview cât timp folosește baza de producție.

Aceasta permite evaluarea locală a interfeței și a funcțiilor fără a conecta conturi reale la operatori. Preluarea facturilor prin e-mail, autentificarea Resend și plățile reale necesită integrarea și credentialele menționate în ghidurile de lansare.

## Verificarea camerei în browser

Testul automat poate confirma că dialogul scannerului deschide un flux video în Chrome, folosind o cameră simulată. Nu accesează camera fizică și nu testează permisiunile Android.

În PowerShell, setează calea către Chrome și rulează testul de integrare:

```powershell
$env:CASASMART_CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:CASASMART_TEST_BARCODE_BROWSER = 'true'
pnpm test:guest:integration
```
