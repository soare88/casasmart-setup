# Detectarea automată a facturilor la utilități

## Cum funcționează CasaSmart

Pentru fiecare furnizor și loc de consum, CasaSmart poate crea o adresă de primire unică, cu token aleator. Furnizorul trimite factura acolo, direct sau printr-o regulă de redirecționare a mesajelor. Resend livrează evenimentul `email.received` către ruta semnată `/api/webhooks/utility-inbox`. Ruta verifică semnătura, domeniul destinatarului și tokenul. Aplicația compară câmpurile din e-mail cu textul din până la două atașamente PDF de maximum 4 MB fiecare, pentru a detecta valori contradictorii. Dacă PDF-ul nu are text selectabil și câmpurile lipsesc, funcția poate rula local OCR în română pentru un singur document de cel mult trei pagini. Suma, scadența și luna sunt precompletate într-o factură „De verificat”. Utilizatorul verifică documentul și confirmă adăugarea.

CasaSmart nu salvează automat o factură cu date ambigue. OCR-ul de pe server folosește modelul românesc Tesseract inclus în aplicație. Rezultatul OCR cu încredere globală sub 60% este ignorat. Fișierul este citit în memoria funcției și nu este salvat în baza de date sau trimis către alt serviciu OCR. Documentul ajunge la Resend prin e-mailul furnizorului și este preluat de funcția CasaSmart pentru analiză. Câmpurile extrase rămân o ciornă pentru verificare manuală, deoarece formatele și totalurile diferă între furnizori.

## Activarea recepției pe server

Înainte ca adresele să poată fi create, proprietarul proiectului trebuie să configureze în Resend un domeniu dedicat de recepție, apoi să adauge în Vercel, doar ca variabile server-side:

- `INVOICE_INBOUND_DOMAIN` cu domeniul verificat pentru recepție
- `RESEND_INBOUND_API_KEY` pentru citirea mesajelor și atașamentelor primite
- `INVOICE_INBOUND_WEBHOOK_SECRET` cu secretul de semnare Svix al webhook-ului Resend

### Pașii în Resend și Vercel

1. În Resend, deschide Emails → Receiving. Pentru o probă, poți folosi domeniul de test Resend afișat acolo, de forma `<id>.resend.app`. Pentru utilizare permanentă, adaugă un subdomeniu dedicat, de exemplu `facturi.exemplu.ro`, activează Receiving și publică în DNS înregistrarea MX exactă pe care o afișează Resend. Folosește un subdomeniu, nu domeniul rădăcină care poate primi deja e-mailul personal. Valorile MX diferă după domeniu și regiune, deci copiază-le din contul Resend.
2. În Resend → Webhooks, creează un endpoint cu URL-ul `https://casasmart-setup.vercel.app/api/webhooks/utility-inbox` și selectează numai evenimentul `email.received`. Copiază `Signing secret` al webhook-ului, care începe cu `whsec_`.
3. În Resend → API keys, creează o cheie separată cu `Full access` pentru primire și atașamente. Cheia de resetare a parolei, `RESEND_API_KEY`, trebuie să fie separată și poate avea doar `Sending access`.
4. În Vercel → proiectul CasaSmart → Settings → Environment Variables, caută pe rând `INVOICE_INBOUND_DOMAIN`, `RESEND_INBOUND_API_KEY` și `INVOICE_INBOUND_WEBHOOK_SECRET`. Dacă un nume există deja, apasă meniul `⋯` → `Edit` și înlocuiește valoarea; nu crea un rând duplicat. Dacă lipsește, apasă `Add New`. Pune domeniul la `INVOICE_INBOUND_DOMAIN`, cheia Full access la `RESEND_INBOUND_API_KEY` și secretul `whsec_...` la `INVOICE_INBOUND_WEBHOOK_SECRET`. Selectează Production; cheia și secretul sunt secrete, domeniul este configurație. Nu folosi prefixul `NEXT_PUBLIC_`.
5. Aplică variabilele în Production numai când domeniul de recepție și webhook-ul sunt gata. Aplică-le în Preview doar după ce mediul Preview folosește o bază de date izolată de producție. După salvare, apasă `Redeploy`, deoarece deploymenturile existente nu preiau retroactiv valorile noi.
5. După redeploy, deschide Utilități cu un cont autentificat și verifică dacă inboxul indică faptul că este configurat. Adaugă furnizorul și locul de consum pentru a obține adresa privată. Trimite un e-mail de probă cu un PDF, verifică valorile din ciorna „De verificat”, apoi confirmă manual factura.

`RESEND_INBOUND_API_KEY` trebuie să poată citi mesajele și atașamentele primite. Resend oferă doar chei `Full access` și `Sending access`; endpointurile Receiving cer `Full access`. O astfel de cheie poate crea, citi, modifica și șterge toate resursele contului Resend. Păstrează cheia într-un cont/team Resend dedicat CasaSmart, fără alte date sau aplicații. Folosește o cheie separată `Sending access` pentru resetarea parolei (`RESEND_API_KEY`) și limiteaz-o la domeniul expeditorului.

Ghiduri oficiale: [Resend Receiving](https://resend.com/features/inbound), [Resend DNS pentru Cloudflare](https://resend.com/docs/guides/dns/cloudflare), [permisiunile cheilor Resend](https://resend.com/docs/dashboard/api-keys/permissions), [variabilele de mediu Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables).

Nu introduce cheile în browser, în codul public sau în chat. Dacă domeniul Resend de test este folosit doar pentru a verifica webhook-ul, tratează-l ca mediu de test și nu-l folosi ca adresă permanentă a familiei.

Nu configura mediul Preview cu baza de date de producție. Testul inițial trebuie făcut într-un mediu cu bază izolată și un e-mail de test.

## Configurarea fiecărui furnizor

1. În CasaSmart, deschide Utilități și creează câte o adresă pentru fiecare furnizor și loc de consum.
2. Activează factura electronică în contul furnizorului și păstrează adresa ta obișnuită de e-mail ca adresă principală.
3. Creează în serviciul tău de e-mail o regulă de redirecționare doar pentru mesajele cu facturi de la furnizorul respectiv către adresa CasaSmart. Nu redirecționa toată corespondența personală.
   - În Gmail, adaugă mai întâi adresa CasaSmart ca adresă de redirecționare. Gmail trimite un link de confirmare la acea adresă. Deschide în Resend pagina **Emails → Receiving**, găsește mesajul de confirmare și deschide linkul. După verificare, creează un filtru Gmail pentru expeditorul sau subiectul facturii și alege **Forward it** către adresa CasaSmart. Gmail cere verificarea adresei înainte să permită redirecționarea. CasaSmart nu afișează mesajele de confirmare.
   - În alți clienți de e-mail, urmează verificarea cerută de furnizorul de e-mail și configurează o regulă limitată la facturi.
4. Dacă furnizorul permite explicit un destinatar suplimentar și confirmarea acestuia poate fi terminată în portal, poți folosi direct adresa CasaSmart. CasaSmart nu afișează mesajele de verificare și nu trebuie să primească parola contului de client.
5. La prima factură, verifică suma, scadența și perioada cu PDF-ul original, apoi confirmă importul în CasaSmart.

Furnizorii trebuie să permită sau să accepte livrarea facturii la adresa dedicată. CasaSmart recomandă redirecționarea selectivă din căsuța personală, ca să nu se piardă mesajele de confirmare ale furnizorului. Pașii confirmați din paginile oficiale sunt:

- PPC: myPPC → Contul meu → Factura electronică → selectează „EMAIL” pentru locul de consum și salvează. Pagina descrie activarea prin e-mail, dar nu confirmă un destinatar secundar.
- E.ON: activează factura electronică în Myline. Pagina E.ON confirmă primirea prin e-mail și faptul că factura poate fi trimisă mai departe din mesajul primit.
- ENGIE: MyENGIE → Contracte și locuri de consum → alege locul → activează factura pe e-mail și validează adresa. Este disponibil și formularul oficial de activare.

CasaSmart nu poate citi codurile de verificare trimise către adresa sa de recepție. Dacă un furnizor permite doar înlocuirea adresei principale sau cere o confirmare care nu poate fi completată în portal, păstrează e-mailul personal și configurează redirecționarea selectivă în propria căsuță.

- Telekom România Mobile: activează factura electronică e-Bill în MyAccount; Telekom transmite factura sau notificarea prin e-mail. CasaSmart poate primi copia prin redirecționare selectivă. [Telekom – factura electronică](https://mobile.telekom.ro/factura-electronica/)
- e-bloc.ro: platforma gestionează situația întreținerii pentru asociații. CasaSmart poate prelua prin e-mail o factură/listă primită de utilizator și redirecționată; conectarea directă la contul e-bloc nu este implementată. [e-bloc.ro](https://www.e-bloc.ro/)

- [PPC – activarea facturii electronice](https://www.ppcenergy.ro/servicii-digitale/activare-factura-electronica/)
- [E.ON – informații Myline și factură electronică](https://www.eon.ro/info-myline)
- [ENGIE – activarea și primirea facturii pe e-mail](https://www.engie.ro/engieexplica-cum-pot-vedea-cea-mai-recente-factura-engie-online/)
- [ENGIE – întrebări frecvente și activarea facturii prin e-mail](https://www.engie.ro/intrebari-frecvente/)
- [Resend – recepția e-mailurilor și webhook-uri](https://resend.com/features/inbound)
- [Gmail – redirecționare automată și confirmarea adresei](https://support.google.com/mail/answer/10957)

## Limite și extinderi

- Adresele unice sunt create pentru PPC, E.ON, ENGIE, Electrica Furnizare, Hidroelectrica, Apa Nova, Digi, Orange, Vodafone, Telekom și e-bloc.ro.
- Conectarea directă cu un cont de client prin OAuth/API necesită o interfață oficială și acces acordat de furnizor. CasaSmart nu cere și nu stochează parolele conturilor de la furnizori și nu automatizează navigarea pe portalurile lor.
- Dacă un furnizor nu livrează factura prin e-mail, utilizatorul o poate importa manual. Integrarea directă cu portalul acelui furnizor rămâne o etapă separată, care cere acord și documentație tehnică oficială.
- Primirea prin Resend nu înseamnă plată. Plata este o operațiune separată și trebuie confirmată de un procesator autorizat înainte de a marca factura achitată.
