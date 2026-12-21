# Gestionarea facturilor de utilități

În CasaSmart, deschide **Facturi** și autentifică-te. Facturile sunt vizibile membrilor gospodăriei selectate.

## Adăugare și corectare

Completează furnizorul, tipul utilității, suma în lei, luna și scadența. Referința este opțională și apare când cheia de criptare este configurată. Referința este introdusă manual și rămâne nevalidată la furnizor.

## Completare din PDF sau text

În formularul unei facturi noi, deschide **Completează din factura PDF sau din text**. Alege un PDF de maximum 10 MB și 20 de pagini sau lipește textul copiat din document. Sunt recunoscute câmpuri etichetate explicit, precum „Furnizor”, „Total de plată”, „Scadență” și „Luna facturii”. Datele în format ISO sau zi.lună.an și sumele în lei cu zecimale românești sunt acceptate. Câmpurile ambigue sau în formate necunoscute trebuie completate manual.

Verifică previzualizarea, apoi apasă **Completează formularul**. Câmpurile identificate le înlocuiesc pe cele corespunzătoare din formular. Salvează factura numai după verificarea datelor. PDF-ul și textul integral sunt procesate în browser și nu sunt trimise serverului; formularul salvează doar câmpurile confirmate. Referința este disponibilă când criptarea este configurată. PDF-urile scanate fără text selectabil și cele protejate cu parolă nu pot fi extrase. Nu se face OCR și nu se verifică factura la furnizor. Datele extrase nu autorizează o plată.

Sursa pentru câmpurile uzuale ale facturii de energie este [ANRE](https://anre.ro/consumatori/energie-electrica/ce-contine-factura-energie-ee/). Formatele diferă între furnizori.

Pentru o factură neachitată, fără istoric de plată, apasă **Editează factura**, apoi salvează modificările. Schimbarea furnizorului elimină referința existentă. Introdu noua referință după salvare dacă intenționezi să folosești plata online. Facturile achitate sau cu istoric de plată sunt păstrate pentru evidență.

## Calendar

Apasă **Adaugă scadența în calendar** pentru a descărca un fișier .ics. Fișierul include furnizorul, suma, data și două alerte propuse, cu două zile înainte și în ziua scadenței la ora 09:00. Aplicația de calendar decide dacă păstrează alertele.

Importul este manual. Modificările ulterioare în CasaSmart nu actualizează automat calendarul. Fișierul conține date despre factură, așa că verifică în ce calendar îl imporți.

## Plată și confirmare

Dacă integrarea SmartPay este configurată și factura are referință, poate apărea opțiunea de plată. Verifică furnizorul și suma înainte de a continua. Pentru o plată în curs, folosește **Verifică starea plății**. Dacă rezultatul rămâne incert, evită o nouă plată și verifică la furnizor.

Integrarea este dezactivată implicit. Configurarea, limitele și procedura de reconciliere sunt descrise în [documentația SmartPay](utility-payment-integration.md).

## Transfer bancar manual

Pentru o factură neachitată fără plată online activă, deschide **Date pentru transfer bancar**. Copiază suma și referința în aplicația băncii. Introdu IBAN-ul din factura originală pentru verificarea formatului și a sumei de control. Verifică titularul în aplicația băncii înainte de autorizare. IBAN-ul introdus în acest ecran nu este salvat.

Transferul se efectuează în aplicația băncii. CasaSmart nu primește confirmarea lui. După verificarea în bancă, marchează factura ca achitată. Dacă accesul la clipboard este blocat, selectează și copiază câmpurile manual.
