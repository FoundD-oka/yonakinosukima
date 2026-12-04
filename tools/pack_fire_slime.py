"""Build the standalone game from the browser entry point without network dependencies."""
from pathlib import Path
from html.parser import HTMLParser
import re

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
page = (dist / "index.html").read_text()
scripts = re.findall(r'<script src="([^"]+)" defer></script>', page)
bundled = []
for source in scripts:
    code = (dist / source).read_text()
    if source == "vendor/three.min.js":
        code = "/*\n" + (dist / "vendor/THREE-LICENSE.txt").read_text() + "\n*/\n" + code
    if "</script" in code.lower():
        raise ValueError(f"Unexpected closing script tag in {source}")
    bundled.append("<script>\n" + code + "\n</script>")
page = re.sub(r'<script src="[^"]+" defer></script>\n', "", page)
page = page.replace('<link rel="stylesheet" href="ink/play.css">', "<style>\n" + (dist / "ink/play.css").read_text() + "\n</style>")
page = page.replace("</body>", "\n".join(bundled) + "\n</body>")
class EmbeddedOnly(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if any(key in ("src", "href") for key, value in attrs):
            raise ValueError(f"Unbundled resource on <{tag}>")
EmbeddedOnly().feed(page)
destination = root / "FireSlime.html"
temporary = destination.with_suffix(".tmp")
temporary.write_text(page)
temporary.replace(destination)
print(destination.stat().st_size, "bytes")
