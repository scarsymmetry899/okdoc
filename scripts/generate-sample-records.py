#!/usr/bin/env python3
"""Generate synthetic example records for OkDoc.

Radiographs are drawn in this script. They are not photographs and not
copied from an atlas. Paper documents are printout-style images whose
visible values match a text chunk stored inside the PNG. The app parser
reads that chunk when Gemini vision is unavailable.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from PIL.PngImagePlugin import PngInfo

ROOT = Path(__file__).resolve().parents[1] / "sample-records"
FONT = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_B = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
MARK = "SAMPLE / EXAMPLE – not a real medical record"

LAB = "Setu Path Laboratory"
LAB_LINE = "Banjara Hills, Hyderabad · A fictional laboratory for OkDoc examples"
PATHOL = "Dr. Farhan Qureshi, MD (Pathology) · Example reg. EX-2009-22881"
RADIO = "Dr. Leela Iyer, MD (Radio-diagnosis) · Example reg. EX-2011-33410"
PHARM = "Meadow Chemists"
PHARM_LINE = "Road No. 12, Jubilee Hills, Hyderabad · Fictional pharmacy · GSTIN 36EXAMPLE0000A1Z5"
CLINIC = "Swasthya OPD & Tele-Clinic"
DOCTOR = "Dr. Arvind Kulkarni, MD (Internal Medicine) · Example reg. EX-2008-19234"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_B if bold else FONT, size)


def save(img: Image.Image, name: str, plain: str) -> None:
    meta = PngInfo()
    meta.add_text("okdoc-document-text", plain)
    img.save(ROOT / name, format="PNG", optimize=True, pnginfo=meta)


def banner(draw: ImageDraw.ImageDraw, width: int) -> None:
    draw.rectangle((0, 0, width, 36), fill=(185, 28, 28))
    draw.text((16, 8), MARK, font=font(16, True), fill=(255, 255, 255))


def paper(height: int = 1040) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGB", (780, height), (248, 246, 240))
    draw = ImageDraw.Draw(img)
    banner(draw, 780)
    draw.rectangle((18, 48, 762, height - 18), outline=(203, 213, 225))
    return img, draw


def footer_note(draw: ImageDraw.ImageDraw, y: int, who: str) -> None:
    draw.line((36, y, 744, y), fill=(148, 163, 184), width=1)
    draw.text((36, y + 12), "Authorised signatory (example only)", font=font(12), fill=(100, 116, 139))
    draw.text((36, y + 32), who, font=font(14, True), fill=(15, 23, 42))
    draw.text((36, y + 56), MARK, font=font(12, True), fill=(185, 28, 28))


def lab_page(title: str, patient: str, meta: str, plain: str, impression: str) -> Image.Image:
    rows = []
    for line in plain.splitlines():
        if line.startswith("LAB:"):
            name, value, unit, ref, flag = [p.strip() for p in line[4:].split("|")]
            rows.append((name, value, unit, ref, flag))
    height = 420 + len(rows) * 36
    img, draw = paper(height)
    draw.rectangle((18, 48, 762, 132), fill=(15, 76, 129))
    draw.text((36, 60), LAB, font=font(26, True), fill=(255, 255, 255))
    draw.text((36, 96), LAB_LINE, font=font(13), fill=(219, 234, 254))
    draw.text((36, 152), title, font=font(20, True), fill=(15, 23, 42))
    draw.text((36, 184), patient, font=font(15, True), fill=(30, 41, 59))
    draw.text((36, 208), meta, font=font(13), fill=(71, 85, 105))
    y = 248
    draw.rectangle((36, y, 744, y + 28), fill=(226, 232, 240))
    for x, label in ((44, "TEST"), (340, "RESULT"), (470, "UNIT"), (560, "REFERENCE")):
        draw.text((x, y + 6), label, font=font(12, True), fill=(51, 65, 85))
    y += 28
    for name, value, unit, ref, flag in rows:
        abnormal = flag in {"high", "low"}
        if abnormal:
            draw.rectangle((36, y, 744, y + 34), fill=(254, 226, 226))
        color = (185, 28, 28) if abnormal else (15, 23, 42)
        draw.text((44, y + 8), name, font=font(14), fill=(15, 23, 42))
        shown = f"{value}  {flag.upper()}" if abnormal else value
        draw.text((340, y + 8), shown, font=font(14, True), fill=color)
        draw.text((470, y + 8), unit, font=font(13), fill=(71, 85, 105))
        draw.text((560, y + 8), ref, font=font(13), fill=(71, 85, 105))
        y += 34
    y += 16
    draw.text((36, y), "Impression", font=font(13, True), fill=(15, 76, 129))
    draw.text((36, y + 22), impression, font=font(14), fill=(30, 41, 59))
    footer_note(draw, y + 70, PATHOL)
    return img


def letterhead(title: str, patient: str, meta: str, height: int = 980) -> tuple[Image.Image, ImageDraw.ImageDraw, int]:
    img, draw = paper(height)
    draw.rectangle((18, 48, 762, 150), fill=(15, 76, 129))
    draw.text((36, 62), CLINIC, font=font(24, True), fill=(255, 255, 255))
    draw.text((36, 96), DOCTOR, font=font(13), fill=(219, 234, 254))
    draw.text((36, 116), "Mon–Sat · 10:00 AM – 1:30 PM OPD · Fictional clinic", font=font(12), fill=(191, 219, 254))
    draw.text((36, 170), title, font=font(20, True), fill=(15, 23, 42))
    draw.text((36, 204), patient, font=font(15, True), fill=(30, 41, 59))
    draw.text((36, 228), meta, font=font(13), fill=(71, 85, 105))
    return img, draw, 268


def rx_page(patient: str, meta: str, plain: str, advice: str) -> Image.Image:
    meds = []
    for line in plain.splitlines():
        if line.startswith("MEDICINE:"):
            meds.append([p.strip() for p in line[9:].split("|")])
    img, draw, y = letterhead("Previous prescription", patient, meta, 360 + len(meds) * 78)
    draw.text((36, y), "Rx", font=font(28, True), fill=(15, 76, 129))
    y += 42
    for name, dose, freq, duration, _cost in meds:
        draw.text((36, y), name, font=font(16, True), fill=(15, 23, 42))
        draw.text((36, y + 24), f"{dose}   ·   {freq}   ·   {duration}", font=font(14), fill=(51, 65, 85))
        y += 64
    draw.text((36, y + 8), "Advice", font=font(13, True), fill=(15, 76, 129))
    draw.text((36, y + 30), advice, font=font(14), fill=(30, 41, 59))
    footer_note(draw, y + 80, DOCTOR)
    return img


def bill_page(patient: str, meta: str, plain: str) -> Image.Image:
    rows = []
    for line in plain.splitlines():
        if line.startswith("MEDICINE:"):
            rows.append([p.strip() for p in line[9:].split("|")])
    img, draw = paper(420 + len(rows) * 64)
    draw.rectangle((18, 48, 762, 140), fill=(6, 95, 70))
    draw.text((36, 62), PHARM, font=font(26, True), fill=(255, 255, 255))
    draw.text((36, 98), PHARM_LINE, font=font(12), fill=(209, 250, 229))
    draw.text((36, 160), "Pharmacy bill / tax invoice (example)", font=font(18, True), fill=(15, 23, 42))
    draw.text((36, 190), patient, font=font(15, True), fill=(30, 41, 59))
    draw.text((36, 214), meta, font=font(13), fill=(71, 85, 105))
    y = 258
    draw.rectangle((36, y, 744, y + 28), fill=(226, 232, 240))
    for x, label in ((44, "ITEM"), (360, "BATCH / EXP"), (560, "MRP"), (660, "GST")):
        draw.text((x, y + 6), label, font=font(12, True), fill=(51, 65, 85))
    y += 36
    total = 0.0
    for name, _dose, _freq, _dur, cost in rows:
        amount = float(cost.replace("Rs", "").strip())
        total += amount
        batch = "B" + str(2400 + int(amount))[-4:]
        draw.text((44, y), name, font=font(14, True), fill=(15, 23, 42))
        draw.text((360, y), f"{batch} · exp 08/2027", font=font(13), fill=(71, 85, 105))
        draw.text((560, y), f"Rs {amount:.0f}", font=font(14, True), fill=(15, 23, 42))
        draw.text((660, y), "12%", font=font(13), fill=(71, 85, 105))
        y += 48
    gst = round(total * 12 / 112, 2)
    draw.line((36, y, 744, y), fill=(148, 163, 184))
    draw.text((44, y + 14), f"GST included (12%): Rs {gst:.2f}", font=font(13), fill=(71, 85, 105))
    draw.text((520, y + 10), f"Total  Rs {total:.0f}", font=font(18, True), fill=(6, 95, 70))
    footer_note(draw, y + 56, "Cashier · Meadow Chemists (example)")
    return img


def prose_page(kind_title: str, patient: str, meta: str, paragraphs: list[str], signer: str, header: str, header_sub: str, color: tuple[int, int, int]) -> Image.Image:
    img, draw = paper(280 + len(paragraphs) * 78)
    draw.rectangle((18, 48, 762, 140), fill=color)
    draw.text((36, 62), header, font=font(24, True), fill=(255, 255, 255))
    draw.text((36, 98), header_sub, font=font(13), fill=(226, 232, 240))
    draw.text((36, 160), kind_title, font=font(20, True), fill=(15, 23, 42))
    draw.text((36, 194), patient, font=font(15, True), fill=(30, 41, 59))
    draw.text((36, 218), meta, font=font(13), fill=(71, 85, 105))
    y = 260
    for para in paragraphs:
        draw.text((36, y), para, font=font(15), fill=(30, 41, 59))
        y += 64
    footer_note(draw, y + 10, signer)
    return img


def chest_film(impression: str) -> Image.Image:
    w, h = 860, 1040
    rnd = random.Random(11)
    img = Image.new("L", (w, h), 16)
    px = img.load()
    for y in range(h):
        for x in range(w):
            dx = (x - w / 2) / (w / 2)
            dy = (y - h / 2) / (h / 2)
            vig = int(28 * (1 - min(1, (dx * dx + dy * dy) * 0.85)))
            px[x, y] = 10 + vig + rnd.randint(0, 18)
    base = img.filter(ImageFilter.GaussianBlur(1.2))
    overlay = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(overlay)
    # Lung fields
    d.ellipse((120, 180, 400, 760), fill=34)
    d.ellipse((460, 180, 740, 760), fill=34)
    # Heart (viewer left)
    d.ellipse((300, 430, 560, 760), fill=58)
    # Spine
    d.rectangle((400, 150, 460, 860), fill=78)
    # Clavicles
    d.arc((80, 120, 420, 280), 200, 350, fill=150, width=14)
    d.arc((440, 120, 780, 280), 190, 340, fill=150, width=14)
    # Ribs
    for i, top in enumerate(range(220, 700, 58)):
        shade = 132 - i * 4
        d.arc((90, top, 430, top + 120), 200, 350, fill=shade, width=7)
        d.arc((430, top, 770, top + 120), 190, 340, fill=shade, width=7)
    # Diaphragm
    d.arc((100, 680, 430, 900), 10, 170, fill=120, width=10)
    d.arc((430, 700, 780, 930), 10, 170, fill=120, width=10)
    d.text((70, 200), "R", font=font(28, True), fill=200)
    film = Image.composite(overlay, base, overlay.point(lambda p: 255 if p else 0))
    film = ImageEnhance.Contrast(film).enhance(1.15)
    rgb = Image.merge("RGB", (film, film, film))
    frame = Image.new("RGB", (w, h + 150), (10, 12, 16))
    frame.paste(rgb, (0, 0))
    d2 = ImageDraw.Draw(frame)
    d2.rectangle((0, 0, w, 36), fill=(185, 28, 28))
    d2.text((16, 8), MARK, font=font(16, True), fill=(255, 255, 255))
    d2.text((24, h + 16), "Setu Imaging · Chest PA · synthetic example, not a patient radiograph", font=font(16, True), fill=(226, 232, 240))
    d2.text((24, h + 48), impression, font=font(15), fill=(203, 213, 225))
    d2.text((24, h + 96), RADIO, font=font(13), fill=(148, 163, 184))
    return frame


def wrist_film(impression: str) -> Image.Image:
    w, h = 860, 1040
    rnd = random.Random(19)
    img = Image.new("L", (w, h), 14)
    px = img.load()
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            n = 12 + rnd.randint(0, 20)
            px[x, y] = n
            if x + 1 < w:
                px[x + 1, y] = n
            if y + 1 < h:
                px[x, y + 1] = n
                if x + 1 < w:
                    px[x + 1, y + 1] = n
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    overlay = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(overlay)
    # Radius and ulna
    d.polygon([(300, 40), (390, 40), (430, 620), (250, 640)], fill=168)
    d.polygon([(470, 40), (540, 50), (520, 600), (450, 620)], fill=150)
    # Fracture lucency across distal radius
    d.line((270, 560, 360, 500, 430, 545), fill=40, width=6)
    d.line((280, 575, 410, 530), fill=30, width=3)
    # Carpals
    for cx, cy, r in (
        (340, 700, 28),
        (400, 690, 24),
        (460, 720, 26),
        (370, 760, 22),
        (440, 770, 24),
        (400, 820, 20),
    ):
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=158)
    # Metacarpals
    for i, x0 in enumerate(range(250, 620, 70)):
        d.polygon([(x0, 860), (x0 + 28, 860), (x0 + 18, 1000), (x0 - 8, 1000)], fill=150)
    d.text((70, 80), "R", font=font(28, True), fill=210)
    film = Image.composite(overlay, img, overlay.point(lambda p: 255 if p else 0))
    rgb = Image.merge("RGB", (film, film, film))
    frame = Image.new("RGB", (w, h + 160), (10, 12, 16))
    frame.paste(rgb, (0, 0))
    d2 = ImageDraw.Draw(frame)
    d2.rectangle((0, 0, w, 36), fill=(185, 28, 28))
    d2.text((16, 8), MARK, font=font(16, True), fill=(255, 255, 255))
    d2.text((24, h + 16), "Setu Imaging · Right wrist AP · synthetic example", font=font(16, True), fill=(226, 232, 240))
    d2.text((24, h + 48), impression, font=font(15), fill=(203, 213, 225))
    d2.text((24, h + 100), RADIO, font=font(13), fill=(148, 163, 184))
    return frame


def block(doc_type: str, date: str, patient: str, body: str, action: str) -> str:
    return (
        f"{MARK}\n"
        f"DOCUMENT: {doc_type}\n"
        f"DATE: {date}\n"
        f"PATIENT: {patient}\n"
        f"{body.strip()}\n"
        f"ACTION: {action}\n"
    )


DOCS: list[dict] = []


def add(spec: dict, img: Image.Image, plain: str) -> None:
    save(img, spec["file"], plain)
    spec["plainText"] = plain
    DOCS.append(spec)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)

    ramesh_lab = block(
        "Lab report",
        "27 Nov 2026",
        "Ramesh Kumar, 54Y / M",
        """
LAB: HbA1c | 8.4 | % | < 7.0 | high
LAB: Fasting glucose | 164 | mg/dL | 70-100 | high
LAB: Serum creatinine | 0.98 | mg/dL | 0.7-1.3 | normal
LAB: LDL cholesterol | 118 | mg/dL | < 100 | high
IMPRESSION: Glycaemic control is above target. Kidney function is preserved.
""",
        "HbA1c 8.4% is high. Start Metformin as prescribed.",
    )
    add(
        {
            "id": "att-ramesh-lab",
            "patientId": "case-ramesh-kumar",
            "file": "ramesh-hba1c.png",
            "title": "HbA1c & Glycemic Profile (Nov 2026)",
            "kind": "lab_pdf",
            "testCategory": "diabetes_hba1c",
            "documentKind": "lab_report",
        },
        lab_page(
            "Glycaemic profile",
            "Patient: Ramesh Kumar · 54Y / M · Example record",
            "Collected 27 Nov 2026 · Reported 27 Nov 2026 · Sample ID EX-88421",
            ramesh_lab,
            "Glycaemic control is above target. Kidney function is preserved.",
        ),
        ramesh_lab,
    )

    ramesh_rx = block(
        "Prescription",
        "27 Nov 2026",
        "Ramesh Kumar",
        """
MEDICINE: Tab. Glycomet GP1 (Metformin 500 mg + Glimepiride 1 mg) | 1 tablet | 1-0-1 after food | 30 days | Rs 186
MEDICINE: Tab. Augmentin 625 mg | 1 tablet | 1-0-1 after food | 5 days | Rs 168
MEDICINE: Mupirocin 2% ointment | thin layer | 1-0-1 | 7 days | Rs 92
FOLLOW-UP: Thu, 3 Dec 2026 · 6:00 PM tele-consult
IMPRESSION: Diabetic foot ulcer care and glycaemic intensification.
""",
        "Start Metformin combination 1-0-1 as prescribed and complete the antibiotic course.",
    )
    add(
        {
            "id": "att-ramesh-rx",
            "patientId": "case-ramesh-kumar",
            "file": "ramesh-rx.png",
            "title": "Previous prescription · 27 Nov 2026",
            "kind": "prescription",
            "testCategory": "prescription",
            "documentKind": "prescription",
        },
        rx_page(
            "Ramesh Kumar · 54Y / M",
            "27 Nov 2026 · OPD · Example prescription",
            ramesh_rx,
            "Daily saline dressing. Soft footwear. Review Thursday 6 PM. Fever, pus, or spreading redness: come back the same day.",
        ),
        ramesh_rx,
    )

    ramesh_bill = block(
        "Pharmacy bill",
        "27 Nov 2026",
        "Ramesh Kumar",
        """
MEDICINE: Tab. Glycomet GP1 | 1 tablet | 1-0-1 | 30 days | Rs 186
MEDICINE: Tab. Augmentin 625 mg | 1 tablet | 1-0-1 | 5 days | Rs 168
MEDICINE: Mupirocin 2% ointment | thin layer | 1-0-1 | 7 days | Rs 92
""",
        "Bill matches the prescription. Dispense the 30-day glycaemic course.",
    )
    add(
        {
            "id": "att-ramesh-bill",
            "patientId": "case-ramesh-kumar",
            "file": "ramesh-bill.png",
            "title": "Pharmacy bill · Meadow Chemists",
            "kind": "lab_pdf",
            "testCategory": "pharmacy_bill",
            "documentKind": "pharmacy_bill",
        },
        bill_page("Ramesh Kumar · 54Y / M", "Bill EX-4418 · 27 Nov 2026 · Prescriber Dr. Arvind Kulkarni", ramesh_bill),
        ramesh_bill,
    )

    lakshmi_lab = block(
        "Lab report",
        "28 Nov 2026",
        "Lakshmi Devi, 42Y / F",
        """
LAB: TSH | 7.8 | µIU/mL | 0.4-4.2 | high
LAB: Free T4 | 1.02 | ng/dL | 0.8-1.8 | normal
LAB: Haemoglobin | 11.4 | g/dL | 12.0-15.0 | low
LAB: WBC | 7600 | /µL | 4000-11000 | normal
IMPRESSION: TSH is high with a normal Free T4. Haemoglobin is mildly low. White cells are not raised.
""",
        "TSH 7.8. Start Thyronorm 50 mcg as prescribed and repeat TSH in 6 weeks.",
    )
    add(
        {
            "id": "att-lakshmi-lab",
            "patientId": "case-lakshmi-devi",
            "file": "lakshmi-thyroid.png",
            "title": "Thyroid Profile & CBC (28 Nov 2026)",
            "kind": "lab_pdf",
            "testCategory": "thyroid",
            "documentKind": "lab_report",
        },
        lab_page(
            "Thyroid profile and CBC",
            "Patient: Lakshmi Devi · 42Y / F · Example record",
            "Collected 28 Nov 2026 · Sample ID EX-90211",
            lakshmi_lab,
            "TSH is high with a normal Free T4. Haemoglobin is mildly low. White cells are not raised.",
        ),
        lakshmi_lab,
    )

    lakshmi_rx = block(
        "Prescription",
        "28 Nov 2026",
        "Lakshmi Devi",
        """
MEDICINE: Tab. Thyronorm 50 mcg | 1 tablet | 1-0-0 empty stomach | 6 weeks | Rs 148
MEDICINE: Tab. Montair LC | 1 tablet | 0-0-1 after food | 7 days | Rs 112
FOLLOW-UP: Repeat TSH after 6 weeks, OPD 10:00 AM
IMPRESSION: Mild hypothyroidism and a dry cough.
""",
        "Start Thyronorm 50 mcg every morning, 45 minutes before tea.",
    )
    add(
        {
            "id": "att-lakshmi-rx",
            "patientId": "case-lakshmi-devi",
            "file": "lakshmi-rx.png",
            "title": "Previous prescription · thyroid and cough",
            "kind": "prescription",
            "testCategory": "prescription",
            "documentKind": "prescription",
        },
        rx_page(
            "Lakshmi Devi · 42Y / F",
            "28 Nov 2026 · OPD · Example prescription",
            lakshmi_rx,
            "Wait 45 minutes after Thyronorm before coffee or breakfast. Steam inhalation twice a day.",
        ),
        lakshmi_rx,
    )

    lakshmi_bill = block(
        "Pharmacy bill",
        "28 Nov 2026",
        "Lakshmi Devi",
        """
MEDICINE: Tab. Thyronorm 50 mcg | 1 tablet | 1-0-0 | 6 weeks | Rs 148
MEDICINE: Tab. Montair LC | 1 tablet | 0-0-1 | 7 days | Rs 112
""",
        "Dispense Thyronorm 50 mcg and the 7-day cough tablet.",
    )
    add(
        {
            "id": "att-lakshmi-bill",
            "patientId": "case-lakshmi-devi",
            "file": "lakshmi-bill.png",
            "title": "Pharmacy bill · Thyronorm and Montair LC",
            "kind": "lab_pdf",
            "testCategory": "pharmacy_bill",
            "documentKind": "pharmacy_bill",
        },
        bill_page("Lakshmi Devi · 42Y / F", "Bill EX-4502 · 28 Nov 2026", lakshmi_bill),
        lakshmi_bill,
    )

    ananya_lab = block(
        "Lab report",
        "2 Dec 2026",
        "Ananya Sharma, 29Y / F",
        """
LAB: Platelets day 4 | 82000 | /µL | 150000-450000 | low
LAB: Platelets day 7 | 168000 | /µL | 150000-450000 | normal
LAB: Hematocrit | 37.4 | % | 36-46 | normal
LAB: Dengue NS1 | Positive |  | Negative | high
IMPRESSION: Platelets have recovered from 82,000 to 1,68,000. Hematocrit is stable.
""",
        "Platelets have recovered to 1.68 lakh. Repeat CBC only if fever returns.",
    )
    add(
        {
            "id": "att-ananya-lab",
            "patientId": "case-ananya-sharma",
            "file": "ananya-cbc.png",
            "title": "Dengue Recovery & Platelet Trend (Day 7)",
            "kind": "lab_pdf",
            "testCategory": "blood_cbc",
            "documentKind": "lab_report",
        },
        lab_page(
            "Dengue recovery · platelet trend",
            "Patient: Ananya Sharma · 29Y / F · Example record",
            "Day 4 sample 28 Nov 2026 · Day 7 sample 2 Dec 2026 · Sample ID EX-77102",
            ananya_lab,
            "Platelets have recovered from 82,000 to 1,68,000. Hematocrit is stable. NS1 was positive on the first sample.",
        ),
        ananya_lab,
    )

    ananya_dc = block(
        "Discharge summary",
        "2 Dec 2026",
        "Ananya Sharma",
        """
IMPRESSION: Day 7 convalescent dengue. Afebrile for 72 hours. Fit for home care.
FOLLOW-UP: Tele-consult only if needed, within 1 week, 6:00 PM – 7:30 PM
MEDICINE: Cap. B-complex | 1 capsule | 1-0-0 after breakfast | 15 days | Rs 64
""",
        "Stop paracetamol unless fever returns. Avoid ibuprofen and aspirin.",
    )
    add(
        {
            "id": "att-ananya-discharge",
            "patientId": "case-ananya-sharma",
            "file": "ananya-discharge.png",
            "title": "Discharge advice · day 7 dengue",
            "kind": "lab_pdf",
            "testCategory": "other",
            "documentKind": "discharge_summary",
        },
        prose_page(
            "Discharge advice",
            "Ananya Sharma · 29Y / F",
            "2 Dec 2026 · Example summary",
            [
                "Day 7 after dengue. No fever for 72 hours.",
                "Platelets 82,000 on day 4, now 1,68,000. Hematocrit 37.4%.",
                "Home care: ORS, coconut water, light meals. Cap. B-complex 1-0-0 for 15 days.",
                "Come back the same day for vomiting, severe abdominal pain, bleeding, or dizziness.",
            ],
            DOCTOR,
            CLINIC,
            "Fictional discharge advice · not a hospital record",
            (15, 76, 129),
        ),
        ananya_dc,
    )

    fatima_plain = block(
        "X-ray",
        "4 Dec 2026",
        "Fatima Khan",
        """
IMPRESSION: Chest PA view. Lung fields are clear. No focal consolidation. No pleural effusion. Heart size is normal.
FOLLOW-UP: Repeat the film only if breathlessness returns.
""",
        "Chest X-ray is clear. No acute action.",
    )
    add(
        {
            "id": "att-demo-fatima-cxr",
            "patientId": "case-demo-fatima",
            "file": "fatima-chest-pa.png",
            "title": "Example · Chest X-ray PA view",
            "kind": "lab_pdf",
            "testCategory": "imaging_xray",
            "documentKind": "imaging_note",
        },
        chest_film("Impression: lungs clear, no consolidation, no pleural effusion."),
        fatima_plain,
    )

    harish_lab = block(
        "Lab report",
        "3 Dec 2026",
        "Harish Rao, 67Y / M",
        """
LAB: LDL cholesterol | 162 | mg/dL | < 100 | high
LAB: HDL cholesterol | 42 | mg/dL | > 40 | normal
LAB: Triglycerides | 168 | mg/dL | < 150 | high
IMPRESSION: LDL is high. Home blood pressure has been 148/92.
""",
        "LDL 162 mg/dL. Start Telma 40 mg each morning and repeat lipids in 6 weeks.",
    )
    add(
        {
            "id": "att-demo-harish-lipid",
            "patientId": "case-demo-harish",
            "file": "harish-lipid.png",
            "title": "Example · Lipid profile",
            "kind": "lab_pdf",
            "testCategory": "lipid_cardiac",
            "documentKind": "lab_report",
        },
        lab_page(
            "Lipid profile",
            "Patient: Harish Rao · 67Y / M · Example record",
            "Collected 3 Dec 2026 · Sample ID EX-66014",
            harish_lab,
            "LDL is high. Home blood pressure has been 148/92.",
        ),
        harish_lab,
    )

    harish_rx = block(
        "Prescription",
        "3 Dec 2026",
        "Harish Rao",
        """
MEDICINE: Tab. Telma 40 mg | 1 tablet | 1-0-0 in the morning | 30 days | Rs 215
FOLLOW-UP: Repeat lipid profile in 6 weeks
IMPRESSION: Essential hypertension with high LDL.
""",
        "Start Telma 40 mg every morning. Less salt. Walk daily.",
    )
    add(
        {
            "id": "att-demo-harish-rx",
            "patientId": "case-demo-harish",
            "file": "harish-rx.png",
            "title": "Previous prescription · Telma 40 mg",
            "kind": "prescription",
            "testCategory": "prescription",
            "documentKind": "prescription",
        },
        rx_page(
            "Harish Rao · 67Y / M",
            "3 Dec 2026 · OPD · Example prescription",
            harish_rx,
            "Check a home BP log. Come the same day for chest pain or BP above 180.",
        ),
        harish_rx,
    )

    harish_bill = block(
        "Pharmacy bill",
        "3 Dec 2026",
        "Harish Rao",
        """
MEDICINE: Tab. Telma 40 mg | 1 tablet | 1-0-0 | 30 days | Rs 215
""",
        "Dispense Telma 40 mg, 30 tablets, Rs 215.",
    )
    add(
        {
            "id": "att-demo-harish-bill",
            "patientId": "case-demo-harish",
            "file": "harish-bill.png",
            "title": "Pharmacy bill · Telma 40 mg",
            "kind": "lab_pdf",
            "testCategory": "pharmacy_bill",
            "documentKind": "pharmacy_bill",
        },
        bill_page("Harish Rao · 67Y / M", "Bill EX-2281 · 3 Dec 2026", harish_bill),
        harish_bill,
    )

    suresh_lab = block(
        "Lab report",
        "8 Dec 2026",
        "Suresh Patel, 62Y / M",
        """
LAB: Total bilirubin | 0.8 | mg/dL | 0.2-1.2 | normal
LAB: SGOT / AST | 32 | U/L | < 40 | normal
LAB: SGPT / ALT | 28 | U/L | < 41 | normal
IMPRESSION: Liver tests are within range on day 2 after laparoscopic cholecystectomy.
""",
        "Liver tests are normal. Fit to go home if the wound stays dry.",
    )
    add(
        {
            "id": "att-demo-suresh-lft",
            "patientId": "case-demo-suresh",
            "file": "suresh-lft.png",
            "title": "Example · Liver function test, post-cholecystectomy",
            "kind": "lab_pdf",
            "testCategory": "liver_kidney",
            "documentKind": "lab_report",
        },
        lab_page(
            "Liver function test",
            "Patient: Suresh Patel · 62Y / M · Example record",
            "Day 2 after laparoscopic cholecystectomy · 8 Dec 2026 · Sample ID EX-55190",
            suresh_lab,
            "Liver tests are within range on day 2 after laparoscopic cholecystectomy.",
        ),
        suresh_lab,
    )

    suresh_dc = block(
        "Discharge summary",
        "8 Dec 2026",
        "Suresh Patel",
        """
IMPRESSION: Day 2 after laparoscopic cholecystectomy. Afebrile, walking, wound dry. Fit for discharge.
MEDICINE: Tab. Pantoprazole 40 mg | 1 tablet | 1-0-0 before breakfast | 14 days | Rs 86
FOLLOW-UP: OPD review in 7 days, 10:00 AM
""",
        "Discharge home. Pantoprazole 40 mg each morning for 14 days. Review in 7 days.",
    )
    add(
        {
            "id": "att-demo-suresh-discharge",
            "patientId": "case-demo-suresh",
            "file": "suresh-discharge.png",
            "title": "Discharge summary · laparoscopic cholecystectomy",
            "kind": "lab_pdf",
            "testCategory": "other",
            "documentKind": "discharge_summary",
        },
        prose_page(
            "Discharge summary",
            "Suresh Patel · 62Y / M",
            "8 Dec 2026 · Example summary · Fictional nursing home",
            [
                "Procedure: laparoscopic cholecystectomy. Day 2.",
                "Afebrile, walking, soft diet, wound dry. Bilirubin 0.8, SGOT 32, SGPT 28.",
                "Go home with Tab. Pantoprazole 40 mg, 1-0-0, for 14 days.",
                "Return the same day for fever, jaundice, or severe abdominal pain. OPD in 7 days.",
            ],
            DOCTOR,
            "Setu Day Surgery · fictional",
            "Example discharge summary · not a hospital record",
            (15, 76, 129),
        ),
        suresh_dc,
    )

    suresh_bill = block(
        "Pharmacy bill",
        "8 Dec 2026",
        "Suresh Patel",
        """
MEDICINE: Tab. Pantoprazole 40 mg | 1 tablet | 1-0-0 | 14 days | Rs 86
""",
        "Dispense Pantoprazole 40 mg for 14 days, Rs 86.",
    )
    add(
        {
            "id": "att-demo-suresh-bill",
            "patientId": "case-demo-suresh",
            "file": "suresh-bill.png",
            "title": "Pharmacy bill · Pantoprazole",
            "kind": "lab_pdf",
            "testCategory": "pharmacy_bill",
            "documentKind": "pharmacy_bill",
        },
        bill_page("Suresh Patel · 62Y / M", "Bill EX-1904 · 8 Dec 2026", suresh_bill),
        suresh_bill,
    )

    kavitha_usg = block(
        "Ultrasound",
        "11 Dec 2026",
        "Kavitha Menon",
        """
IMPRESSION: Abdomen and pelvis ultrasound. A blind-ending, non-compressible tubular structure in the right iliac fossa, 8 mm, with surrounding fat stranding. Consistent with acute appendicitis. No free fluid.
FOLLOW-UP: Emergency theatre, OT-2.
""",
        "Ultrasound supports acute appendicitis. Keep nil by mouth and shift to OT-2.",
    )
    add(
        {
            "id": "att-demo-kavitha-usg",
            "patientId": "case-demo-kavitha",
            "file": "kavitha-usg.png",
            "title": "Ultrasound abdomen · acute appendicitis",
            "kind": "lab_pdf",
            "testCategory": "ultrasound",
            "documentKind": "imaging_note",
        },
        prose_page(
            "Ultrasound report",
            "Kavitha Menon · 49Y / F",
            "11 Dec 2026 · Example scan · Setu Imaging",
            [
                "Clinical note: right iliac fossa pain since dawn, one vomit.",
                "Finding: non-compressible blind-ending tubule, 8 mm, right iliac fossa.",
                "Surrounding fat is echogenic. No free fluid seen on this example scan.",
                "Impression: appearances support acute appendicitis. Surgical review now.",
            ],
            RADIO,
            "Setu Imaging · fictional",
            "Example ultrasound report · not a real scan",
            (30, 41, 59),
        ),
        kavitha_usg,
    )

    imran_lab = block(
        "Lab report",
        "1 Dec 2026",
        "Imran Qureshi, 41Y / M",
        """
LAB: Haemoglobin | 13.2 | g/dL | 13.0-17.0 | normal
LAB: WBC | 7600 | /µL | 4000-11000 | normal
LAB: Platelets | 240000 | /µL | 150000-450000 | normal
IMPRESSION: Blood counts are within the expected adult range.
""",
        "CBC is within range. No new medicine from this report.",
    )
    add(
        {
            "id": "att-demo-imran-cbc",
            "patientId": "case-demo-imran",
            "file": "imran-cbc.png",
            "title": "Example · Complete blood count",
            "kind": "lab_pdf",
            "testCategory": "blood_cbc",
            "documentKind": "lab_report",
        },
        lab_page(
            "Complete blood count",
            "Patient: Imran Qureshi · 41Y / M · Example record",
            "Collected 1 Dec 2026 · Sample ID EX-33018",
            imran_lab,
            "Blood counts are within the expected adult range.",
        ),
        imran_lab,
    )

    nandini_film = block(
        "X-ray",
        "9 Dec 2026",
        "Nandini Joshi",
        """
IMPRESSION: Right wrist AP. Extra-articular fracture of the distal radius with mild dorsal tilt. Ulna is intact. Carpal bones are aligned.
FOLLOW-UP: Plaster check and repeat film in 1 week.
""",
        "Distal radius fracture. Orthopaedic review and plaster check in 1 week.",
    )
    add(
        {
            "id": "att-demo-nandini-wrist",
            "patientId": "case-demo-nandini",
            "file": "nandini-wrist.png",
            "title": "Right wrist X-ray · distal radius fracture",
            "kind": "lab_pdf",
            "testCategory": "imaging_xray",
            "documentKind": "imaging_note",
        },
        wrist_film("Impression: extra-articular distal radius fracture, mild dorsal tilt."),
        nandini_film,
    )

    nandini_rx = block(
        "Prescription",
        "9 Dec 2026",
        "Nandini Joshi",
        """
MEDICINE: Tab. Ibuprofen 400 mg | 1 tablet | 1-0-1 after food | 5 days | Rs 42
MEDICINE: Tab. Pantoprazole 40 mg | 1 tablet | 1-0-0 before breakfast | 5 days | Rs 48
FOLLOW-UP: Plaster check in 1 week
IMPRESSION: Closed distal radius fracture, plaster applied.
""",
        "Pain tablets after food for 5 days. Keep the plaster dry. Review in 1 week.",
    )
    add(
        {
            "id": "att-demo-nandini-rx",
            "patientId": "case-demo-nandini",
            "file": "nandini-rx.png",
            "title": "Previous prescription · wrist fracture",
            "kind": "prescription",
            "testCategory": "prescription",
            "documentKind": "prescription",
        },
        rx_page(
            "Nandini Joshi · 38Y / F",
            "9 Dec 2026 · OPD · Example prescription",
            nandini_rx,
            "Below-elbow plaster. Elevate the hand. Return if fingers swell, tingle, or change colour.",
        ),
        nandini_rx,
    )

    nandini_bill = block(
        "Pharmacy bill",
        "9 Dec 2026",
        "Nandini Joshi",
        """
MEDICINE: Tab. Ibuprofen 400 mg | 1 tablet | 1-0-1 | 5 days | Rs 42
MEDICINE: Tab. Pantoprazole 40 mg | 1 tablet | 1-0-0 | 5 days | Rs 48
""",
        "Dispense ibuprofen and pantoprazole. Total Rs 90.",
    )
    add(
        {
            "id": "att-demo-nandini-bill",
            "patientId": "case-demo-nandini",
            "file": "nandini-bill.png",
            "title": "Pharmacy bill · pain relief",
            "kind": "lab_pdf",
            "testCategory": "pharmacy_bill",
            "documentKind": "pharmacy_bill",
        },
        bill_page("Nandini Joshi · 38Y / F", "Bill EX-1188 · 9 Dec 2026", nandini_bill),
        nandini_bill,
    )

    meera_rx = block(
        "Prescription",
        "5 Dec 2026",
        "Meera Iyer",
        """
MEDICINE: Tab. Naproxen 250 mg | 1 tablet | SOS after food | 3 days | Rs 38
FOLLOW-UP: Review in 5 days if the headache persists
IMPRESSION: Acute migraine. No fever, no neck stiffness.
""",
        "Naproxen only if the headache returns, after food. Rest in a dark room.",
    )
    add(
        {
            "id": "att-demo-meera-rx",
            "patientId": "case-demo-meera-iyer",
            "file": "meera-rx.png",
            "title": "Previous prescription · migraine",
            "kind": "prescription",
            "testCategory": "prescription",
            "documentKind": "prescription",
        },
        rx_page(
            "Meera Iyer · 36Y / F",
            "5 Dec 2026 · OPD · Example prescription",
            meera_rx,
            "Do not skip meals. Come the same day for a sudden worst headache, vision loss, or weakness.",
        ),
        meera_rx,
    )

    (ROOT / "manifest.json").write_text(json.dumps(DOCS, indent=2), encoding="utf-8")
    print(f"Wrote {len(DOCS)} documents to {ROOT}")


if __name__ == "__main__":
    main()
