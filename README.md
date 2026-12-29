# CasaSmart

CasaSmart este o aplicație web mobilă pentru organizarea gospodăriei. Interfața existentă este păstrată pentru telefon, tabletă și desktop.

## Funcții disponibile

- Inventar cu fotografii, scanare de coduri de bare și sugestii din catalogul de produse
- Listă de cumpărături și bugetul gospodăriei
- Facturi cu import local din text, PDF sau fotografie și recunoaștere OCR în română
- Evidența mașinilor, termenelor ITP/RCA și consumului de combustibil
- Conturi și gospodării separate, cu acces protejat la Utilități

Importul facturilor este local și necesită verificarea câmpurilor extrase. Primirea automată prin e-mail cere configurarea Resend. Plățile SmartPay reale sunt dezactivate până la accesul de partener și verificarea în sandbox.

## Testare sigură pe laptop

Cerințe

- Node.js 24
- pnpm 12.3.4

În terminal, din rădăcina proiectului, rulează:

```powershell
pnpm install --frozen-lockfile
pnpm demo
```

Deschide adresa locală afișată în terminal și creează un cont demonstrativ. Demo-ul folosește PostgreSQL WASM în memorie și se leagă numai la `127.0.0.1`. Datele dispar la oprire. Scriptul refuză pornirea dacă găsește `DATABASE_URL` sau `NODE_ENV=production`.

`127.0.0.1` este accesibil doar pe calculatorul care rulează demo-ul. Pentru testarea camerei pe Android este necesar un URL HTTPS temporar. Nu folosi Vercel Preview pentru a crea sau edita date cât timp acesta folosește baza de producție.

## Verificări

```powershell
pnpm test
```

Testul browser cu cameră simulată poate fi activat separat:

```powershell
$env:CASASMART_CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:CASASMART_TEST_BARCODE_BROWSER = 'true'
pnpm test:guest:integration
```

Ghiduri suplimentare se găsesc în [`docs`](docs/).
