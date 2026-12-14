"""用临时目录验证离线构建，不依赖仓库中是否已有发布页。"""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from tools import build


TEMPLATE = "<head><!-- STYLES --></head><body><!-- DATA --><!-- SCRIPT --></body>"


class BuildTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.src = self.root / "src"
        self.src.mkdir()
        self.template = self.src / "index.html"
        self.template.write_text(TEMPLATE, encoding="utf-8")
        (self.src / "styles.css").write_text("body{color:navy}", encoding="utf-8")
        (self.src / "app.js").write_text("const x = /\\d+/;", encoding="utf-8")
        self.catalog = self.root / "data/catalog.json"
        self.catalog.parent.mkdir()
        self.data = {
            "date": "2025-01-01",
            "books": [{
                "id": "ZJU09000000001", "title": '光 & 影 "Light"', "year": "",
                "author": "", "publisher": "", "isbn": "", "category": "摄影",
                "topic": "", "keywords": "", "source": "", "alt": "",
                "copies": [{
                    "zone": "未定位", "shelf": "", "column": "", "level": "",
                    "rank": 0, "call": "J41/X1", "volume": "", "status": "在架",
                    "collection": "海宁国际分馆-外文", "note": "",
                }],
            }],
        }
        self.catalog.write_text(json.dumps(self.data), encoding="utf-8")
        self.page = self.root / "docs/index.html"
        self.download = self.root / "dist/haining-photo-shelf.html"

    def run_build(self, *args):
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            return build.main(args, root=self.root)

    def test_identical_repeatable_pages_with_inline_assets(self):
        self.assertEqual(self.run_build(), 0)
        page = self.page.read_bytes()
        self.assertEqual(self.download.read_bytes(), page)
        self.assertEqual(build.render(self.root), page)
        html = page.decode("utf-8")
        self.assertIn("<style>body{color:navy}</style>", html)
        self.assertIn(r"<script>const x = /\d+/;</script>", html)
        self.assertNotIn("<!--", html)
        payload = html.split('<script type="application/json" id="catalog">')[1]
        payload = payload.split("</script>")[0]
        self.assertIn(r"光 \u0026 影", payload)
        self.assertEqual(json.loads(payload), self.data)

    def test_inline_json_keeps_data_inside_script_element(self):
        value = {"title": "书</ScRiPt><!--&\u2028\u2029"}
        encoded = build.inline_json(value)
        self.assertNotRegex(encoded, "[<>&\u2028\u2029]")
        self.assertEqual(json.loads(encoded), value)

    def test_check_never_writes_or_needs_dist(self):
        self.assertNotEqual(self.run_build("--check"), 0)
        self.assertFalse(self.page.parent.exists())
        self.page.parent.mkdir()
        self.page.write_bytes(build.render(self.root))
        self.assertEqual(self.run_build("--check"), 0)
        self.page.write_bytes(b"old")
        self.assertNotEqual(self.run_build("--check"), 0)
        self.assertEqual(self.page.read_bytes(), b"old")
        self.assertFalse(self.download.parent.exists())

    def test_invalid_catalog_is_rejected_before_writing(self):
        self.catalog.write_text('{"books":[]}', encoding="utf-8")
        self.assertNotEqual(self.run_build(), 0)
        self.assertFalse(self.page.exists())
        self.assertFalse(self.download.exists())

    def test_each_template_marker_required_exactly_once(self):
        for marker in ("<!-- STYLES -->", "<!-- DATA -->", "<!-- SCRIPT -->"):
            for count in (0, 2):
                with self.subTest(marker=marker, count=count):
                    self.template.write_text(TEMPLATE.replace(marker, marker * count),
                                             encoding="utf-8")
                    with self.assertRaisesRegex(ValueError, "必须恰好出现一次"):
                        build.render(self.root)


if __name__ == "__main__":
    unittest.main()
