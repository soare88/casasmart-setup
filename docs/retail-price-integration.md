# Sursa de prețuri pe punct de vânzare

## Sursa publică identificată

Monitorul Prețurilor este o platformă a Consiliului Concurenței pentru compararea produselor alimentare la rețele participante. Pagina Retail oferă alegerea localității sau căutare în jurul unei locații și sortare după distanță/preț:

- Platformă: https://monitorulpreturilor.info/Home/Retail
- Parteneri înscriși: https://monitorulpreturilor.info/Home/Participanti
- Descriere și precizarea caracterului informativ al prețurilor: https://monitorulpreturilor.info/Home/

Platforma precizează că prețurile sunt cele raportate la data afișată, pot diferi de cele de la raft/casă și oferta depinde de stoc. CasaSmart trebuie să afișeze sursa și data fiecărei observații dacă primește un flux autorizat.

## Ce confirmă Auchan despre sucursală

Termenii oficiali Auchan pentru Scan&Go descriu un flux legat de magazinul ales: clientul se autentifică în MyClub, selectează magazinul (sau folosește localizarea/QR-ul magazinului), apoi scanează codul de bare ori caută produsele fără cod de bare și vede totalul/coșul actualizat în timpul cumpărăturilor.

Sursa: https://www.auchan.ro/termeni-si-conditii

Acest flux confirmă că prețul și promoțiile prezentate clientului sunt asociate contextului magazinului ales. Nu confirmă însă existența unui API public sau dreptul unei aplicații terțe de a interoga automat prețurile pe sucursală. CasaSmart nu trebuie să copieze endpointuri interne ale aplicației Auchan sau să prezinte prețul unui lanț ca preț confirmat la o anumită sucursală.

Pentru o integrare autorizată, solicităm documentație/contract pentru un flux care să ofere cel puțin: cod EAN/GTIN, identificator și adresă de sucursală, preț curent, promoție și perioada ei, disponibilitate dacă este oferită, momentul ultimei actualizări și regulile de utilizare/cache. Rezultatele trebuie marcate cu sursa și timpul verificării, iar sucursalele cu preț neverificat trebuie excluse.

## Starea integrării

Nu am găsit documentație publică pentru un API de consumator sau termeni expliciți care să autorizeze preluarea automată de către o aplicație terță. Pagina oficială invită organizații să se înscrie ca participanți și indică contactarea Consiliului Concurenței. Nu folosim endpointuri interne nedocumentate și nu pretindem că legătura manuală este o integrare în CasaSmart.

După obținerea accesului oficial, un adapter server-side poate căuta produsul după cod de bare, selecta sucursalele din jurul adresei salvate, ordona după preț și păstra pentru fiecare rezultat magazinul, prețul raportat, distanța și data actualizării.

## Interimar

După identificarea produsului, CasaSmart oferă un link spre pagina Retail a Monitorului Prețurilor. Utilizatorul alege localitatea/raza și caută manual produsul pe platforma oficială. Acest pas nu transmite adresa de acasă din CasaSmart și nu este afișat ca rezultat automat.
