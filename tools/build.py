"""把页面、样式、书目和脚本合成可离线打开的 HTML。"""

import argparse
import json
from pathlib import Path
import re
import sys

if __package__:
    from .catalog import validate
else:  # python3 tools/build.py
    from catalog import validate


ROOT = Path(__file__).resolve().parents[1]
PAGE = Path("docs/index.html")
DOWNLOAD = Path("dist/haining-photo-shelf.html")


def inline_json(data) -> str:
    """保留可读的中西文，并防止书目文字提前关闭 script 元素。"""
    text = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    return text.translate(str.maketrans({
        "<": r"\u003c", ">": r"\u003e", "&": r"\u0026",
        "\u2028": r"\u2028", "\u2029": r"\u2029",
    }))


def render(root: Path = ROOT) -> bytes:
    """校验所有输入后生成确定的 UTF-8 字节，不写入文件。"""
    src = root / "src"
    template = (src / "index.html").read_text(encoding="utf-8")
    css = (src / "styles.css").read_text(encoding="utf-8")
    js = (src / "app.js").read_text(encoding="utf-8")
    data = json.loads((root / "data/catalog.json").read_text(encoding="utf-8"))
    validate(data)

    blocks = {
        "<!-- STYLES -->": f"<style>{css}</style>",
        "<!-- DATA -->": f'<script type="application/json" id="catalog">{inline_json(data)}</script>',
        "<!-- SCRIPT -->": f"<script>{js}</script>",
    }
    for marker in blocks:
        if template.count(marker) != 1:
            raise ValueError(f"src/index.html 中的 {marker} 必须恰好出现一次")

    # 只扫描原始模板一次，避免二次替换插入内容里的标记或反斜杠。
    pattern = "|".join(map(re.escape, blocks))
    page = re.sub(pattern, lambda match: blocks[match[0]], template)
    return page.encode("utf-8")


def main(argv=None, *, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="仅检查 docs/index.html 是否与源码一致，不写入文件")
    args = parser.parse_args(argv)
    try:
        page = render(root)
        if args.check:
            target = root / PAGE
            if not target.is_file() or target.read_bytes() != page:
                print("docs/index.html 缺失或过期，请运行 python3 tools/build.py", file=sys.stderr)
                return 1
            print("docs/index.html 与源码一致")
            return 0

        for path in (PAGE, DOWNLOAD):
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(page)
            print(f"已生成 {path.as_posix()}")
        return 0
    except (OSError, ValueError) as error:
        print(f"构建失败，{error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
