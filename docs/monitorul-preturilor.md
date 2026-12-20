# Monitorul Prețurilor — etapă de validare CasaSmart

Sursa: https://monitorulpreturilor.info/ ; documentație tehnică independentă: https://github.com/gov2-ro/monitorulpreturilor (nu este API oficial documentat).

## Diagnostic manual (Python 3, fără dependențe)
```sh
python3 scripts/probe-monitorul-preturilor.py --self-test
python3 scripts/probe-monitorul-preturilor.py --live --query ulei
# După alegerea ID-ului exact din catalog:
python3 scripts/probe-monitorul-preturilor.py --live --query ulei --product-id ID_NUMERIC
```
Coordonatele implicite reprezintă centrul Bucureștiului; opțional --lat și --lon. Testul live efectuează 2–3 cereri GET, fără scrieri la sursă, fără retry automat sau colectare în masă. TLS rămâne verificat. Nu se rulează automat și nu expune un endpoint public.

## Criterii de validare
- HTTP și XML valide; rețele și catalog corect interpretate.
- Ofertele aparțin exact ID-ului selectat; preț strict pozitiv și dată prezentă.
- Verificare manuală a unității, promoției, datei și corespondenței produselor; disponibilitatea nu este garantată.
- Documentarea erorilor, limitelor de acces, actualizării și drepturilor de reutilizare cu administratorul sursei.

## Înainte de lansare
Solicităm confirmarea scrisă a condițiilor de reutilizare, inclusiv afișare comercială, atribuire, stocare, istoric și rate limits. Nu activăm colectare periodică ori afișare publică înainte de clarificare. După validare: adaptor server-side, normalizare unități, comparare produse identice, cache, marcarea sursei/datei și calcul de coș; folosim schema de date existentă a CasaSmart, fără a introduce o a doua bază inutil.
