"""Overture Maps places for Site Finder (sites.nesohq.com), v2.9 (Mallory, 20 Dec 2026).

Once a month GitHub runs this (.github/workflows/places.yml). It reads the newest Overture Maps places release
straight from Overture's public files with DuckDB, keeps the United States' hospitals, museums and fast food
places, and writes them to places/ in this site, served at https://nesohq.com/places/:

  places/t/<lat>_<lon>.json   one 1-degree square each: {"r": release, "p": [[kind, name, brand, lat, lon], ...]}
                              kind h = hospital, m = museum, f = fast food
  places/manifest.json        the release, when it was built, the counts and the categories that matched

Site Finder's worker reads the squares around a site and merges them with OpenStreetMap, asked live.
Overture's places carry CDLA Permissive 2.0, Apache 2.0 or CC0, depending on the source of each place; Site Finder
credits Overture Maps on the map and the site card.

  python .github/places/build.py --out places                 # the newest release, from Overture's S3 bucket
  python .github/places/build.py --src some.parquet --out x   # a local file in the same layout (for testing)
"""
import argparse
import datetime as dt
import json
import math
import os
import re
import shutil
import sys
import urllib.request

import duckdb

BUCKET = "s3://overturemaps-us-west-2/release/{rel}/theme=places/type=place/*"
STAC = "https://stac.overturemaps.org/catalog.json"
LIST = "https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/"
REL = re.compile(r"(\d{4}-\d{2}-\d{2}\.\d+)")
# Chains that are fast food however a source files them (some file Subway as a sandwich shop, Sonic as a drive-in).
CHAINS = ["mcdonald's", "burger king", "wendy's", "taco bell", "subway", "chick-fil-a", "sonic drive-in", "sonic", "arby's",
          "popeyes", "kfc", "kentucky fried chicken", "jack in the box", "dairy queen", "hardee's", "carl's jr.", "whataburger",
          "zaxby's", "bojangles", "culver's", "panda express", "raising cane's", "checkers", "rally's", "krystal",
          "church's chicken", "church's texas chicken", "five guys", "in-n-out burger", "del taco", "white castle",
          "jimmy john's", "firehouse subs", "jersey mike's subs", "wingstop", "little caesars", "domino's", "pizza hut",
          "papa john's", "steak 'n shake", "a&w", "long john silver's", "captain d's", "el pollo loco", "freddy's",
          "smashburger", "qdoba", "moe's southwest grill", "chipotle", "cook out", "slim chickens", "tropical smoothie cafe"]


STOP = {"the", "of", "inc", "llc", "lp", "co", "and", "at", "a"}


def norm(name):
    n = name.lower().replace("&", " and ").replace("saint ", "st ").replace("st.", "st ")
    n = re.sub(r"\(.*?\)", " ", n)
    n = re.sub(r"[^a-z0-9 ]+", "", n.replace("'", ""))
    return " ".join(w for w in n.split() if w not in STOP)


def dedupe(places):
    """One record per place: Overture often holds the same hospital or museum two or three times (St. Jude three
    times on 20 Dec), and the same chain store twice. Same kind; for hospitals and museums within 300 m with one name
    starting like the other; for fast food the same brand within 40 m. The shortest name is kept."""
    keep, grid = [], {}
    for p in sorted(places, key=lambda x: (x[0], len(x[1]))):
        k, name, br, lat, lon = p
        r = 300 if k in "hm" else 40
        nm, bn = norm(name), norm(br or name)
        cell = (k, round(lat * 50), round(lon * 50))
        dup = False
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for q in grid.get((k, cell[1] + dy, cell[2] + dx), []):  # 0.02-degree cells, so 1.5 km is in reach
                    my = (q[3] - lat) * 111320
                    mx = (q[4] - lon) * 111320 * math.cos(math.radians(lat))
                    d2 = mx * mx + my * my
                    qn, qb = norm(q[1]), norm(q[2] or q[1])
                    if k in "hm" and nm and nm == qn and d2 <= 1500 * 1500:
                        dup = True   # the same name placed twice up to 1.5 km apart (Overture's copies drift)
                        break
                    if d2 > r * r:
                        continue
                    if k == "f":
                        dup = bn == qb
                    else:
                        a, b = (nm, qn) if len(nm) <= len(qn) else (qn, nm)
                        dup = bool(a) and (b.startswith(a) or a.replace(" ", "")[:14] == b.replace(" ", "")[:14])
                    if dup:
                        break
                if dup:
                    break
            if dup:
                break
        if not dup:
            keep.append(p)
            grid.setdefault(cell, []).append(p)
    return keep


def newest_release():
    if os.environ.get("OVERTURE_RELEASE"):
        return os.environ["OVERTURE_RELEASE"]
    found = []
    for url in (STAC, LIST):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"user-agent": "neso-places/1.0"}), timeout=60) as r:
                found += REL.findall(r.read().decode("utf-8", "replace"))
        except Exception as e:  # noqa: BLE001
            print(f"  {url}: {e}")
        if found:
            break
    if not found:
        sys.exit("Could not find Overture's newest release (STAC catalog and bucket list both failed).")
    return max(found, key=lambda v: (v.split(".")[0], int(v.split(".")[1])))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--src", help="a local parquet file instead of the newest release")
    a = ap.parse_args()
    con = duckdb.connect()
    if a.src:
        rel, src = "local", a.src
    else:
        for ext in ("httpfs",):
            con.execute(f"INSTALL {ext}; LOAD {ext};")
        con.execute("SET s3_region='us-west-2';")
        rel = newest_release()
        src = BUCKET.format(rel=rel)
    print("release", rel, "from", src, flush=True)
    rp = f"read_parquet('{src}', hive_partitioning=1)"
    cols = {r[0] for r in con.execute(f"DESCRIBE SELECT * FROM {rp} LIMIT 1").fetchall()}
    print("columns:", sorted(cols), flush=True)

    # What category text each place has: the taxonomy (from the September 2026 release) or the old categories.
    # Only a place's own category and its parents count, not its "alternates": the first run (20 Dec) matched
    # ice cream shops, pizza places and a housing authority through alternates.
    parts = []
    if "taxonomy" in cols:
        parts += ["coalesce(taxonomy.primary, '')", "coalesce(array_to_string(taxonomy.hierarchy, '|'), '')"]
    if "categories" in cols:
        parts += ["coalesce(categories.primary, '')"]
    if not parts:
        sys.exit("No category fields in this release; the schema changed. Read docs.overturemaps.org/guides/places.")
    cat = "lower(concat_ws('|', " + ", ".join(parts) + "))"
    prim = "coalesce(taxonomy.primary, '')" if "taxonomy" in cols else "coalesce(categories.primary, '')"
    brand = "coalesce(brand.names.primary, '')" if "brand" in cols else "''"
    chains = ", ".join("'" + c.replace("'", "''") + "'" for c in CHAINS)
    where = ["bbox.xmin BETWEEN -180 AND -64", "bbox.ymin BETWEEN 17 AND 72", "names.primary IS NOT NULL"]
    if "addresses" in cols:
        where.append("(addresses IS NULL OR len(addresses) = 0 OR addresses[1].country IN ('US', 'PR', 'VI', 'GU', 'AS', 'MP'))")
    if "operating_status" in cols:
        where.append("coalesce(operating_status, 'open') NOT IN ('permanently_closed', 'temporarily_closed')")
    if "confidence" in cols:
        where.append("coalesce(confidence, 1) >= 0.5")
    # Hospitals: Overture files many doctors' offices, clinics and supply firms under "hospital" (60,000 matched on the
    # first run; the U.S. has about 6,100 hospitals), so a hospital must also be named like one.
    hosp_cat = "regexp_matches(prim, '^(hospital|general_hospital|childrens_hospital|psychiatric_hospital|specialty_hospital|veterans_hospital|rehabilitation_hospital|emergency_room|trauma_center)$')"
    hosp_name = "regexp_matches(lower(name), 'hospital|medical center|medical centre|medical ctr|infirmary|health system|regional medical|va medical')"
    hosp_not = "NOT regexp_matches(lower(name), 'abandoned|former|animal|veterinar|pet |equipment|supply|supplies|pharmacy|parking|gift shop|cafeteria|auxiliary|foundation|(^|[ ,])(md|m\\.d\\.|do|dds|dmd|pa-c|np|aprn|lcsw)($|[ ,.])')"
    # Museums: Overture files studios, shops and event firms under museum categories ("Resource Entertainment",
    # "Sun Studio Entertainment" in Memphis on 20 Dec), so a museum must also be named like one.
    mus_name = "regexp_matches(lower(name), 'museum|gallery|hall of fame|historic|history|heritage|historical|science center|art center|arts center|planetarium|aquarium|exploratorium|discovery center|memorial|monument|house|homestead|plantation|depot|fort |mansion|estate|cabin|lighthouse|village')"
    fast = f"(cat LIKE '%fast_food%' OR lower(brand) IN ({chains}) OR lower(name) IN ({chains}))"
    sql = f"""
      WITH p AS (
        SELECT names.primary AS name, {brand} AS brand, bbox.ymin AS lat, bbox.xmin AS lon, {cat} AS cat, {prim} AS prim
        FROM {rp} WHERE {' AND '.join(where)})
      SELECT CASE
          WHEN {fast} THEN 'f'
          WHEN cat LIKE '%museum%' AND {mus_name} THEN 'm'
          WHEN {hosp_cat} AND {hosp_name} AND {hosp_not} THEN 'h'
        END AS k, name, brand, round(CAST(lat AS DOUBLE), 5) AS lat, round(CAST(lon AS DOUBLE), 5) AS lon, prim
      FROM p
      WHERE {fast} OR (cat LIKE '%museum%' AND {mus_name}) OR ({hosp_cat} AND {hosp_name} AND {hosp_not})"""
    rows = con.execute(sql).fetchall()
    print(len(rows), "places", flush=True)
    tiles, counts, prims = {}, {"h": 0, "m": 0, "f": 0}, {"h": {}, "m": {}, "f": {}}
    for k, name, br, lat, lon, prim in rows:
        if not k:
            continue
        prims[k][prim] = prims[k].get(prim, 0) + 1
        key = f"{math.floor(lat)}_{math.floor(lon)}"
        tiles.setdefault(key, []).append([k, name[:90], (br or "")[:60], lat, lon])
    before = sum(len(v) for v in tiles.values())
    for key in tiles:
        tiles[key] = dedupe(tiles[key])
        for p in tiles[key]:
            counts[p[0]] += 1
    print(f"{before} places, {sum(counts.values())} after merging duplicates", flush=True)
    if sum(counts.values()) < (3 if a.src else 5000):
        sys.exit(f"Only {counts} places matched; the categories may have changed. Not writing anything.")
    shutil.rmtree(os.path.join(a.out, "t"), ignore_errors=True)
    os.makedirs(os.path.join(a.out, "t"), exist_ok=True)
    for key, p in tiles.items():
        p.sort(key=lambda x: (x[0], x[3], x[4]))
        with open(os.path.join(a.out, "t", key + ".json"), "w") as f:
            json.dump({"r": rel, "p": p}, f, ensure_ascii=False, separators=(",", ":"))
    top = {k: sorted(v.items(), key=lambda kv: -kv[1])[:25] for k, v in prims.items()}
    manifest = {"release": rel, "built": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "counts": counts,
                "squares": len(tiles), "categories": top, "kinds": {"h": "hospital", "m": "museum", "f": "fast food"},
                "license": "Overture Maps Foundation places: CDLA Permissive 2.0, Apache 2.0 or CC0 by source (overturemaps.org)"}
    with open(os.path.join(a.out, "manifest.json"), "w") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    print(json.dumps({"counts": counts, "squares": len(tiles)}))
    for k in "hmf":
        print(k, top[k][:12])


if __name__ == "__main__":
    main()
