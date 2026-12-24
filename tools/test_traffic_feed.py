"""Build an in-memory JARTIC-style intersection with two signed approaches."""
import csv, io, struct, tempfile, zipfile
from pathlib import Path
import traffic_feed as feed

def test():
    fields = {"共通規制種別コード": "63", "拡張版標準フォーマット種別・バージョン": "k_2.1",
              "意思決定廃止日": "", "データ更新区分コード": "1", "規制条件": "終日",
              "規制内容": "", "規制場所の経度緯度": "137.72 34.7",
              "進入方向（座標）": "137.72 34.6999;137.7199 34.7;137.72 34.6999"}
    for i in range(1,6):
        for kind in ("対象期間","規制時間"):
            for end in ("開始","終了"):
                fields[f"{kind}{i}_{end}"] = ""
    data = io.StringIO()
    writer = csv.DictWriter(data, fields)
    writer.writeheader()
    writer.writerow(fields)
    writer.writerow(dict(fields, 規制条件="時間指定"))
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)/"test.zip"
        with zipfile.ZipFile(path,"w") as z:
            z.writestr("test.csv",data.getvalue().encode("cp932"))
        feed.tiles.clear()
        feed.build(path)
        tile, = feed.tiles.values()
        assert len(tile)==40
        assert [struct.unpack_from(">hH",tile,i) for i in (0,20)]==[(400,2),(490,2)]

if __name__ == "__main__":
    test()


def test_vehicles():
    def mask(a="", d="", ex_a="", ex_d="", ex_c=""):
        return feed.vehicle_mask({"対象車両コード1_A":a,"対象車両コード1_D":d,
            "除外車両コード1_A":ex_a,"除外車両コード1_D":ex_d,"除外車両コード1_C":ex_c})
    assert mask("10") == 3
    assert mask("1000") == mask("10000") == 2
    assert mask(d="10") == mask(d="1") == 1
    assert mask("1",ex_d="10") == 2
    assert mask("10",ex_a="1000") == 1
    assert mask(d="1000") == 0
    assert mask(d="10000") == 4
    assert mask("10",ex_d="10000") == 6
    assert mask("10",ex_c="1000000000") == 12
    assert mask("1",ex_d="100000000000000") == 12
    assert feed.vehicle_mask({"対象車両コード1_D":"10","対象車両コード2_A":"1000"})==3

if __name__ == "__main__":
    test_vehicles()
