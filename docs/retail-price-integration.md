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


## Candidat pentru prețuri cu dovadă pe sucursală: Open Prices

Open Prices (proiect Open Food Facts) are un model public în care o observație de preț este legată de produs, dovadă și locație. Dovada poate proveni dintr-o fotografie de etichetă de raft sau dintr-un bon; locația fizică este legată de identificatori OpenStreetMap. API-ul de producție este documentat la https://prices.openfoodfacts.org/api/docs, iar pre-producția la https://prices.openfoodfacts.net/api/docs. Unele endpointuri necesită token Bearer. Datele publice sunt disponibile și ca exporturi zilnice JSONL; reutilizarea cere atribuirea sursei și respectarea ODbL.

Această sursă poate susține un rezultat strict pe sucursală numai dacă adaptorul CasaSmart verifică toate condițiile următoare înainte de afișare:

- codul produsului din preț este identic cu EAN/GTIN scanat;
- dovada asociată este de tip `PRICE_TAG` sau `RECEIPT`;
- locația este o sucursală fizică OpenStreetMap din România, cu identificator și adresă utilizabile;
- data observației și moneda sunt prezente, iar data se încadrează în limita de vechime stabilită;
- observațiile duplicate sunt excluse prin `duplicate_of__isnull=true`;
- interfața arată magazinul, sucursala, prețul, data observației și legătura către dovadă, explicând că prețul a fost observat la acea dată și nu este o ofertă oficială garantată de retailer.

Open Prices este o contribuție comunitară, nu un flux oficial al retailerilor. O fotografie documentează prețul la momentul și locația trimiterii; nu demonstrează că prețul este încă valabil acum sau că sucursala are produsul în stoc. API-ul public de prețuri nu expune starea unui flag de moderare, iar endpointul `/api/v1/flags` este rezervat moderatorilor. CasaSmart nu poate exclude automat prețurile semnalate doar din răspunsul public; dacă lipsa unui flag deschis este criteriu obligatoriu, integrarea nu poate prezenta rezultatele ca verificate până când Open Prices nu oferă un câmp public pentru această stare sau acces autorizat la datele de moderare. CasaSmart trebuie să impună o limită de vechime configurabilă și să nu numească „actual” un preț în afara ei. La verificarea din 14 decembrie 2026, pagina publică de țări Open Prices indica 341 de prețuri în 32 de locații pentru România; cifrele se pot schimba și trebuie reverificate înainte de lansare. Acest nivel de acoperire nu permite promisiunea a cinci rezultate apropiate pentru fiecare adresă. Nici API-ul, nici exportul public nu garantează cinci sucursale apropiate în România. Dacă rămân mai puțin de cinci rezultate eligibile, aplicația afișează doar acele rezultate; dacă nu există niciunul, comunică limpede că nu are prețuri verificate disponibile. Nu completează lista cu prețuri la nivel de lanț sau estimări.

Înainte de integrarea runtime trebuie reverificate acoperirea efectivă pentru România și condițiile API/licență. Endpointul public GET pentru prețuri acceptă filtrele exacte product_code, location__osm_address_country_code, proof__type, duplicate_of__isnull, date__gte și parametrii de proximitate lat, lon, radius_km. Cererile pentru PRICE_TAG și RECEIPT pot fi făcute separat, apoi reunite și deduplicate după sucursală. Parametrii și filtrele sunt definiți în [filtrele API de prețuri](https://github.com/openfoodfacts/open-prices/blob/main/open_prices/api/prices/filters.py); endpointul GET este public în [view-ul API](https://github.com/openfoodfacts/open-prices/blob/main/open_prices/api/prices/views.py). Interogarea trebuie făcută server-side, după codul de bare și zona sucursalelor apropiate de adresa salvată. CasaSmart nu trimite adresa de acasă către Open Prices; trimite coordonatele aproximative ale zonei doar dacă endpointul ales are nevoie de filtrare geografică. Cheile de API, dacă sunt necesare pentru endpointul folosit, se păstrează în variabile server-side și nu ajung în browser.

Documentație: [API și medii](https://openfoodfacts.github.io/open-prices/guides/API/), [modelul de date](https://openfoodfacts.github.io/open-prices/topics/core/), [validarea și calitatea datelor](https://openfoodfacts.github.io/open-prices/topics/data-quality/), [accesul la exporturi și licență](https://github.com/openfoodfacts/open-prices/blob/main/docs/guides/data.md). Surse pentru filtrele și expunerea flagurilor: [filtrele de preț](https://github.com/openfoodfacts/open-prices/blob/main/open_prices/api/prices/filters.py), [serializerul public de preț](https://github.com/openfoodfacts/open-prices/blob/main/open_prices/api/prices/serializers.py), [permisiunile endpointului flags](https://github.com/openfoodfacts/open-prices/blob/main/open_prices/api/moderation/views.py).


## Adresa salvată și geocodarea

Adresa de acasă este informație sensibilă. Păstreaz-o doar în spațiul privat al gospodăriei și nu o trimite către Open Prices; folosește doar coordonate aproximative când sunt necesare pentru căutarea sucursalelor. Înainte de a trimite adresa către un geocoder terț, aplicația trebuie să explice furnizorul și scopul și să obțină acordul utilizatorului. Cheia geocoderului rămâne server-side, dacă API-ul permite acest mod.

Nu integra endpointul public nominatim.openstreetmap.org ca serviciu generic de geocodare pentru CasaSmart. Politica oficială Nominatim interzice explicit generarea și oferirea unei astfel de integrări de către platforme de tip vibe-coding și cere să nu fie trimise date personale/confidențiale către serviciile OSMF. Alege un geocoder comercial cu termeni compatibili sau găzduiește propriul serviciu; reverifică termenii și limitele înainte de lansare: https://operations.osmfoundation.org/policies/nominatim/.
