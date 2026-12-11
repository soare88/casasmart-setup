# Sursa de prețuri pe punct de vânzare

## Sursa publică identificată

Monitorul Prețurilor este o platformă a Consiliului Concurenței pentru compararea produselor alimentare la rețele participante. Pagina Retail oferă alegerea localității sau căutare în jurul unei locații și sortare după distanță/preț:

- Platformă: https://monitorulpreturilor.info/Home/Retail
- Parteneri înscriși: https://monitorulpreturilor.info/Home/Participanti
- Descriere și precizarea caracterului informativ al prețurilor: https://monitorulpreturilor.info/Home/

Platforma precizează că prețurile sunt cele raportate la data afișată, pot diferi de cele de la raft/casă și oferta depinde de stoc. CasaSmart trebuie să afișeze sursa și data fiecărei observații dacă primește un flux autorizat.

## Starea integrării

Nu am găsit documentație publică pentru un API de consumator sau termeni expliciți care să autorizeze preluarea automată de către o aplicație terță. Pagina oficială invită organizații să se înscrie ca participanți și indică contactarea Consiliului Concurenței. Nu folosim endpointuri interne nedocumentate și nu pretindem că legătura manuală este o integrare în CasaSmart.

După obținerea accesului oficial, un adapter server-side poate căuta produsul după cod de bare, selecta sucursalele din jurul adresei salvate, ordona după preț și păstra pentru fiecare rezultat magazinul, prețul raportat, distanța și data actualizării.

## Interimar

După identificarea produsului, CasaSmart oferă un link spre pagina Retail a Monitorului Prețurilor. Utilizatorul alege localitatea/raza și caută manual produsul pe platforma oficială. Acest pas nu transmite adresa de acasă din CasaSmart și nu este afișat ca rezultat automat.
