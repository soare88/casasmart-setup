# Detectarea automată a facturilor la utilități

## Cum funcționează CasaSmart

Pentru fiecare furnizor și loc de consum, CasaSmart poate crea o adresă de primire unică, cu token aleator. Furnizorul trimite factura acolo, direct sau printr-o regulă de redirecționare a mesajelor. Resend livrează evenimentul `email.received` către ruta semnată `/api/webhooks/utility-inbox`. Ruta verifică semnătura, domeniul destinatarului și tokenul. Aplicația compară câmpurile din e-mail cu textul din până la două atașamente PDF de maximum 4 MB fiecare, pentru a detecta valori contradictorii. Dacă PDF-ul nu are text selectabil și câmpurile lipsesc, funcția poate rula local OCR în română pentru un singur document de cel mult trei pagini. Suma, scadența și luna sunt precompletate într-o factură „De verificat”. Utilizatorul verifică documentul și confirmă adăugarea.

CasaSmart nu salvează automat o factură cu date ambigue. OCR-ul de pe server folosește modelul românesc Tesseract inclus în aplicație. Rezultatul OCR cu încredere globală sub 60% este ignorat. Fișierul este citit în memoria funcției și nu este salvat în baza de date sau trimis către alt serviciu OCR. Documentul ajunge la Resend prin e-mailul furnizorului și este preluat de funcția CasaSmart pentru analiză. Câmpurile extrase rămân o ciornă pentru verificare manuală, deoarece formatele și totalurile diferă între furnizori.

## Activarea recepției pe server

Înainte ca adresele să poată fi create, proprietarul proiectului trebuie să configureze în Resend un domeniu dedicat de recepție, apoi să adauge în Vercel, doar ca variabile server-side:

- `INVOICE_INBOUND_DOMAIN` cu domeniul verificat pentru recepție
- `RESEND_API_KEY` cu acces la API-ul de e-mail recepționat
- `INVOICE_INBOUND_WEBHOOK_SECRET` cu secretul de semnare Svix al webhook-ului Resend

Webhook-ul Resend trebuie să trimită evenimentul `email.received` la `https://casasmart-setup.vercel.app/api/webhooks/utility-inbox`. După configurare, se face un deployment nou și se verifică primirea unui e-mail de test, semnătura, destinatarul și atașamentul PDF. Nu introduce aceste chei în browser, în codul public sau în chat.

Nu configura mediul Preview cu baza de date de producție. Testul inițial trebuie făcut într-un mediu cu bază izolată și un e-mail de test.

## Configurarea fiecărui furnizor

1. În CasaSmart, deschide Utilități și creează câte o adresă pentru fiecare furnizor și loc de consum.
2. Activează factura electronică în contul furnizorului și păstrează adresa ta obișnuită de e-mail ca adresă principală.
3. Creează în serviciul tău de e-mail o regulă de redirecționare doar pentru mesajele cu facturi de la furnizorul respectiv către adresa CasaSmart. Nu redirecționa toată corespondența personală.
4. Dacă furnizorul permite explicit un destinatar suplimentar și confirmarea acestuia poate fi terminată în portal, poți folosi direct adresa CasaSmart. CasaSmart nu afișează mesajele de verificare și nu trebuie să primească parola contului de client.
5. La prima factură, verifică suma, scadența și perioada cu PDF-ul original, apoi confirmă importul în CasaSmart.

Furnizorii trebuie să permită sau să accepte livrarea facturii la adresa dedicată. CasaSmart recomandă redirecționarea selectivă din căsuța personală, ca să nu se piardă mesajele de confirmare ale furnizorului. Pașii confirmați din paginile oficiale sunt:

- PPC: myPPC → Contul meu → Factura electronică → selectează „EMAIL” pentru locul de consum și salvează. Pagina descrie activarea prin e-mail, dar nu confirmă un destinatar secundar.
- E.ON: activează factura electronică în Myline. Pagina E.ON confirmă primirea prin e-mail și faptul că factura poate fi trimisă mai departe din mesajul primit.
- ENGIE: MyENGIE → Contracte și locuri de consum → alege locul → activează factura pe e-mail și validează adresa. Este disponibil și formularul oficial de activare.

CasaSmart nu poate citi codurile de verificare trimise către adresa sa de recepție. Dacă un furnizor permite doar înlocuirea adresei principale sau cere o confirmare care nu poate fi completată în portal, păstrează e-mailul personal și configurează redirecționarea selectivă în propria căsuță.

- [PPC – activarea facturii electronice](https://www.ppcenergy.ro/servicii-digitale/activare-factura-electronica/)
- [E.ON – informații Myline și factură electronică](https://www.eon.ro/info-myline)
- [ENGIE – activarea și primirea facturii pe e-mail](https://www.engie.ro/engieexplica-cum-pot-vedea-cea-mai-recente-factura-engie-online/)
- [ENGIE – întrebări frecvente și activarea facturii prin e-mail](https://www.engie.ro/intrebari-frecvente/)
- [Resend – recepția e-mailurilor și webhook-uri](https://resend.com/features/inbound)

## Limite și extinderi

- Adresele unice sunt create pentru PPC, E.ON, ENGIE, Electrica Furnizare, Hidroelectrica, Apa Nova, Digi, Orange și Vodafone.
- Conectarea directă cu un cont de client prin OAuth/API necesită o interfață oficială și acces acordat de furnizor. CasaSmart nu cere și nu stochează parolele conturilor de la furnizori și nu automatizează navigarea pe portalurile lor.
- Dacă un furnizor nu livrează factura prin e-mail, utilizatorul o poate importa manual. Integrarea directă cu portalul acelui furnizor rămâne o etapă separată, care cere acord și documentație tehnică oficială.
- Primirea prin Resend nu înseamnă plată. Plata este o operațiune separată și trebuie confirmată de un procesator autorizat înainte de a marca factura achitată.
