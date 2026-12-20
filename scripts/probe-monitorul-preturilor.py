#!/usr/bin/env python3
"""Small, opt-in read-only probe; not a production integration."""
import argparse
import json
import math
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from decimal import Decimal, InvalidOperation

BASE = "https://monitorulpreturilor.info/pmonsvc/Retail/"
NS = {"m": "http://schemas.datacontract.org/2004/07/pmonsvc.Models.Protos"}
MAX_BYTES = 5_000_000

def field(node, path):
    return (node.findtext(path, default="", namespaces=NS) or "").strip()

def fetch(endpoint, params=None):
    url = BASE + endpoint
    if params:
        url += "?" + urllib.parse.urlencode(params, safe=",")
    request = urllib.request.Request(url, headers={"Accept": "application/xml", "User-Agent": "CasaSmart-research-probe/0.1"})
    with urllib.request.urlopen(request, timeout=20) as response:
        payload = response.read(MAX_BYTES + 1)
    if len(payload) > MAX_BYTES:
        raise ValueError("Response exceeds probe size limit")
    if b"<!DOCTYPE" in payload.upper() or b"<!ENTITY" in payload.upper():
        raise ValueError("Unexpected XML declaration")
    return ET.fromstring(payload)

def products(root):
    return [{"id": field(p, "m:Id"), "name": field(p, "m:Name")}
            for p in root.findall(".//m:CatalogProduct", NS)
            if field(p, "m:Id").isdigit() and field(p, "m:Name")]

def offers(root, ids):
    result = []
    for store in root.findall(".//m:RetailStore", NS):
        for p in store.findall(".//m:Product", NS):
            pid = field(p, "m:Catprod/m:Id")
            date = field(p, "m:Pricedate")
            try:
                price = Decimal(field(p, "m:Price"))
            except InvalidOperation:
                continue
            if pid not in ids or not date or not price.is_finite() or price <= 0:
                continue
            result.append({"product_id": pid, "store_id": field(store, "m:Id"),
                "store": field(store, "m:Name"), "address": field(store, "m:Addr/m:Addrstring"),
                "price_ron": str(price), "price_date_raw": date, "unit": field(p, "m:Unit"),
                "brand": field(p, "m:Brand"), "promo_raw": field(p, "m:Promo")})
    return sorted(result, key=lambda x: (x["product_id"], Decimal(x["price_ron"])))

def self_test():
    sample = ET.fromstring('<root xmlns="' + NS["m"] + '"><CatalogProduct><Id>123</Id><Name>Ulei 1 L</Name></CatalogProduct><RetailStore><Id>1</Id><Name>Test</Name><Product><Catprod><Id>123</Id></Catprod><Price>9.99</Price><Pricedate>01.12.2026</Pricedate></Product><Product><Catprod><Id>123</Id></Catprod><Price>0</Price><Pricedate>01.12.2026</Pricedate></Product></RetailStore></root>')
    assert products(sample) == [{"id": "123", "name": "Ulei 1 L"}]
    assert len(offers(sample, {"123"})) == 1
    assert offers(sample, {"123"})[0]["price_ron"] == "9.99"
    assert not offers(sample, {"456"})
    print("Offline self-test passed (synthetic XML; not live data).")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--live", action="store_true", help="Explicitly allow a small number of public GET requests")
    parser.add_argument("--query", default="ulei")
    parser.add_argument("--lat", type=float, default=44.4268)
    parser.add_argument("--lon", type=float, default=26.1025)
    parser.add_argument("--product-id", help="Optional exact catalog ID selected from a previous search")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    if not args.live:
        if not args.self_test:
            parser.error("Choose --self-test or --live")
        return
    if not (2 <= len(args.query.strip()) <= 80 and math.isfinite(args.lat) and math.isfinite(args.lon) and -90 <= args.lat <= 90 and -180 <= args.lon <= 180):
        parser.error("Invalid query or coordinates")
    networks = fetch("GetRetailNetworks")
    chains = [{"id": field(n, "m:Id"), "name": field(n, "m:Name")} for n in networks.findall(".//m:RetailNetwork", NS)]
    catalog = products(fetch("GetCatalogProductsByNameNetwork", {"prodname": args.query.strip()}))
    output = {"source": BASE, "networks": chains, "catalog_count": len(catalog), "catalog_sample": catalog[:20]}
    if not chains:
        raise ValueError("No retail networks parsed; upstream schema or availability may have changed")
    if args.product_id:
        if args.product_id not in {p["id"] for p in catalog}:
            parser.error("Select an exact product ID from the search results")
        root = fetch("GetStoresForProductsByLatLon", {"lat": args.lat, "lon": args.lon, "buffer": 3000, "csvprodids": args.product_id, "OrderBy": "price"})
        output["offers"] = offers(root, {args.product_id})[:50]
    print(json.dumps(output, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, ET.ParseError) as exc:
        print("Probe failed: " + str(exc), file=sys.stderr)
        sys.exit(1)
