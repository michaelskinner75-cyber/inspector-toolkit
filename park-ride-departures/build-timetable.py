"""Refresh the all-operator station timetable cache from BusTimes."""
import datetime as dt
import json
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

LONDON = ZoneInfo("Europe/London")
CODES = ["6500D1701", "6500D1702", "6500D1703", "6500D1704", "6500D1705", "6500D1706",
         "6500D1064", "6500D1707", "6500D1708", "6500D1709",
         # Kirkcaldy: current passenger departure stances 1–13 (not the Arrival Bay).
         "6500K1301", "6500K1302", "6500K1303", "6500K1304", "6500K1305", "6500K1306", "6500K1307",
         "6500K1308", "6500K1309", "6500K1310", "6500K1311", "6500K1312", "6500K1313"]
LIMIT = 300
OUTPUT = Path("park-ride-departures/timetable.json")


def read_times(code, day):
    when = dt.datetime.combine(day, dt.time.min, LONDON)
    query = urlencode({"when": when.isoformat(), "limit": LIMIT})
    url = f"https://bustimes.org/stops/{code}/times.json?{query}"
    for attempt in range(3):
        try:
            req = Request(url, headers={"Accept": "application/json",
                                       "User-Agent": "MichaelsBusTimesTimetable/1.0"})
            with urlopen(req, timeout=35) as response:
                rows = json.load(response)["times"]
            if not isinstance(rows, list):
                raise ValueError("Invalid times response")
            return rows
        except Exception:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def collect():
    today = dt.datetime.now(LONDON).date()
    days = [today + dt.timedelta(days=i) for i in (-1, 0, 1)]
    stations = {}
    for code in CODES:
        calls = {}
        for day in days:
            rows = read_times(code, day)
            count = 0
            for row in rows:
                aimed = row.get("aimed_departure_time")
                if not aimed:
                    continue
                stamp = dt.datetime.fromisoformat(aimed.replace("Z", "+00:00"))
                if stamp.astimezone(LONDON).date() != day:
                    continue
                service = row.get("service") or {}
                line = service.get("line_name")
                if not line:
                    continue
                count += 1
                destination = row.get("destination") or {}
                item = {
                    "id": row.get("id"), "trip_id": row.get("trip_id"),
                    "service": line,
                    "destination": destination.get("name") or destination.get("locality") or "",
                    "operator": service.get("operators") or [],
                    "aimed": stamp.isoformat()
                }
                calls[(item["id"], item["trip_id"], item["aimed"], line)] = item
            if count >= LIMIT:
                raise RuntimeError(f"Timetable limit reached for {code} on {day}")
            print(code, day, count, flush=True)
            time.sleep(0.35)
        stations[code] = sorted(calls.values(), key=lambda r: r["aimed"])
    if not sum(map(len, stations.values())):
        raise RuntimeError("Empty timetable feed; preserving previous data")
    return {"version": 1, "generated": dt.datetime.now(dt.timezone.utc).isoformat(),
            "dates": [d.isoformat() for d in days], "stops": stations}


if __name__ == "__main__":
    result = collect()
    tmp = OUTPUT.with_suffix(".tmp")
    tmp.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(OUTPUT)
