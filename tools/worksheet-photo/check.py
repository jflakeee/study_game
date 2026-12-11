import hashlib
import json
from pathlib import Path

import fitz
import numpy as np
from PIL import Image, ImageDraw

from crop import (
    UnrecognizedPage, extract_cells, perspective_coefficients, pixel_box
)

TEMPLATES = Path(__file__).resolve().parent
WORKSHEETS = TEMPLATES.parents[1] / "public" / "storybook" / "worksheets"


def load_fixture(template_file):
    template = json.loads((TEMPLATES / template_file).read_text(encoding="utf-8"))
    pdf = (WORKSHEETS / template["worksheetFile"]).read_bytes()
    assert hashlib.sha256(pdf).hexdigest() == template["pdfSha256"]
    with fitz.open(stream=pdf, filetype="pdf") as doc:
        pages = []
        for page in doc:
            pixmap = page.get_pixmap(matrix=fitz.Matrix(2.11667, 2.11667))
            pages.append(Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples))
    return template, pages


def label_cells(source, template):
    image = source.copy()
    draw = ImageDraw.Draw(image)
    for item in template["items"]:
        for cell in item["cells"]:
            left, top, right, bottom = pixel_box(cell)
            x, y = (left + right) / 2, (top + bottom) / 2
            draw.ellipse((x-7, y-7, x+7, y+7), fill=(180, 0, 0))
    return image


def warp(source):
    corners = np.array([[105, 80], [1330, 128], [145, 1820], [1220, 1850]], dtype=float)
    origin = np.array([[0, 0], [source.width, 0], [0, source.height], [source.width, source.height]], dtype=float)
    return source.transform(
        (1420, 1940), Image.Transform.PERSPECTIVE, perspective_coefficients(corners, origin),
        Image.Resampling.BICUBIC, fillcolor=(215, 205, 200),
    )


def verify(name, image, template):
    rows = extract_cells(image, template)
    assert [len(cells) for cells in rows.values()] == [len(item["cells"]) for item in template["items"]]
    for cells in rows.values():
        for crop in cells:
            rgb = np.asarray(crop)
            yy, xx = np.where((rgb[:, :, 0] > 125) & (rgb[:, :, 1] < 65) & (rgb[:, :, 2] < 65))
            assert len(xx) > 50
            assert abs(np.mean(xx)-45) < 4 and abs(np.mean(yy)-45) < 4, (np.mean(xx), np.mean(yy))
    print(name, "PASS")


def reject(name, image, template, code_mismatch=False):
    try:
        extract_cells(image, template)
    except UnrecognizedPage as error:
        if code_mismatch:
            assert "printed student worksheet code" in str(error), str(error)
        print(name, "PASS")
    else:
        raise AssertionError(f"{name} accepted")


def main():
    first, first_pages = load_fixture("KOR-G1-HW-01.json")
    second, second_pages = load_fixture("KOR-G1-HW-02.json")
    for template, pages in [(first, first_pages), (second, second_pages)]:
        name = template["worksheetId"]
        source = label_cells(pages[0], template)
        verify(f"{name} straight", source, template)
        verify(f"{name} perspective", warp(source), template)
        reject(f"{name} answer-key page", pages[1], template)
        reject(f"{name} upside down", source.rotate(180), template)

    reject("HW-02 selected as HW-01", second_pages[0], first, code_mismatch=True)
    reject("HW-01 selected as HW-02", first_pages[0], second, code_mismatch=True)

    missing = first_pages[0].copy()
    ImageDraw.Draw(missing).rectangle(pixel_box(first["studentCodeBox"]), fill="white")
    reject("missing printed code with intact grid", missing, first, code_mismatch=True)
    missing = first_pages[0].copy()
    ImageDraw.Draw(missing).rectangle((0, 0, 90, 90), fill="white")
    reject("missing corner marker", missing, first)


if __name__ == "__main__":
    main()
