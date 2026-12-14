"""海宁摄影书目公开数据的结构校验。只处理内存中的数据，不读取文件或联网。"""

from datetime import date
import re
import unicodedata
from urllib.parse import unquote


BOOK_FIELDS = (
    "id", "title", "author", "year", "publisher", "isbn",
    "category", "topic", "keywords", "source", "alt",
)
COPY_FIELDS = (
    "zone", "shelf", "column", "level", "rank",
    "call", "volume", "status", "collection", "note",
)
COLLECTIONS = {"海宁国际分馆-中文", "海宁国际分馆-外文", "海宁国际分馆-特藏"}

# 书名和索书号里都可能有斜杠。只拦截路径、链接等特征，不禁止普通斜杠。
_PRIVATE = re.compile(
    r"(?:https?|s?ftp|file|javascript|blob|mailto|tel)\s*:|://|//|www\."
    r"|data\s*:\s*(?:[\w.+-]+/|[;,])|;base64,|iVBORw0KGgo|/9j/|R0lGOD|UklGR[0-9a-z+/]{8}"
    r"|[<>\\]|(?:^|[\s:=(\[])\s*(?:[a-z]:|~|\.{0,2})/\S"
    r"|/(?:users|home|volumes|private|desktop|downloads|documents|tmp|var)/"
    r"|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:^|[^0-9])1[3-9][0-9]{9}(?![0-9])"
    r"|[a-z0-9+/]{128,}={0,2}",
    re.IGNORECASE,
)


def _fields(obj, expected, path):
    if not isinstance(obj, dict) or obj.keys() != set(expected):
        raise ValueError(f"{path} 必须是对象，字段须与公开格式完全一致")


def _records(items, path):
    if not isinstance(items, list) or not items:
        raise ValueError(f"{path} 必须是非空数组")
    return enumerate(items)


def _text(value, path):
    # 错误消息只定位字段，不把可能包含隐私的原值写进公开构建日志。
    if not isinstance(value, str):
        raise ValueError(f"{path} 必须是字符串")
    if value != value.strip():
        raise ValueError(f"{path} 不能带首尾空白")
    probe = unicodedata.normalize("NFKC", unquote(value))
    if not probe.isprintable() or _PRIVATE.search(probe):
        raise ValueError(f"{path} 含链接、路径、嵌入内容、联系方式或控制字符")


def _validate_copy(item, path):
    _fields(item, COPY_FIELDS, path)
    for key in COPY_FIELDS:
        if key != "rank":
            _text(item[key], f"{path}.{key}")
    if type(item["rank"]) is not int or item["rank"] < 0:
        raise ValueError(f"{path}.rank 必须是非负整数")
    if item["collection"] not in COLLECTIONS:
        raise ValueError(f"{path}.collection 不属于海宁国际分馆公开馆藏")
    if not item["zone"]:
        raise ValueError(f"{path}.zone 缺少位置，请将未知位置标为未定位")
    if item["zone"] == "未定位":
        if any(item[k] for k in ("shelf", "column", "level")):
            raise ValueError(f"{path} 未定位时架号、栏号和层号须留空")
    else:
        if not re.fullmatch(r"[0-9]+[A-Z]?", item["shelf"]):
            raise ValueError(f"{path}.shelf 应为架号，例如 33B")
        for key in ("column", "level"):
            if not re.fullmatch(r"0*[1-9][0-9]*", item[key]):
                raise ValueError(f"{path}.{key} 必须是正整数字符串")


def validate(data):
    """返回未经改动的原对象。格式错误时抛出指向字段位置的 ValueError。"""
    _fields(data, ("date", "books"), "catalog")
    day = data["date"]
    try:
        if not isinstance(day, str) or date.fromisoformat(day).isoformat() != day:
            raise ValueError
    except ValueError:
        raise ValueError("date 应为有效日期，格式为 YYYY-MM-DD") from None

    ids = set()
    for i, book in _records(data["books"], "books"):
        path = f"books[{i}]"
        _fields(book, (*BOOK_FIELDS, "copies"), path)
        for key in BOOK_FIELDS:
            _text(book[key], f"{path}.{key}")
        if not re.fullmatch(r"ZJU0[19][0-9]{9}", book["id"]):
            raise ValueError(f"{path}.id 须以 ZJU01 或 ZJU09 开头，后接九位数字")
        if book["id"] in ids:
            raise ValueError(f"{path}.id 重复，复本应合并到同一书目的 copies")
        ids.add(book["id"])
        if not book["title"]:
            raise ValueError(f"{path}.title 不能为空")
        if book["category"] not in {"摄影", "延伸"}:
            raise ValueError(f"{path}.category 仅允许摄影或延伸")
        if book["year"] and not re.fullmatch(r"[0-9]{4}", book["year"]):
            raise ValueError(f"{path}.year 应为四位数字或空字符串")
        if book["isbn"] and not re.fullmatch(r"[0-9]{9}[0-9Xx]|[0-9]{13}", book["isbn"]):
            raise ValueError(f"{path}.isbn 应为 ISBN-10、ISBN-13 或空字符串")
        for j, item in _records(book["copies"], f"{path}.copies"):
            _validate_copy(item, f"{path}.copies[{j}]")
    return data
