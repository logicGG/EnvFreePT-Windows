"""Render the project's controlled Markdown subset as offline, scriptless HTML."""

import base64
import html
import posixpath
import re

from package_spec import VERSION, require

PAGES = [
    "docs/README.md",
    "docs/quickstart.md",
    "docs/user-guide.md",
    "docs/profiles.md",
    "docs/validation.md",
    "docs/standards.md",
    "docs/formats.md",
    "docs/security.md",
    "docs/troubleshooting.md",
    "docs/acceptance.md",
    "docs/build.md",
    "docs/architecture.md",
    "docs/maintenance.md",
    "README.md",
    "CHANGELOG.md",
    "CONTRIBUTING.md",
    "SECURITY.md",
]
TOC = {path: "chapter-" + str(i + 1) for i, path in enumerate(PAGES)}
STYLE = """
*{box-sizing:border-box}html{scroll-padding-top:26px}body{margin:0;color:#152e42;background:#f3f6fa;font:15px/1.85 "Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;overflow-wrap:anywhere}nav{background:#13293d;color:#efffff;position:fixed;left:0;top:0;bottom:0;width:252px;padding:28px 17px;overflow:auto}nav b{font:700 22px "Segoe UI",sans-serif;display:block;padding:0 8px 9px}nav small{display:block;padding:0 8px 18px;color:#92babb}nav a{display:block;color:#d7e3ed;text-decoration:none;border-radius:6px;padding:6px 8px;font-size:14px}nav a:hover,nav a:focus-visible{background:#1e524e;color:white}nav span{font:13px monospace;color:#7fc5b7;padding-right:10px}main{margin-left:252px;padding:28px 4vw 64px;max-width:1260px}article{background:white;margin:0 auto 26px;padding:32px 38px;border-radius:12px;border:1px solid #dde5ed}article:target{border-color:#479b92}h1,h2,h3{line-height:1.5;margin:1.55em 0 .55em;break-after:avoid}h1{margin-top:10px;font-size:28px}h2{font-size:21px;border-top:1px solid #dce6ed;padding-top:18px}h3{font-size:17px}article>small{font-weight:650;color:#08766b}a{color:#076d63;text-underline-offset:3px}code,pre{font:13px/1.7 "Cascadia Mono",Consolas,monospace;white-space:pre-wrap}p,ul,ol{margin:.65em 0}pre,code{background:#f2f6f8;border-radius:4px}code{padding:2px 4px}pre{padding:15px;background:#13293d;color:#dff6f6;break-inside:avoid}ul,ol{padding-left:1.7em}li{margin:6px 0}table{border-collapse:collapse;width:100%;margin:18px 0;font-size:14px}th,td{vertical-align:top;text-align:left;padding:9px;border-bottom:1px solid #dce6ed}th{background:#eaf3f4}tr{break-inside:avoid}img{display:block;width:100%;max-height:850px;object-fit:contain;margin-top:18px;border:1px solid #dce6ed;border-radius:7px}
@media screen and (max-width:980px){nav{position:static;width:auto;padding:20px}nav a{display:inline-block}main{margin:0;padding:10px}article{padding:18px 16px}table{display:block;overflow:auto}th,td{min-width:110px}h1{font-size:23px}}
@page{size:A4;margin:16mm;@bottom-left{content:"EnvFreePT   /   使用与维护手册";font:10px sans-serif}@bottom-right{content:counter(page) "  /  " counter(pages);font:10px sans-serif}}
@media print{nav{display:none}main{padding:0;margin:0}body{font-size:12px;background:white}article{padding:0;margin:0;border:0;break-before:page}article:first-child{break-before:auto}h1{font-size:23px}h2{font-size:17px}h3{font-size:15px}table,code,pre{font-size:11px}pre{background:#f1f5f7;color:#13293d}th,td{padding:5px}a{text-decoration:none}img{max-height:210mm;break-inside:avoid}}
"""
esc = html.escape
MARKUP = re.compile(r"`([^`]+)`|\*\*([^*]+)\*\*|(!?)\[([^\]]+)\]\(([^)\s]+)\)")


def inline(line, current, files):
    out = []
    pos = 0
    for m in MARKUP.finditer(line):
        out.append(esc(line[pos : m.start()]))
        pos = m.end()
        code, strong, img, label, url = m.groups()
        if code:
            out.append("<code>" + esc(code) + "</code>")
        elif strong:
            out.append("<strong>" + esc(strong) + "</strong>")
        else:
            if url.startswith("https://"):
                require(not img, "No remote images allowed")
                dest = url
            else:
                path = posixpath.normpath(
                    posixpath.join(posixpath.dirname(current), url)
                )
                require(
                    path in files or any(k.startswith(path + "/") for k in files),
                    f"Unknown local link: {url}",
                )
                dest = "#" + TOC[path] if path in TOC else path
            if img:
                require(
                    dest.startswith("docs/images/") and dest.endswith(".jpg"),
                    "Only shipped screenshots are embedded",
                )
                b64 = base64.b64encode(files[dest]).decode("ascii")
                out.append(
                    f'<img alt="{esc(label)}" src="data:image/jpeg;base64,{b64}">'
                )
            else:
                out.append(f'<a rel="noreferrer" href="{esc(dest)}">{esc(label)}</a>')
    return "".join(out) + esc(line[pos:])


def chapter(path, files):
    lines = files[path].decode().splitlines()

    def render(text):
        return inline(text, path, files)

    require(lines and lines[0].startswith("# "), f"No heading in {path}")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        i += 1
        if not line:
            continue
        if line.startswith("```"):
            start = i
            while i < len(lines) and lines[i].strip() != "```":
                i += 1
            require(i < len(lines), "Unclosed code fence")
            out.append("<pre>" + esc("\n".join(lines[start:i])) + "</pre>")
            i += 1
        elif line.startswith("|"):
            rows = [line]
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(lines[i])
                i += 1
            require(len(rows) >= 2 and "---" in rows[1], f"Bad table in {path}")
            out.append("<table>")
            for n, row in enumerate(rows):
                if n == 1:
                    continue
                tag = "th" if n == 0 else "td"
                if n == 0:
                    out.append("<thead>")
                else:
                    require(
                        row.count("|") == rows[0].count("|"),
                        f"Check table width in {path}",
                    )
                out.append(
                    "<tr>"
                    + "".join(
                        f"<{tag}>{render(c.strip())}</{tag}>"
                        for c in row[1:-1].split("|")
                    )
                    + "</tr>"
                )
                if n == 0:
                    out.append("</thead><tbody>")
            out.append("</tbody></table>")
        elif m := re.match(r"^(#{1,3}) (.+)", line):
            level = len(m[1])
            out.append(f"<h{level}>{render(m[2])}</h{level}>")
        elif re.match(r"^(?:- |\d+\. )", line):
            tag = "ul" if line.startswith("- ") else "ol"
            pattern = r"^- " if tag == "ul" else r"^\d+\. "
            i -= 1
            out.append("<" + tag + ">")
            while i < len(lines) and re.match(pattern, lines[i]):
                out.append("<li>" + render(re.sub(pattern, "", lines[i])) + "</li>")
                i += 1
            out.append("</" + tag + ">")
        else:
            out.append("<p>" + render(line) + "</p>")
    return lines[0][2:], "\n".join(out)


def manual(files):
    require(
        set(PAGES) == {n for n in files if n.endswith(".md")},
        "Update the manual chapter list",
    )
    nav = []
    articles = []
    for number, path in enumerate(PAGES, 1):
        title, body = chapter(path, files)
        nav.append(f'<a href="#{TOC[path]}"><span>{number:02}</span>{esc(title)}</a>')
        articles.append(
            f'<article id="{TOC[path]}"><small>EnvFreePT　/　{number:02}　 ·　v{VERSION}</small>{body}</article>'
        )
    top = f"""<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>EnvFreePT 使用与维护手册　v{VERSION}</title><style>{STYLE}</style></head>
<body><nav aria-label="手册目录"><b>EnvFreePT</b><small>使用与维护手册　v{VERSION}</small>"""
    return (
        top
        + "".join(nav)
        + "</nav><main>"
        + "".join(articles)
        + "</main></body></html>\n"
    ).encode()
