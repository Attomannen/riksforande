"""Optional provenance audit. Run from repository root with pypdf 6.21.4."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import time
import unicodedata
from pypdf import PdfReader

root = Path("lab")
root.mkdir(exist_ok=True)
records = []

def pdf(name, url):
    path = root / (name + ".pdf")
    if not path.exists():
        time.sleep(0.6)
        subprocess.run(["curl", "-fsSL", "--max-time", "60", url, "-o", str(path)], check=True)
    return PdfReader(path), hashlib.sha256(path.read_bytes()).hexdigest()

def store(group, split, source, digest, page, text):
    text = " ".join(unicodedata.normalize("NFKC", text).split())
    assert len(text.split()) >= 60
    records.append(dict(group=group, split=split, url=source, sha256=digest, page=page, text=text))

towns = "Ale Mark Vara Boden Solna Kalmar Borgholm Lund Landskrona Kiruna Uppsala Stockholm Falun Sala Skara Karlstad Mora Karlskrona Halmstad Motala Hudiksvall Haninge Huddinge Nacka Kumla Lulea Ystad Lerum Eslov Bollnas".split()
for i, town in enumerate(towns):
    url = f"https://www.kolada.se/wp-content/uploads/2025/11/laget_i_{town}_2025.pdf"
    doc, digest = pdf(town, url)
    page = doc.pages[1].extract_text()
    assert "Texten är författad av en AI" in page and "i slutet av rapporten." in page
    text = page.split("i slutet av rapporten.")[1].split("Texten är författad av en AI")[0]
    store("Kolada", "train" if i < 15 else "dev" if i < 20 else "test", url, digest, 2, text)

url = "https://www.digg.se/download/18.129a4fef1939e2e1c1f1993f/1678968405998/DIGG-reflekterar%20utg%C3%A5va%202.pdf"
doc, digest = pdf("digg", url)
for i in range(10,24):
    page = doc.pages[i].extract_text()
    for m in re.finditer(r"Svar (?:februari 2023|december 2022):",page):
        tail = re.split(r"Fråga:|Svar (?:februari|december)|Reflektion|Kommentar",page[m.end():])[0]
        words = re.sub(r"([a-zåäö])- *\n([a-zåäö])",r"\1\2",tail).split()
        if len(words) >= 60:
            store("Digg", "test", url, digest, i+1, " ".join(words[:60]))

url = "https://nynashamn.se/download/18.107a2cc8196fc566a8a37f41/1748335725566/2025-05-22-Protokoll-Kommunstyrelsen.pdf"
doc, digest = pdf("nynas", url)
page = doc.pages[30].extract_text()
assert "Sammanfattningen är AI-genererad av ChatGPT" in page
store("Nynäshamn", "test", url, digest, 31, page.split("Sammanfattning")[1].split("Bakgrund")[0].strip().rstrip("1"))

url = "https://utveckling.regionorebrolan.se/globalassets/media/dokument/regional-utveckling/rapporter/2025-rapporter-ru/slutrapport--ny-overenskommelse-for-halso--och-sjukvard-i-hemmet.pdf"
doc, digest = pdf("orebro", url)
page = doc.pages[3].extract_text()
assert "Sammanfattningen är AI-genererad med efterföljande redigering" in page
store("Örebro (redigerad)", "test", url, digest, 4, page.split("1. Sammanfattning")[1].split("Sammanfattningen är AI-genererad")[0])
(root / "sources.json").write_text(json.dumps(records,ensure_ascii=False),encoding="utf8")
print(len(records), "labelled texts")
