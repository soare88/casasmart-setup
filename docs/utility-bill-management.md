# Gestionarea facturilor de utilități

În CasaSmart, deschide **Facturi** și autentifică-te. Facturile sunt vizibile membrilor gospodăriei selectate.

## Adăugare și corectare

Completează furnizorul, tipul utilității, suma în lei, luna și scadența. Referința este opțională și apare când cheia de criptare este configurată. Referința este introdusă manual și rămâne nevalidată la furnizor.

## Completare din PDF sau text

În formularul unei facturi noi, deschide **Completează din PDF, fotografie sau text**. Alege un PDF de maximum 10 MB și 20 de pagini, o fotografie JPG, PNG sau WebP de maximum 10 MB ori lipește textul copiat din document. Pentru un PDF scanat fără text, apasă **Citește PDF-ul scanat**. OCR-ul acceptă maximum 3 pagini. Sunt recunoscute câmpuri etichetate explicit, precum „Furnizor”, „Total de plată”, „Scadență” și „Luna facturii”. Datele în format ISO sau zi.lună.an și sumele în lei cu zecimale românești sunt acceptate. Câmpurile ambigue sau în formate necunoscute trebuie completate manual.

Verifică previzualizarea, apoi apasă **Completează formularul**. Câmpurile identificate le înlocuiesc pe cele corespunzătoare din formular. Salvează factura numai după verificarea datelor. PDF-ul, fotografia și textul integral sunt procesate în browser și nu sunt trimise serverului; formularul salvează doar câmpurile confirmate. Referința este disponibilă când criptarea este configurată. OCR-ul descarcă motorul și modelul românesc de pe domeniul aplicației la prima utilizare. PDF-urile protejate cu parolă necesită o copie neprotejată. OCR-ul poate greși și factura nu este verificată la furnizor. Datele extrase nu autorizează o plată.

La build și la pornirea mediului de dezvoltare, scriptul `scripts/prepare-ocr-assets.mjs` copiază resursele OCR din dependențele instalate în `public/ocr`. Directorul este generat și nu se comite în Git.

Motorul folosit este [Tesseract.js](https://github.com/naptha/tesseract.js), cu modelul de limbă [ron](https://www.npmjs.com/package/@tesseract.js-data/ron). Pe telefoanele cu memorie redusă citirea poate dura mai mult. Poți anula operațiunea și completa manual.

Sursa pentru câmpurile uzuale ale facturii de energie este [ANRE](https://anre.ro/consumatori/energie-electrica/ce-contine-factura-energie-ee/). Formatele diferă între furnizori.

Pentru o factură neachitată, fără istoric de plată, apasă **Editează factura**, apoi salvează modificările. Schimbarea furnizorului elimină referința existentă. Introdu noua referință după salvare dacă intenționezi să folosești plata online. Facturile achitate sau cu istoric de plată sunt păstrate pentru evidență.

## Import automat prin e-mail

În **Utilități → Operatorii tăi**, selectează furnizorul și creează adresa de primire pentru locul de consum. Configurează în căsuța ta o regulă care redirecționează numai mesajele relevante către acea adresă. CasaSmart nu primește parola contului tău de e-mail sau a portalului furnizorului. Mesajele sunt prelucrate numai după configurarea Resend din aplicație; valorile extrase ajung într-o ciornă pe care trebuie s-o verifici și s-o confirmi. Importul nu inițiază plata.

Disponibilitatea diferă în funcție de furnizor:

- **Vodafone:** Vodafone descrie factura electronică ca PDF atașat mesajului de facturare. Activează factura electronică și redirecționează mesajul cu PDF-ul. Verifică manual suma, perioada și scadența extrase.
- **Telekom:** activează e-Bill din MyAccount și introdu adresa de e-mail. Telekom trimite notificarea emiterii prin e-mail, iar factura se poate vedea și descărca din MyAccount. Dacă mesajul redirecționat nu conține suma și scadența, descarcă factura și folosește importul manual din PDF.
- **e-bloc.ro:** portalul afișează întreținerea și documentele scanate și oferă informări prin e-mail. Nu am confirmat un API public sau că fiecare informare include factura în PDF. Încearcă redirecționarea doar dacă primești un mesaj cu date utilizabile; altfel descarcă documentul din portal și importă-l manual.

Surse: [Vodafone – prevenire fraudă și e-mailul cu factura PDF](https://www.vodafone.ro/frauda), [Telekom – factura electronică](https://mobile.telekom.ro/factura-electronica/), [Telekom – e-Bill și descărcarea facturilor](https://mobile.telekom.ro/asistenta/facturi-plati/activare-factura-electronica/), [e-bloc.ro – funcțiile portalului](https://www.e-bloc.ro/).

## Calendar

Apasă **Adaugă scadența în calendar** pentru a descărca un fișier .ics. Fișierul include furnizorul, suma, data și două alerte propuse, cu două zile înainte și în ziua scadenței la ora 09:00. Aplicația de calendar decide dacă păstrează alertele.

Importul este manual. Modificările ulterioare în CasaSmart nu actualizează automat calendarul. Fișierul conține date despre factură, așa că verifică în ce calendar îl imporți.

## Plată și confirmare

Dacă integrarea SmartPay este configurată și factura are referință, poate apărea opțiunea de plată. Verifică furnizorul și suma înainte de a continua. Pentru o plată în curs, folosește **Verifică starea plății**. Dacă rezultatul rămâne incert, evită o nouă plată și verifică la furnizor.

Integrarea este dezactivată implicit. Configurarea, limitele și procedura de reconciliere sunt descrise în [documentația SmartPay](utility-payment-integration.md).

## Transfer bancar manual

Pentru o factură neachitată fără plată online activă, deschide **Date pentru transfer bancar**. Copiază suma și referința în aplicația băncii. Introdu IBAN-ul din factura originală pentru verificarea formatului și a sumei de control. Verifică titularul în aplicația băncii înainte de autorizare. IBAN-ul introdus în acest ecran nu este salvat.

Transferul se efectuează în aplicația băncii. CasaSmart nu primește confirmarea lui. După verificarea în bancă, marchează factura ca achitată. Dacă accesul la clipboard este blocat, selectează și copiază câmpurile manual.
