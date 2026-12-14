# 海宁馆摄影书架

[在线逛书架](https://thezsc.github.io/haining-photo-shelf/) · [下载离线 HTML](https://github.com/THEzsc/haining-photo-shelf/releases/latest/download/haining-photo-shelf.html) · [查看书目数据](data/catalog.json) · [反馈错漏](https://github.com/THEzsc/haining-photo-shelf/issues)

在浙江大学海宁国际分馆三楼走到最后一排，你会看到一架大开本的摄影书。想从这里开始，可以直接打开 [三楼 D 区 33B](https://thezsc.github.io/haining-photo-shelf/#33B)，翻翻《日本摄影书 101》或 Joel Meyerowitz 的 *Where I Find Myself*。想多逛几架，再去 [27B](https://thezsc.github.io/haining-photo-shelf/#27B) 和 [28A](https://thezsc.github.io/haining-photo-shelf/#28A)。

![海宁馆摄影书架首页，左侧按楼层选架，右侧显示各层的书名、索书号及馆藏入口](assets/shelf.png)

## 带着书单进馆

1. 在电脑左侧或手机的「全部位置」里选书架。架标 **33B 4-2** 对应 33B 第 4 列第 2 层，再用索书号核对书脊。网页版可以直接分享选中的摄影书架链接。
2. 搜书名、作者、主题、ISBN 或索书号。用空格组合关键词，或者点「随机一本」从当前结果里挑一本，优先抽取还没读过的书。
3. 点书签加入「想读」，展开书名查看所有卷册、标记「读过」。去借之前，点「查馆藏」核实位置和借阅状态。
4. 「导出书单」生成当前筛选结果的 CSV，包含阅读状态。「说明与备份」可在设备之间导入和导出 JSON 阅读记录。

在线版和离线版使用相同的单文件网页。下载后直接用浏览器打开即可，查询馆方目录时需要联网。无需登录，网页没有分析脚本，也不会把搜索词和阅读记录发往服务器。阅读标记存于当前浏览器的本地存储，换浏览器、移动文件或清理数据前建议先备份。导入时合并相同书目号，冲突时采用备份中的值。

## 这份书目覆盖多少书

截至 **2026 年 12 月 14 日**，按馆藏书目号去重，同一书目的复本和分卷分别计册。

| 范围 | 书目 | 单册 | 内容 |
| --- | ---: | ---: | --- |
| 摄影书 | 397 | 413 | 摄影集、摄影史、摄影师、器材、拍摄与后期 |
| 延伸阅读 | 141 | 145 | 电影摄影、光学成像、图像工具、跨领域图册等 |

摄影书中有 392 册查到架位，其余 21 册列入「未定位」，仍可按索书号查询。三楼 33B 有 47 条摄影书目、51 册。

书目和单册事实来自[浙江大学图书馆馆藏目录](https://opac.zju.edu.cn/F/)。先查中图分类号和索书号 J4、TB8，再用「摄影」「影集」「照片」、photography、photobook 等词补查题名、主题和相关字段，按单册所属馆藏地筛选海宁国际分馆。架位使用馆方盘点信息。找书方法可参考[海宁馆借阅指南](https://lib.intl.zju.edu.cn/zh-hans/using-the-library/book-borrowing)。

这是独立整理的非官方快照。主题、关键词和部分题名整理使用了 AI 辅助，可能有漏收或归类错误。中文库和西文库指书目来源库，个别书的实际语种可能不同。借还、上新和移架不会自动同步。

## 本地开发

需要 Python 3.10 或更新版本。构建与单元测试只使用标准库。

```sh
git clone https://github.com/THEzsc/haining-photo-shelf.git
cd haining-photo-shelf
python3 -m unittest discover -s tests
python3 tools/build.py
python3 tools/build.py --check
```

用浏览器打开 `dist/haining-photo-shelf.html`。也可以运行 `python3 -m http.server 8000 --directory docs`，然后访问 [localhost:8000](http://localhost:8000/)。

- `src/` 存放 HTML 模板、CSS 和原生 JavaScript。
- [data/catalog.json](data/catalog.json) 存放可编辑的书目和复本。字段见[书目说明](data/README.md)。
- `tools/catalog.py` 检查字段、书目号、馆藏地和常见隐私信息。`tools/build.py` 在本地合并页面，不向馆方发起请求。
- `docs/index.html` 供 GitHub Pages 发布，与离线 HTML 内容一致。修改源码或数据后请重新生成页面，并随改动提交。在 GitHub 上也可通过 Actions 手动运行「Check catalog and site」，执行单元测试、JavaScript 语法检查和页面一致性检查。

## 纠错与许可

欢迎通过 [Issues](https://github.com/THEzsc/haining-photo-shelf/issues) 提交书名、索书号、核对日期和修正建议，也可以直接提 Pull Request。请勿附带借阅记录、读者信息或带登录状态的链接。

项目代码采用 [MIT 许可证](LICENSE)。馆藏事实与第三方资料的来源见上文，MIT 许可仅适用于项目代码。仓库不提供图书正文、封面、私人照片或借阅记录。
