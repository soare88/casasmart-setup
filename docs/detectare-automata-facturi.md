# Detectarea automată a facturilor la utilități

## Cum funcționează CasaSmart

Pentru fiecare furnizor și loc de consum, CasaSmart poate crea o adresă de primire unică, cu token aleator. Furnizorul trimite factura acolo, direct sau printr-o regulă de redirecționare a mesajelor. Resend livrează evenimentul `email.received` către ruta semnată `/api/webhooks/utility-inbox`. Ruta verifică semnătura, domeniul destinatarului și tokenul. Aplicația citește textul e-mailului și, când e nevoie, atașamentele PDF cu text selectabil. Suma, scadența și luna sunt precompletate într-o factură „De verificat”. Utilizatorul verifică documentul și confirmă adăugarea.

CasaSmart nu salvează automat o factură cu date ambigue. PDF-urile care sunt doar imagini nu sunt extrase de acest flux și cer import OCR/manual. Confirmarea rămâne necesară deoarece formatul și totalurile diferă între furnizori.

## Activarea recepției pe server

Înainte ca adresele să poată fi create, proprietarul proiectului trebuie să configureze în Resend un domeniu dedicat de recepție, apoi să adauge în Vercel, doar ca variabile server-side:

- `INVOICE_INBOUND_DOMAIN` cu domeniul verificat pentru recepție
- `RESEND_API_KEY` cu acces la API-ul de e-mail recepționat
- `INVOICE_INBOUND_WEBHOOK_SECRET` cu secretul de semnare Svix al webhook-ului Resend

Webhook-ul Resend trebuie să trimită evenimentul `email.received` la `https://casasmart-setup.vercel.app/api/webhooks/utility-inbox`. După configurare, se face un deployment nou și se verifică primirea unui e-mail de test, semnătura, destinatarul și atașamentul PDF. Nu introduce aceste chei în browser, în codul public sau în chat.

Nu configura mediul Preview cu baza de date de producție. Testul inițial trebuie făcut într-un mediu cu bază izolată și un e-mail de test.

## Configurarea fiecărui furnizor

1. În CasaSmart, deschide Utilități și creează câte o adresă pentru fiecare furnizor și loc de consum.
2. În contul oficial al furnizorului, activează factura electronică și folosește adresa CasaSmart ca destinatar dacă furnizorul permite această alegere.
3. Dacă factura ajunge mai întâi în căsuța ta personală, creează o regulă care redirecționează doar mesajele de factură de la acel furnizor către adresa dedicată. Nu redirecționa toată corespondența personală.
4. Dacă furnizorul cere confirmarea adresei noi, finalizează verificarea în serviciul lui înainte de a aștepta facturi.
5. La prima factură, verifică suma, scadența și perioada cu PDF-ul original, apoi confirmă importul în CasaSmart.

Furnizorii trebuie să permită sau să accepte livrarea facturii la adresa dedicată. PPC descrie activarea e-mailului din myPPC și pagina sa de activare, E.ON oferă factura electronică prin Myline, iar ENGIE documentează activarea prin e-mail din MyENGIE sau din formularul dedicat.

- [PPC – activarea facturii electronice](https://www.ppcenergy.ro/servicii-digitale/activare-factura-electronica/)
- [E.ON – informații Myline și factură electronică](https://www.eon.ro/info-myline)
- [ENGIE – activarea și primirea facturii pe e-mail](https://www.engie.ro/engieexplica-cum-pot-vedea-cea-mai-recente-factura-engie-online/)
- [Resend – recepția e-mailurilor și webhook-uri](https://resend.com/features/inbound)

## Limite și extinderi

- Adresele unice sunt create pentru PPC, E.ON, ENGIE, Electrica Furnizare, Hidroelectrica, Apa Nova, Digi, Orange și Vodafone.
- Conectarea directă cu un cont de client prin OAuth/API necesită o interfață oficială și acces acordat de furnizor. CasaSmart nu cere și nu stochează parolele conturilor de la furnizori și nu automatizează navigarea pe portalurile lor.
- Dacă un furnizor nu livrează factura prin e-mail, utilizatorul o poate importa manual. Integrarea directă cu portalul acelui furnizor rămâne o etapă separată, care cere acord și documentație tehnică oficială.
- Primirea prin Resend nu înseamnă plată. Plata este o operațiune separată și trebuie confirmată de un procesator autorizat înainte de a marca factura achitată.
