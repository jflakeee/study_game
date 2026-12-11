"""Verify and crop an upright Korean handwriting correction worksheet locally."""

import argparse
from io import BytesIO
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage


TEMPLATES = Path(__file__).resolve().parent
PIXELS_PER_MM = 6
SUPPORTED_WORKSHEETS = {"KOR-G1-HW-01", "KOR-G1-HW-02"}


class UnrecognizedPage(ValueError):
    """The photo cannot safely be mapped to the expected worksheet."""


def find_markers(image):
    gray = np.asarray(image.convert("L"))
    height, width = gray.shape
    step = min(width, height)
    labels, _ = ndimage.label(gray < 105)
    counts = np.bincount(labels.ravel())
    candidates = [[] for _ in range(4)]
    for index, bounds in enumerate(ndimage.find_objects(labels), start=1):
        if bounds is None:
            continue
        ys, xs = bounds
        w, h = xs.stop - xs.start, ys.stop - ys.start
        if not (step * .009 <= min(w, h) <= max(w, h) <= step * .045):
            continue
        if not (.60 <= w / h <= 1.67 and counts[index] / (w * h) >= .60):
            continue
        x, y = (xs.start + xs.stop - 1) / 2, (ys.start + ys.stop - 1) / 2
        if .27 * width < x < .73 * width or .27 * height < y < .73 * height:
            continue
        quadrant = 2 * (y >= height / 2) + (x >= width / 2)
        candidates[quadrant].append((counts[index], (x, y)))
    if any(not corner for corner in candidates):
        raise UnrecognizedPage("Four corner marks must be visible. Retake upright, with the worksheet filling the frame.")
    return np.array([max(corner)[1] for corner in candidates])


def perspective_coefficients(destination, source):
    matrix = []
    for (x, y), (u, v) in zip(destination, source, strict=True):
        matrix.append([x, y, 1, 0, 0, 0, -u*x, -u*y])
        matrix.append([0, 0, 0, x, y, 1, -v*x, -v*y])
    try:
        return np.linalg.solve(matrix, source.ravel())
    except np.linalg.LinAlgError as error:
        raise UnrecognizedPage("Corner marks do not form a usable page.") from error


def pixel_box(cell):
    x, y = cell["x"], cell["y"]
    return tuple(round(v * PIXELS_PER_MM) for v in (x, y, x + cell["width"], y + cell["height"]))


def rectify(image, template):
    image = ImageOps.exif_transpose(image).convert("RGB")
    preview = image.copy()
    preview.thumbnail((1800, 1800))
    source = find_markers(preview)
    source *= np.array(image.size) / preview.size
    marks = template["cornerMarkers"]
    destination = (np.array(marks["topLeftPoints"], dtype=float) + marks["size"] / 2) * PIXELS_PER_MM
    coefficients = perspective_coefficients(destination, source)
    page = template["page"]
    size = (page["width"] * PIXELS_PER_MM, page["height"] * PIXELS_PER_MM)
    return image.transform(size, Image.Transform.PERSPECTIVE, coefficients, Image.Resampling.BICUBIC)


def verify_student_code(page, template):
    expected = template["worksheetId"]
    region = page.crop(pixel_box(template["studentCodeBox"])).convert("L")
    region = ImageOps.autocontrast(region)
    region = region.resize((region.width * 3, region.height * 3), Image.Resampling.BICUBIC)
    region = ImageOps.expand(region, border=12, fill=255)
    with BytesIO() as encoded:
        region.save(encoded, format="PNG")
        try:
            result = subprocess.run(
                [
                    "tesseract", "stdin", "stdout", "-l", "eng", "--psm", "7",
                    "-c", "tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-",
                ],
                input=encoded.getvalue(), capture_output=True, timeout=8, check=True,
            )
        except FileNotFoundError as error:
            raise ValueError("Tesseract with English data is required to verify the printed worksheet code.") from error
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
            raise UnrecognizedPage("The worksheet code could not be checked. Retake or verify the local OCR setup.") from error

    observed = "".join(result.stdout.decode("utf-8").split())
    if observed.strip("-") != expected:
        raise UnrecognizedPage("The printed student worksheet code does not match. Select the correct form or retake the photo.")


def extract_cells(image, template):
    if template.get("worksheetId") not in SUPPORTED_WORKSHEETS or not template.get("studentCodeBox"):
        raise ValueError("A supported handwriting worksheet template with a student code region is required.")
    page = rectify(image, template)
    verify_student_code(page, template)
    gray = np.asarray(page.convert("L"))
    rows = {}
    matching_rows = 0
    for item in template["items"]:
        cells = item["cells"]
        left, top, _, bottom = pixel_box(cells[0])
        right = pixel_box(cells[-1])[2]
        # Check both ends as well as the long borders so a longer row cannot match a shorter one.
        horizontal = [gray[y-8:y+9, left+5:right-5] for y in (top, bottom)]
        vertical = [gray[top+5:bottom-5, x-8:x+9] for x in (left, right)]
        matching_rows += (
            all(np.mean(np.any(band < 180, axis=0)) >= .65 for band in horizontal)
            and all(np.mean(np.any(band < 180, axis=1)) >= .65 for band in vertical)
        )
        rows[item["id"]] = [page.crop(pixel_box(cell)) for cell in cells]
    if matching_rows < len(rows) - 1:
        raise UnrecognizedPage("Answer rows do not match the worksheet. Check the student page and photo orientation.")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("photo", type=Path)
    parser.add_argument("output", type=Path, help="new directory for the answer-cell PNG files")
    parser.add_argument("--worksheet", choices=sorted(SUPPORTED_WORKSHEETS), required=True)
    args = parser.parse_args()

    try:
        template = json.loads((TEMPLATES / f"{args.worksheet}.json").read_text(encoding="utf-8"))
        with Image.open(args.photo) as image:
            rows = extract_cells(image, template)
        args.output.mkdir()
        for row, cells in rows.items():
            for index, cell in enumerate(cells, start=1):
                cell.save(args.output / f"{row}-{index:02}.png")
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
