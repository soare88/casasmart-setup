# Oferte și reduceri

Pagina Oferte folosește recomandările de produse CasaSmart și acceptă un flux JSON configurat de administrator prin `CASASMART_OFFERS_FEED_URL`. Fără acest flux, aplicația arată o stare goală. Nu include prețuri demonstrative și nu inventează procente.

## Condiții pentru afișare

O ofertă apare numai când sursa trimite sucursala exactă ca verificată, prețul vechi și cel actual, perioada promoției, ora observării din ziua curentă și o adresă HTTPS către sursă. CasaSmart calculează procentul din cele două prețuri și elimină datele expirate, viitoare, vechi, invalide sau cu reducere neverosimilă peste 95%. Lista „Top reduceri de astăzi” ordonează ofertele eligibile după procent.

Acest filtru nu certifică furnizorul. Înainte de conectarea unui flux, trebuie verificat că furnizorul are dreptul să redistribuie datele, că sucursalele și prețurile sunt confirmate și că metoda de actualizare respectă termenii sursei. Prețurile Monitorului Prețurilor sunt prezentate de acesta ca informative, pot varia și nu constituie oferte de vânzare. Nu folosim automat un endpoint neoficial ca sursă de date.

## Formatul fluxului

Adresa trebuie să fie HTTPS și să returneze JSON sub 1 MB. Datele trebuie publicate de un furnizor autorizat. `branchVerified` trebuie să fie `true` numai după confirmarea prețului la sucursala respectivă.

```json
{
  "updatedAt": "2026-12-22T10:00:00+02:00",
  "offers": [
    {
      "id": "offer-123",
      "name": "Bere blondă",
      "brand": "Skol",
      "quantity": "0,5 l",
      "store": "Magazin",
      "branch": "Magazin Iași Centru",
      "branchVerified": true,
      "oldPrice": 10,
      "currentPrice": 4,
      "validFrom": "2026-12-22T00:00:00+02:00",
      "validUntil": "2026-12-24T23:59:00+02:00",
      "observedAt": "2026-12-22T10:00:00+02:00",
      "sourceUrl": "https://magazin.example/oferta/123"
    }
  ]
}
```

În Vercel, variabila se adaugă în setările proiectului pentru mediul Preview înainte de a testa. Apoi se redeployează Preview. Nu adăuga cheia sau URL-ul cu token în Git. Până când există un furnizor și permisiunea corespunzătoare, rămâne neconfigurată. Prețurile Monitorului Prețurilor sunt informative și pot varia între momentul consultării și cumpărare.
