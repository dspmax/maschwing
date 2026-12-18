"""Produce one portable HTML file from the synthetic browser application."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"

def build():
    html = (WEB / "index.html").read_text(encoding="utf8")
    scripts = []
    def collect(match):
        source = (WEB / match.group(1)).read_text(encoding="utf8")
        if "</script" in source.lower():
            raise ValueError("Embedded script terminator")
        scripts.append("<script>\n" + source + "\n</script>")
        return ""
    html = re.sub(r'<script defer src="([a-z]+\.js)"></script>', collect, html)
    css = (WEB / "style.css").read_text(encoding="utf8")
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>" + css + "</style>")
    if not scripts or "script defer" in html or "function demoCard()" not in scripts[0]:
        raise ValueError("Unexpected demo asset layout")
    return html.replace("</body>", "\n".join(scripts) + "\n</body>")

if __name__ == "__main__":
    path = ROOT / "Maschwing-Demo.html"
    path.write_text(build(), encoding="utf8")
    print(path)
