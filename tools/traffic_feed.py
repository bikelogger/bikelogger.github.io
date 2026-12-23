import csv, zipfile, io, math, struct, gzip, collections, hashlib, re, json, tempfile, urllib.request, base64, sys, shutil
from pathlib import Path


def pts(value):
    try:
        a = [
            tuple(round(float(z) * 1e6) for z in x.split()[:2][::-1])
            for x in value.split(";")
            if x.strip()
        ]
        if len(a) <= 20000 and all(
            20000000 <= x <= 46000000 and 122000000 <= y <= 154000000 for x, y in a
        ):
            return a
    except ValueError:
        pass
    return []


def block(code, a):
    return struct.pack(">hH", code, len(a)) + b"".join(
        struct.pack(">ii", *p) for p in a
    )


def build(file):
    csv.field_size_limit(8000000)
    tally = collections.Counter()
    with zipfile.ZipFile(file) as z:
        for item in z.namelist():
            if not item.lower().endswith(".csv"):
                continue
            rows = csv.reader(
                io.TextIOWrapper(
                    z.open(item), encoding="cp932", errors="replace", newline=""
                )
            )
            cols = {k.strip("\ufeff ").replace("（", "(").replace("）", ")"): i for i, k in enumerate(next(rows))}
            tag = cols["共通規制種別コード"]
            check = [
                (
                    cols[k],
                    (
                        {"", "1", "10"}
                        if k.startswith("対象車両コード") and k.endswith("_A")
                        else {""}
                    ),
                )
                for k in cols
                if k.startswith(
                    (
                        "規制曜日コード",
                        "対象車両コード",
                        "除外曜日コード",
                        "除外期間",
                        "除外時間",
                        "除外車両コード",
                    )
                )
            ]
            names = list(cols)
            check2 = [(j, s, names[j]) for j, s in check]
            for row in rows:
                if (
                    len(row) <= tag
                    or row[tag] not in ("63", "112", "114")
                    or len(row) < len(cols)
                ):
                    continue
                code = row[tag]

                def g(k):
                    return row[cols[k]].strip()

                if (
                    g("拡張版標準フォーマット種別・バージョン") != "k_2.1"
                    or g("意思決定廃止日")
                    or g("データ更新区分コード") == "3"
                    or g("規制条件") not in ("", "終日")
                    or g("規制内容")
                ):
                    continue
                reference = any(row[j] not in allowed for j, allowed in check)
                if reference and code != "112":
                    continue
                if reference and any(
                    row[j] not in allowed
                    and not (
                        (
                            k.startswith("対象車両コード")
                            or k.startswith("除外車両コード")
                        )
                        and k.endswith("_C")
                        and row[j] == "1000000000"
                    )
                    and not (
                        k.startswith("除外車両コード")
                        and k.endswith("_D")
                        and row[j] == "100000000000000"
                    )
                    for j, allowed, k in check2
                ):
                    continue
                if any(
                    (g("対象期間%d_開始" % i), g("対象期間%d_終了" % i))
                    not in (("", ""), ("0101", "1231"), ("101", "1231"))
                    or (g("規制時間%d_開始" % i), g("規制時間%d_終了" % i))
                    not in (("", ""), ("0", "2400"), ("0000", "2400"))
                    for i in range(1, 6)
                ):
                    continue
                if reference and g("対象車両コード1_A") not in ("1", "10"):
                    continue
                a = pts(g("規制場所の経度緯度"))
                if not a:
                    continue
                if code == "63":
                    # Intersection records can have multiple independent inbound directions.
                    x, y = a[0]
                    for q in dict.fromkeys(pts(g("進入方向(座標)"))):
                        dx = q[0] - x
                        dy = (q[1] - y) * math.cos(math.radians(x / 1e6))
                        if not 1 <= math.hypot(dx, dy) * 0.111195 <= 250:
                            continue
                        v = 400 + round(math.degrees(math.atan2(-dy, -dx))) % 360
                        put(v, [a[0], q], 0)
                        tally[code] += 1
                    continue
                else:
                    if not g("速度").isdigit() or not 5 <= int(g("速度")) <= 150:
                        continue
                    v = int(g("速度"))
                    if code == "112":
                        if len(a) < 2 or g("片側・両側コード") not in ("", "1", "3"):
                            continue
                    else:
                        if (
                            len(a) < 3
                            or g("除外区間及び区域の経度緯度")
                            or g("面規制の外周道路有無コード") not in ("", "1", "2")
                        ):
                            continue
                        v += 200
                for j in range(0, len(a) - 1, 31) if code == "112" else [0]:
                    put(
                        v,
                        a[j : j + 32] if code == "112" else a,
                        20000000 if reference else 0,
                    )
                tally[code] += 1
    if not tally and file.stem not in ("23",):
        raise ValueError(f"No eligible records in {file.name}")
    print(file.name, dict(tally), flush=True)


tiles = collections.defaultdict(bytearray)
S = 125000


def put(v, pts, offset):
    xx, yy = zip(*pts)
    a, b, c, d = min(xx) // S, max(xx) // S, min(yy) // S, max(yy) // S
    if (b - a + 1) * (d - c + 1) > 100:
        return
    raw = block(v, pts)
    for x in range(a, b + 1):
        for y in range(c, d + 1):
            tiles[offset + x * 10000 + y].extend(raw)


BASE = Path(__file__).resolve().parents[1]
ORIGIN = "https://www.jartic.or.jp/d/opendata"


def catalog(raw):
    entry = next(row for row in json.loads(raw) if row["type"] == "typeD")
    month = re.sub("[^0-9]", "", entry["targetMonth"])
    released = re.sub("[^0-9]", "", entry["releaseDay"])
    links = {
        e["id"][1:]: e["link"]
        for e in entry["targetList"]
        if re.fullmatch("R[0-9]{2}", e["id"])
        and re.fullmatch(r"/[a-zA-Z0-9_-]+/typeD_[a-zA-Z0-9_-]+\.zip", e["link"])
    }
    if (
        set(links) != {f"{i:02}" for i in range(1, 48)}
        or len(set(links.values())) != 47
        or not re.fullmatch(r"20[0-9]{4}", month)
        or not re.fullmatch(r"20[0-9]{6}", released)
    ):
        raise ValueError("Incomplete JARTIC catalog")
    return month, released, links


def publish(dest, fixture=None):
    source = (
        (fixture / "catalog").read_bytes()
        if fixture
        else urllib.request.urlopen(ORIGIN + "/opendata.json", timeout=40).read()
    )
    month, release, links = catalog(source)
    meta = dest / "current.json"
    old = json.loads(meta.read_text()) if meta.exists() else {}
    rev = hashlib.sha256(
        json.dumps(["inbound-v2", month, release, links], sort_keys=True).encode()
    ).hexdigest()
    if old.get("revision") == rev:
        print("Already current", month)
        return
    if month < old.get("month", "202610") or release < old.get("release", "20261201"):
        raise ValueError("Regressing catalog")
    tiles.clear()
    with tempfile.TemporaryDirectory() as tmp:
        for code, path in sorted(links.items()):
            if fixture:
                file = fixture / "jp" / (code + ".zip")
            else:
                file = Path(tmp) / (code + ".zip")
                with urllib.request.urlopen(
                    ORIGIN + path, timeout=120
                ) as response, file.open("wb") as out:
                    shutil.copyfileobj(response, out)
            build(file)
    baseline = {
        int(f.stem) + offset: f
        for offset, name in [(0, "jp202610"), (20000000, "jpref202610")]
        for f in (BASE / name).glob("*/*.txt")
    }
    if len(tiles) < max(2400, old.get("count", 0) * 0.8):
        raise ValueError("Incomplete regional data")
    changes = {}
    for key, buf in sorted(tiles.items()):
        data = bytes(buf) + b"\0\0"
        if (
            key in baseline
            and gzip.decompress(base64.b64decode(baseline[key].read_bytes())) == data
        ):
            continue
        raw = base64.b64encode(gzip.compress(data, compresslevel=5, mtime=0))
        if len(raw) > 2000000 or len(data) > 8000000:
            raise ValueError("Oversized tile")
        digest = hashlib.sha256(raw).hexdigest()
        file = dest / "data" / str(key) / f"{digest}.txt"
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(raw)
        changes[key] = digest
    manifest = dict(
        schema=1,
        month=month,
        release=release,
        revision=rev,
        count=len(tiles),
        changes=changes,
        removed=sorted(set(baseline) - set(tiles)),
    )
    meta.write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
    print(
        month, len(tiles), len(changes), "changed", len(manifest["removed"]), "removed"
    )


if __name__ == "__main__":
    publish(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None)
