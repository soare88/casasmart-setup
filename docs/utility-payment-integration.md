undefined
## Adaptor SmartPay pregătit pentru sandbox

`lib/payments/smartpay.mjs` implementează transportul HTTPS cu mTLS, autentificarea, inițierea, reîmprospătarea tokenurilor și citirea statusului conform [specificației publice SmartPay](https://docs.pay.smartfintech.eu/). Hosturile sunt fixe, redirectul este verificat, iar suma este exprimată în bani întregi la intrare. Numai ACSC este clasificat ca decontare finală. `lib/payments/payment-secrets.mjs` oferă criptare autentificată pentru tokenuri, legată de gospodărie, factură și înregistrarea plății.

Adaptorul este o bibliotecă server-side, încă neconectată la interfață sau la registrul de plăți. Nu există plăți reale active. Nu folosi date de beneficiar introduse liber de utilizator. Înainte de conectare sunt necesare beneficiari și referințe de factură verificați, rezervarea tranzacțională a plății, stocarea criptată a tokenurilor, reconcilierea operațiunilor cu rezultat incert și actualizarea atomică a facturii după confirmarea finală. Revenirea din browser nu confirmă plata.

### Configurare de test

Configurează exclusiv pe server, în mediul de test, `SMARTPAY_ENV=sandbox`, `SMARTPAY_CLIENT_ID`, `SMARTPAY_CERT_BASE64`, `SMARTPAY_KEY_BASE64`, `SMARTPAY_RETURN_URL` (HTTPS pe domeniul aplicației) și `UTILITY_PAYMENT_TOKEN_KEY` (32 de octeți aleatorii în Base64). Certificatele și credențialele se obțin numai prin înrolarea contractuală. Nu le publica în Git sau în variabile NEXT_PUBLIC_. Cheia de criptare trebuie păstrată pentru recuperarea tokenurilor și rotită prin migrare controlată. Producția necesită suplimentar `SMARTPAY_ENABLE_LIVE=true`; această setare singură nu conectează plata la aplicație.

Pentru testele fără rețea rulează `node --test lib/payments/smartpay.test.mjs`. Ele verifică fluxul cu transport simulat, blocarea redirecturilor nepermise, statusurile și criptarea tokenurilor. Nu verifică accesul mTLS real, formatul efectiv al răspunsului sandbox sau decontarea bancară. Confirmă aceste elemente cu sandboxul partenerului înainte de activare. Documentația descrie `transactionStatus` în payload generic, deci maparea răspunsului trebuie confirmată în sandbox. La reîmprospătare specificația transmite refresh_token în query; evită jurnalizarea URL-urilor în infrastructură.
