"""Writes app/districts.json: the state, stations and outline of each district with a station.

Needs shapely, and scripts/stations.py to have run. Run it again when the boundaries are updated:
python scripts/districts.py

Districts: geoBoundaries, from Pathways Data (ODbL 1.0).
The file made here is under the same licence.
States: geoBoundaries, from DataMeet (CC BY 2.5 IN).
"""

import json
import re
from pathlib import Path
from typing import Any

import httpx
from shapely import STRtree
from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

ROOT = Path(__file__).parents[1]
STATIONS = ROOT / "frontend" / "src" / "stations.json"
OUTPUT = ROOT / "app" / "districts.json"
SOURCE = "https://www.geoboundaries.org/api/current/gbOpen/IND/{level}/"
# In degrees, about 400 m.
TOLERANCE = 0.004
# Smaller islands in the sea or a river only make the outline longer.
MIN_PART = 0.0005
# The source has old names or unusual spellings of these.
NAMES = {
    ("Karnataka", "Bijapur"): "Vijayapura",
    ("Maharashtra", "Aurangabad"): "Chhatrapati Sambhajinagar",
    ("Maharashtra", "Raigarh"): "Raigad",
}
NEW_NAMES = dict(
    pair.split("=")
    for pair in """
Ahmadabad=Ahmedabad
Ahmadnagar=Ahilyanagar
Allahabad=Prayagraj
Anugul=Angul
Aravali=Aravalli
Badgam=Budgam
Baleshwar=Balasore
Banas Kantha=Banaskantha
Bangalore=Bengaluru Urban
Bangalore Rural=Bengaluru Rural
Bara Banki=Barabanki
Baramula=Baramulla
Barddhaman=Purba Bardhaman
Belgaum=Belagavi
Bellary=Ballari
Bhadradri=Bhadradri Kothagudem
Bid=Beed
Buldana=Buldhana
Chengalputtu=Chengalpattu
Chikmagalur=Chikkamagaluru
Chittaurgarh=Chittorgarh
Dakshin Bastar Dantewada=Dantewada
Darjiling=Darjeeling
Dhaulpur=Dholpur
Dohad=Dahod
Faizabad=Ayodhya
Firozpur=Ferozepur
Ganganagar=Sri Ganganagar
Garhwal=Pauri Garhwal
Gondiya=Gondia
Gulbarga=Kalaburagi
Gurgaon=Gurugram
Haora=Howrah
Hardwar=Haridwar
Hoshangabad=Narmadapuram
Hugli=Hooghly
Hydrabad=Hyderabad
Jajapur=Jajpur
Jalor=Jalore
Jogulamba=Jogulamba Gadwal
Jyotiba Phule Nagar=Amroha
Kachchh=Kutch
Kadapa(YSR)=YSR Kadapa
Kaimur (Bhabua)=Kaimur
Kanshiram Nagar=Kasganj
Karimganj=Sribhumi
Kendujhar=Keonjhar
Khandwa (East Nimar)=Khandwa
Khargone (West Nimar)=Khargone
Kheri=Lakhimpur Kheri
Koch Bihar=Cooch Behar
Kodarma=Koderma
Komaram Bheem=Kumuram Bheem Asifabad
Mahamaya Nagar=Hathras
Mahesana=Mehsana
Mahrajganj=Maharajganj
Maldah=Malda
Medchal=Medchal Malkajgiri
Muktsar=Sri Muktsar Sahib
Mysore=Mysuru
North Twenty Four Parganas=North 24 Parganas
Osmanabad=Dharashiv
Panch Mahals=Panchmahal
Paschim Barddhaman=Paschim Bardhaman
Pashchim Champaran=West Champaran
Pashchimi Singhbhum=West Singhbhum
Purba Champaran=East Champaran
Purbi Singhbhum=East Singhbhum
Puruliya=Purulia
Sabar Kantha=Sabarkantha
Samli=Shamli
Sant Ravidas Nagar (Bhadohi)=Bhadohi
Shimoga=Shivamogga
South Twenty Four Parganas=South 24 Parganas
Thoothukkudi=Thoothukudi
Tumkur=Tumakuru
Uttar Bastar Kanker=Kanker
Warangal (R)=Warangal
Warangal (U)=Hanumakonda
""".strip().splitlines()
)


def load(level: str) -> list[tuple[str, BaseGeometry]]:
    with httpx.Client(follow_redirects=True, timeout=120) as http:
        about = http.get(SOURCE.format(level=level)).raise_for_status().json()
        shapes = http.get(about["simplifiedGeometryGeoJSON"]).raise_for_status().json()
    return [
        (" ".join(item["properties"]["shapeName"].split()), shape(item["geometry"]).buffer(0))
        for item in shapes["features"]
    ]


def outline(area: BaseGeometry) -> list[list[list[float]]]:
    """The outer edge of each part, as [lat, lng]."""
    simple = area.simplify(TOLERANCE)
    parts = sorted(getattr(simple, "geoms", [simple]), key=lambda part: -part.area)
    kept = [part for part in parts if part.area >= MIN_PART] or parts[:1]
    return [[[round(y, 3), round(x, 3)] for x, y in part.exterior.coords] for part in kept]


def main() -> None:
    states = load("ADM1")
    stations = json.loads(STATIONS.read_text(encoding="utf-8"))
    points = STRtree([Point(lng, lat) for _, _, lat, lng in stations])
    districts: dict[str, dict[str, Any]] = {}
    for name, area in load("ADM2"):
        state = max(states, key=lambda item: item[1].intersection(area).area)[0]
        name = NAMES.get((state, name)) or NEW_NAMES.get(name, name)
        key = re.sub(r"[^a-z0-9]+", "-", f"{state} {name}".lower()).strip("-")
        if key in districts:
            raise SystemExit(f"Two districts are called {key}")
        found = points.query(area, predicate="contains")
        if not len(found):
            continue
        districts[key] = {
            "name": name,
            "state": state,
            "stations": sorted(stations[index][0] for index in found),
            "outline": outline(area),
        }
    rows = [f"{json.dumps(key)}: {json.dumps(districts[key])}" for key in sorted(districts)]
    OUTPUT.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")
    print(f"{len(rows)} districts with a station")


if __name__ == "__main__":
    main()
