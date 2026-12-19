# Lansarea utilităților CasaSmart

## Înainte de activare

1. Configurează o bază PostgreSQL separată pentru test. Verifică autentificarea și izolarea a două gospodării.
2. Obține acces contractual SmartPay și certificatul sandbox. Confirmă tipul de partener și formatul cererilor în sandbox. Pentru preluarea automată a facturilor este necesar un serviciu de facturare autorizat separat.
3. Verifică independent beneficiarul și IBAN-ul fiecărui furnizor. Verifică suma și referința pe factura originală.
4. Configurează pe server `SMARTPAY_ENV=sandbox`, `SMARTPAY_CLIENT_ID`, `SMARTPAY_CERT_BASE64`, `SMARTPAY_KEY_BASE64`, `SMARTPAY_RETURN_URL` (HTTPS pe /utilities), `UTILITY_BILL_REFERENCE_KEY` și `UTILITY_PAYMENT_TOKEN_KEY`. Cheile de criptare trebuie să aibă câte 32 de octeți aleatori, codificați Base64. Nu le publica în Git sau în variabile NEXT_PUBLIC_.
5. După verificarea configurației, setează `SMARTPAY_VERIFIED_PAYEES` cu beneficiarii validați și `SMARTPAY_CHECKOUT_ENABLED=true` numai în mediul de test. Testează anularea, expirarea, răspunsurile întârziate și prevenirea plăților duplicate.
6. Pentru reconciliere configurează `CRON_SECRET` cu cel puțin 32 de caractere aleatoare și `SMARTPAY_RECONCILIATION_ENABLED=true`. Verifică în Vercel executarea programării și monitorizează răspunsurile 503.

## Producție și incidente

Folosește credențiale de producție distincte și o bază de producție separată. Activează `SMARTPAY_ENV=production` și `SMARTPAY_ENABLE_LIVE=true` numai după validarea contractuală și testarea sandbox. Activează checkoutul controlat după aprobarea lansării. Verifică traseul real al unei facturi cu furnizorul.

Dacă rezultatul unei plăți este incert, oprește inițierile noi dezactivând checkoutul. Păstrează cheile și configurația necesare verificării stărilor existente. Verifică tranzacția la partener înainte de orice nouă încercare. Nu marca manual o plată online ca decontată pe baza revenirii din browser. Verifică separat rambursările și eventualele diferențe de încasare cu furnizorul.

Rulează `pnpm test:payments:integration` pentru testele locale cu SmartPay simulat. Acestea nu confirmă accesul mTLS sau decontarea reală.

Referințe [SmartPay](https://docs.pay.smartfintech.eu/) și [Vercel Schedules](https://vercel.com/docs/schedules).
