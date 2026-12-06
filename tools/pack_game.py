"""Build the standalone game from the browser entry point without network dependencies."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
import re
import base64
import json

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
page = (dist / "index.html").read_text()
media_types = {".wav": "audio/wav", ".webp": "image/webp"}
def embedded_media(match):
    source = dist / urlsplit(match[1]).path
    data = base64.b64encode(source.read_bytes()).decode("ascii")
    return f'data-src="data:{media_types[source.suffix]};base64,{data}"'
page = re.sub(r'data-src="([^"]+)"', embedded_media, page)
scripts = re.findall(r'<script src="([^"]+)" defer></script>', page)
bundled = []
for source in scripts:
    code = (dist / urlsplit(source).path).read_text()
    if source == "vendor/three.min.js":
        code = "/*\n" + (dist / "vendor/THREE-LICENSE.txt").read_text() + "\n*/\n" + code
    if "</script" in code.lower():
        raise ValueError(f"Unexpected closing script tag in {source}")
    bundled.append("<script>\n" + code + "\n</script>")
page = re.sub(r'<script src="[^"]+" defer></script>\n', "", page)
page = re.sub(r'<link rel="stylesheet" href="ink/play\.css(?:\?[^"]*)?">',
              lambda _: "<style>\n" + (dist / "ink/play.css").read_text() + "\n</style>", page)
# Embed the exact MP3 files so file:// play never needs a fetch or a server.
samples = sorted((dist / "sound").glob("*.mp3"))
bank = {p.stem: base64.b64encode(p.read_bytes()).decode("ascii") for p in samples}
expected = {f"tw{i}" for i in range(1, 27)} | {f"back_tr{i}" for i in range(1, 5)}
# Element sound effects: the cuts element-voices.js lists in its sources table.
expected |= set(re.findall(r"\b(sel_\w+):", (dist / "ink/element-voices.js").read_text()))
if bank.keys() != expected:
    raise ValueError("Incomplete sample bank: " + ", ".join(sorted(bank.keys() ^ expected)))
bundled.insert(0, '<script type="application/json" id="stroke-bank">' + json.dumps(bank, separators=(",", ":")) + "</script>")
page = page.replace("</body>", "\n".join(bundled) + "\n</body>")
class EmbeddedOnly(HTMLParser):
    def handle_starttag(self, tag, attrs):
        if any(key in ("src", "href") for key, value in attrs):
            raise ValueError(f"Unbundled resource on <{tag}>")
EmbeddedOnly().feed(page)
destination = root / "Yonaki.html"
temporary = destination.with_suffix(".tmp")
temporary.write_text(page)
temporary.replace(destination)
print(destination.stat().st_size, "bytes")
