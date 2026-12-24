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


# JARTIC k_2.1, 別記2 共通コード表 10 対象コード (11–12/28).
# Rightmost decimal digit is position 1. BIKE = motorcycle, CAR = 普乗.
# Two modes can decide class, not displacement, special use or towing.
def vehicle_mask(fields):
    def match(raw, mode):
        definite = {"A": {1, 2} if mode == 1 else {1, 2, 3, 4, 5},
                    "D": {1, 2} if mode == 1 else set()}
        unknown = False
        for group, digits in raw.items():
            if not re.fullmatch("[01]{0,15}", digits):
                return None
            for bit, flag in enumerate(digits[::-1], 1):
                if flag != "1":
                    continue
                if bit in definite.get(group, ()):
                    return True
                if (group == "A" and (bit >= 13 or (bit == 10 and mode == 2))
                    or group == "B" and bit >= 8
                    or group == "C" and bit >= 10
                    or group == "D" and (bit >= 12 or (bit == 5 and mode == 1))):
                    unknown = True
        return None if unknown else False

    pairs = []
    for n in range(1, 6):
        target, excluded = ({k: fields.get(f"{kind}車両コード{n}_{k}", "").strip()
                             for k in "ABCD"} for kind in ("対象", "除外"))
        if any(target.values()) or any(excluded.values()):
            pairs.append((target, excluded))
    mask = 0
    for mode in (1, 2):
        for target, excluded in pairs:
            yes = match(target, mode) if any(target.values()) else None
            no = match(excluded, mode)
            if yes is False or no is True:
                continue
            if yes is True and no is False:
                mask = (mask & ~(mode << 2)) | mode
                break
            mask |= mode << 2
    return mask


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
                if reference and (code == "63" or any(
                    row[j] and "車両コード" not in k for j, _, k in check2
                )):
                    continue
                # Preserve the legacy format for clients reading current.json.
                legacy = not reference or (code == "112" and g("対象車両コード1_A") in ("1", "10")
                    and all(row[j] in allowed
                            or (k.endswith("_C") and row[j] == "1000000000")
                            or (k.startswith("除外車両コード") and k.endswith("_D")
                                and row[j] == "100000000000000")
                            for j, allowed, k in check2))
                if any(
                    (g("対象期間%d_開始" % i), g("対象期間%d_終了" % i))
                    not in (("", ""), ("0101", "1231"), ("101", "1231"))
                    or (g("規制時間%d_開始" % i), g("規制時間%d_終了" % i))
                    not in (("", ""), ("0", "2400"), ("0000", "2400"))
                    for i in range(1, 6)
                ):
                    continue
                mask = vehicle_mask({k:row[j] for j, _, k in check2}) if reference else 0
                if not legacy and not mask:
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
                    shape = a[j : j + 32] if code == "112" else a
                    if legacy:
                        put(v, shape, 20000000 if reference else 0)
                    if mask:
                        put(mask * 1000 + v, shape, 20000000, scoped)
                tally[code] += 1
    if not tally and file.stem not in ("23",):
        raise ValueError(f"No eligible records in {file.name}")
    print(file.name, dict(tally), flush=True)


tiles = collections.defaultdict(bytearray)
scoped = collections.defaultdict(bytearray)
S = 125000


def put(v, pts, offset, output=tiles):
    xx, yy = zip(*pts)
    a, b, c, d = min(xx) // S, max(xx) // S, min(yy) // S, max(yy) // S
    if (b - a + 1) * (d - c + 1) > 100:
        return
    raw = block(v, pts)
    for x in range(a, b + 1):
        for y in range(c, d + 1):
            output[offset + x * 10000 + y].extend(raw)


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
        json.dumps(["vehicles-v1", month, release, links], sort_keys=True).encode()
    ).hexdigest()
    if old.get("revision") == rev:
        print("Already current", month)
        return
    if month < old.get("month", "202610") or release < old.get("release", "20261201"):
        raise ValueError("Regressing catalog")
    tiles.clear()
    scoped.clear()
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
    write_manifest(dest, meta, tiles, baseline, month, release, rev)
    # Separate manifest so older decoders never see vehicle-tagged records.
    combined = {k:v for k,v in tiles.items() if k < 20000000}
    combined.update(scoped)
    write_manifest(dest, dest / "vehicles.json", combined, baseline, month, release, rev)


def write_manifest(dest, meta, records, baseline, month, release, rev):
    changes = {}
    for key, buf in sorted(records.items()):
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
        count=len(records),
        changes=changes,
        removed=sorted(set(baseline) - set(records)),
    )
    meta.write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
    print(
        month, len(records), len(changes), "changed", len(manifest["removed"]), "removed"
    )


if __name__ == "__main__":
    publish(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None)

