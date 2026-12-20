# Gestionarea facturilor de utilități

În CasaSmart, deschide **Facturi** și autentifică-te. Facturile sunt vizibile membrilor gospodăriei selectate.

## Adăugare și corectare

Completează furnizorul, tipul utilității, suma în lei, luna și scadența. Referința este opțională și apare când cheia de criptare este configurată. Referința este introdusă manual și rămâne nevalidată la furnizor.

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
