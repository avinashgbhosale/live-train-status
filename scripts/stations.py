"""Writes frontend/src/stations.json, the station locations used to find stations nearby.

Run it again to pick up new stations: python scripts/stations.py
"""

import json
import re
from pathlib import Path

import httpx

OUTPUT = Path(__file__).parents[1] / "frontend" / "src" / "stations.json"
USER_AGENT = "live-train-status (https://github.com/avinashgbhosale/live-train-status)"
# P5696 is the Indian station code, P625 the location and P3999 the closing date.
QUERY = """
SELECT ?name ?code ?place WHERE {
  ?station wdt:P5696 ?code; wdt:P625 ?place; rdfs:label ?name.
  FILTER(LANG(?name) = "en")
  FILTER NOT EXISTS { ?station wdt:P3999 ?closed }
}
"""
NOT_FOR_PASSENGERS = re.compile(r"\b(cabin|yard|goods|marshaling|marshalling)\b", re.IGNORECASE)
SUFFIX = re.compile(r"\s+railway station$", re.IGNORECASE)
# Wikidata still has the old code of these.
NEW_CODES = {"JHS": "VGLJ", "GR": "KLBG", "UMD": "DRSV", "HBD": "NDPM"}
# Not in Wikidata. The locations are from the timetables of trains that stop there.
MISSING = {
    "MSKT": ("MC Sunil Kathua", 32.3981, 75.5507),
    "NITR": ("NSC Bose Itwari", 21.1576, 79.1199),
    "SMVJ": ("Shri Mahaveerji", 26.684, 76.9676),
}


def main() -> None:
    reply = httpx.get(
        "https://query.wikidata.org/sparql",
        params={"query": QUERY, "format": "json"},
        headers={"User-Agent": USER_AGENT},
        timeout=90,
    )
    stations = dict(MISSING)
    for row in reply.raise_for_status().json()["results"]["bindings"]:
        name = SUFFIX.sub("", row["name"]["value"]).strip()
        code = row["code"]["value"].strip().upper()
        lng, lat = (float(part) for part in row["place"]["value"][len("Point(") : -1].split())
        in_india = 6 <= lat <= 38 and 68 <= lng <= 98
        if in_india and re.fullmatch("[A-Z]{1,5}", code) and not NOT_FOR_PASSENGERS.search(name):
            stations[NEW_CODES.get(code, code)] = (name, round(lat, 4), round(lng, 4))
    rows = [json.dumps([code, *stations[code]], ensure_ascii=False) for code in sorted(stations)]
    OUTPUT.write_text("[\n" + ",\n".join(rows) + "\n]\n", encoding="utf-8")
    print(f"{len(rows)} stations")


if __name__ == "__main__":
    main()
