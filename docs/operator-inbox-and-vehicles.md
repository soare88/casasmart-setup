# Facturi primite și vehicule

## Facturi

În **Utilități → Operatorii tăi**, selectează operatorul, serviciul și locul de consum. După configurarea serverului, aplicația creează o adresă unică de primire. Configurează în căsuța ta o regulă de redirecționare numai pentru facturile acelui operator. Verifică expeditorul și filtrează cât mai strict. Adresa de primire trebuie păstrată privată.

Pentru erori interne, deschide Vercel → Logs și filtrează după ruta `/api/webhooks/utility-inbox` sau evenimentul `utility_invoice_webhook_processing_failed`; câmpul `stage` indică dacă a eșuat pregătirea inboxului, căutarea adresei, deduplicarea, citirea mesajului/atașamentelor ori salvarea. Logul nu include adresa destinatarului, ID-ul mesajului sau chei. Mesajele apar în lista de verificare la primire. Aplicația încearcă să extragă suma, scadența și luna din text sau din PDF-uri cu text selectabil. Formatele necunoscute, scanările și documentele protejate pot necesita completare manuală. Confirmă datele folosind factura originală. Un mesaj primit nu dovedește autenticitatea operatorului și nu inițiază plăți. Retrimiterea aceluiași mesaj de către serviciul de primire este deduplicată după ID. Două e-mailuri distincte pot genera două propuneri.

### Configurarea serverului

Este necesar un cont Resend cu domeniu de primire configurat sau subdomeniul de primire oferit de Resend.

1. Configurează `INVOICE_INBOUND_DOMAIN` cu domeniul de primire, `RESEND_INBOUND_API_KEY` cu o cheie ce poate citi mesajele primite și `INVOICE_INBOUND_WEBHOOK_SECRET` cu secretul de semnare al webhookului. Folosește cont Resend separat pentru cheia de inbound și păstrează secretele exclusiv pe server. `RESEND_API_KEY` rămâne pentru trimiterea e-mailurilor de resetare a parolei.
2. În Resend configurează evenimentul `email.received` către `https://<domeniul-aplicației>/api/webhooks/utility-inbox`. Redeployează aplicația după configurare.
3. Testează cu un mesaj de probă și verifică lista de propuneri. Verifică politica de retenție a mesajelor la Resend. Aplicația stochează numai câmpurile extrase și starea propunerii. Resend procesează mesajul și anexele.

Documentație [primire Resend](https://resend.com/docs/dashboard/receiving/introduction) și [verificarea semnăturii](https://resend.com/docs/webhooks/verify-webhooks-requests).

### Conectarea directă la operatori

Lista din aplicație este un selector de operatori, fără acces automat la conturile lor. Pentru preluare directă sunt necesare API-uri și acorduri de integrare cu fiecare operator sau cu un partener agregator. [Pago B2B](https://www.pago.ro/b2b) descrie un proces de parteneriat și SDK. Nu există aici o integrare activă Pago. Nu introduce parolele operatorilor în CasaSmart.

## Auto

În **Auto**, adaugă vehiculele gospodăriei și kilometrajul. Introdu datele de expirare pentru ITP, RCA și, opțional, CASCO și rovinietă. CasaSmart afișează zilele rămase și o listă comună cu termenele scadente sau apropiate în următoarele 30 de zile. Din fiecare rând poți adăuga alerta în calendar; evenimentul propune o notificare cu șapte zile înainte. Acesta propune o alertă cu șapte zile înainte. Datele nu se actualizează automat la autorități sau asigurători.

Opțional, înregistrează distanța și litrii consumați pentru fiecare interval. Media este calculată din totalul litrilor împărțit la totalul kilometrilor, în l/100 km. Pentru vehicule electrice, istoricul în litri nu este relevant. Kilometrajul se actualizează manual.

## Acces și parolă

Din **Cont → Setări cont** poți schimba parola folosind parola curentă. La autentificare, opțiunea de păstrare a sesiunii este activată implicit. Sesiunile persistente au o durată de 90 de zile și sunt reînnoite la utilizare după o zi. Deconectarea, revocarea sau ștergerea cookie-urilor pot cere o nouă autentificare.

Pentru recuperare prin e-mail, configurează `RESEND_API_KEY`, `AUTH_EMAIL_FROM` dintr-un domeniu verificat și `BETTER_AUTH_URL` cu adresa HTTPS a aplicației. Linkul expiră într-o oră. Fără serviciul de e-mail configurat, un administrator cu acces la baza corectă poate folosi procedura din [password-recovery.md](password-recovery.md).
