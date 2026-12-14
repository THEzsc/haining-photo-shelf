"""公开书目校验测试。所有输入均为虚构的最小样本。"""

from copy import deepcopy
import unittest

from tools.catalog import validate


def sample():
    return {
        "date": "2024-02-29",
        "books": [{
            "id": "ZJU01000000001",
            "title": "黑白 / 彩色：摄影练习",
            "author": "",
            "year": "2024",
            "publisher": "",
            "isbn": "0306406152",
            "category": "摄影",
            "topic": "技法与构图",
            "keywords": "取景",
            "source": "手工核对",
            "alt": "",
            "copies": [{
                "zone": "三楼D区", "shelf": "06A", "column": "7", "level": "2",
                "rank": 4, "call": "J41/X1/2", "volume": "下", "status": "在架",
                "collection": "海宁国际分馆-中文", "note": "",
            }],
        }],
    }


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.data = sample()
        self.book = self.data["books"][0]
        self.item = self.book["copies"][0]

    def test_returns_input_unchanged_and_allows_additional_copies(self):
        self.book["copies"].append(dict(
            self.item, zone="未定位", shelf="", column="", level="", rank=0,
            status="已借出", volume="上",
        ))
        self.data["books"].append(dict(
            self.book, id="ZJU09000000001", category="延伸", year="", isbn="",
        ))
        original = deepcopy(self.data)
        self.assertIs(validate(self.data), self.data)
        self.assertEqual(self.data, original)

    def test_invalid_dates_and_structure(self):
        for data in (None, [], {}, {"books": []}, dict(self.data, books=[]),
                     dict(self.data, books=[None]), dict(self.data, books={})):
            with self.subTest(data=data), self.assertRaises(ValueError):
                validate(data)
        for day in ("2025-02-29", "2024-2-29", "20240229", "2024-W09-4", 2024):
            with self.subTest(day=day), self.assertRaises(ValueError):
                validate(dict(self.data, date=day))

    def test_no_unexpected_fields_at_any_depth(self):
        for obj in (self.data, self.book, self.item):
            obj["private"] = "not-for-publication"
            with self.assertRaises(ValueError) as error:
                validate(self.data)
            self.assertNotIn("not-for-publication", str(error.exception))
            del obj["private"]

    def test_even_optional_fields_must_be_present(self):
        del self.book["alt"]
        with self.assertRaises(ValueError):
            validate(self.data)

    def test_invalid_books(self):
        for key, value in [
            ("id", "ZJU08000000001"), ("id", "ZJU0900000001"),
            ("id", "ZJU0100000000１"), ("id", "ZJU01000000001\n"),
            ("title", ""), ("category", "照片"), ("category", ""),
            ("year", "202"), ("year", 2024), ("isbn", "123"),
            ("alt", None), ("author", []), ("source", False),
            ("copies", []), ("copies", {}), ("copies", [None]),
        ]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate(dict(self.data, books=[dict(self.book, **{key: value})]))

    def test_id_is_unique_even_when_titles_differ(self):
        self.data["books"].append(dict(self.book, title="另一本书"))
        with self.assertRaisesRegex(ValueError, r"books\[1\]\.id"):
            validate(self.data)

    def test_invalid_copies(self):
        for key, value in [
            ("rank", True), ("rank", -1), ("rank", 1.5), ("rank", "2"),
            ("level", 3), ("column", "0"), ("volume", None), ("zone", ""),
            ("shelf", "A2"), ("shelf", ""), ("zone", "未定位"),
            ("collection", "非海宁馆藏"), ("collection", []),
        ]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                self.book["copies"] = [self.item, dict(self.item, **{key: value})]
                validate(self.data)

    def test_disallow_links_local_paths_embedded_images_and_contact_details(self):
        for text in (
            "见 https://example.org/image", "//example.org/test", "www.example.org",
            "ｈｔｔｐｓ：／／example.org", "file:///sample", "目录：/home/reader/notes",
            "~/draft", r"C:\notes\file", "/tmp/sample", "%2FUsers%2Freader%2F",
            "data:image/jpeg;base64,AA==", "iVBORw0KGgoAAA", "<img src=x>",
            "reader@example.org", "123\x00", "title\u202e", "title\ncaption",
        ):
            with self.subTest(text=text):
                self.item["note"] = text
                with self.assertRaisesRegex(ValueError, r"copies\[0\]\.note"):
                    validate(self.data)
                self.item["note"] = ""
                with self.assertRaises(ValueError):
                    validate(dict(self.data, books=[dict(self.book, keywords=text)]))


if __name__ == "__main__":
    unittest.main()
