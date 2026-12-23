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
3. În Vercel, deschide proiectul CasaSmart → Settings → Environment Variables. Adaugă `INVOICE_INBOUND_DOMAIN` ca valoare de configurare și `RESEND_INBOUND_API_KEY` și `INVOICE_INBOUND_WEBHOOK_SECRET` ca secrete. Nu folosi prefixul `NEXT_PUBLIC_`.
4. Aplică variabilele în Production numai când domeniul de recepție și webhook-ul sunt gata. Aplică-le în Preview doar după ce mediul Preview folosește o bază de date izolată de producție. Dacă se modifică variabilele, pornește un deployment nou, deoarece deploymenturile existente nu preiau retroactiv valorile noi.
5. După redeploy, deschide Utilități cu un cont autentificat și verifică dacă inboxul indică faptul că este configurat. Adaugă furnizorul și locul de consum pentru a obține adresa privată. Trimite un e-mail de probă cu un PDF, verifică valorile din ciorna „De verificat”, apoi confirmă manual factura.

`RESEND_INBOUND_API_KEY` trebuie să poată citi mesajele și atașamentele primite. Resend documentează cheia `Full access` pentru endpointurile care nu sunt doar de trimitere. Păstrează acest secret într-un cont/team Resend dedicat CasaSmart, fără alte date sau aplicații. Folosește o cheie separată cu drept de trimitere pentru resetarea parolei (`RESEND_API_KEY`) și limiteaz-o la domeniul expeditorului dacă Resend permite asta pentru cheia aleasă.

Ghiduri oficiale: [Resend Receiving](https://resend.com/features/inbound), [Resend DNS pentru Cloudflare](https://resend.com/docs/guides/dns/cloudflare), [permisiunile cheilor Resend](https://resend.com/docs/dashboard/api-keys/permissions), [variabilele de mediu Vercel](https://vercel.com/docs/environment-variables/managing-environment-variables).

Nu introduce cheile în browser, în codul public sau în chat. Dacă domeniul Resend de test este folosit doar pentru a verifica webhook-ul, tratează-l ca mediu de test și nu-l folosi ca adresă permanentă a familiei.

Nu configura mediul Preview cu baza de date de producție. Testul inițial trebuie făcut într-un mediu cu bază izolată și un e-mail de test.

## Configurarea fiecărui furnizor

1. În CasaSmart, deschide Utilități și creează câte o adresă pentru fiecare furnizor și loc de consum.
2. Activează factura electronică în contul furniz