#!/usr/bin/env python3
"""
Canonical 180-Character Master Sheet Extraction, Adaptive Decontaminated Cutout,
Native-Resolution WebP Encoding & Visual QA Pipeline
for Good Fuchka, Great Fuchka.

Key guarantees:
  - Processes ALL 180 canonical identities (FACE_001..FACE_180 = 5,040 portraits)
    by reconciling the 45 archival master28 sheets + 135 supplied 4K/8K sheets
    via auditable sourceToCanonicalMap entries in scripts/sheet_overrides.json.
  - Preserves FULL upper-body portrait composition (head, hair, neck, shoulders,
    torso, scarves, collars, clothing) in original aspect ratio — never tight-crops
    to head or stretches axes independently.
  - Uses 2-ring adaptive exterior-connected BFS + RGB cream decontamination matting
    at native cell resolution (zero cream vignette blocks, zero dark-backdrop halos,
    zero eroded white hair / thin dark outlines).
  - Respects native cell resolutions: caps 10K cells at 960x960 (1.25x headroom over
    2x HiDPI counter size), keeps 5K cells at native ~749x749, keeps archival master28
    cells at native ~190x190 (NEVER upscales low-res artwork).
  - Encodes high-quality WebP (quality=94, alpha_quality=100, method=5) directly from
    untouched archival source sheets.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import statistics
import sys
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SEASONS = ("spring", "summer", "autumn", "winter")
EXPRESSIONS = (
    "neutral",
    "happy",
    "confused",
    "disappointed",
    "impatient",
    "surprised",
    "delighted",
)

# Max cell dimension cap: 960px provides ~1.25x crisp headroom above 2x HiDPI counter height (~764px)
# Lower-resolution source sheets (5K ~749px, master28 ~190px) remain at their native cell size (zero upscaling!).
MAX_PORTRAIT_DIM = 960
WEBP_QUALITY = 94
WEBP_ALPHA_QUALITY = 100
WEBP_METHOD = 5

ROOT = Path(__file__).resolve().parent.parent
SUPPLIED_DIR = ROOT / "Characters 4K Full Run"
UPSCALE_OVERRIDE_DIRS = (
    ROOT / "FACE_001_to_045_Upscaled",
    ROOT / "FACE_001_to_045_To_Upscale",
)
EXISTING_MASTER28_DIR = ROOT / "src" / "assets" / "images"
OUTPUT_PORTRAITS_DIR = ROOT / "public" / "assets" / "characters" / "portraits"
MANIFEST_OUTPUT_PATH = ROOT / "src" / "game" / "customers" / "art" / "characterPortraitManifest.json"
CANONICAL_ROSTER_TS = ROOT / "src" / "game" / "customers" / "canonicalRosterData.ts"
QA_OUTPUT_DIR = ROOT / "qa_output"
CONTACT_SHEETS_DIR = QA_OUTPUT_DIR / "contact_sheets"
OVERRIDES_PATH = ROOT / "scripts" / "sheet_overrides.json"


def load_canonical_titles() -> dict[str, str]:
    """Read authoritative FACE_001..FACE_180 canonical titles from canonicalRosterData.ts."""
    titles: dict[str, str] = {}
    if not CANONICAL_ROSTER_TS.exists():
        return titles
    text = CANONICAL_ROSTER_TS.read_text(encoding="utf-8")
    for m in re.finditer(r'"faceId":\s*"(FACE_\d{3})".*?"canonicalTitle":\s*"([^"]+)"', text, re.S):
        titles[m.group(1)] = m.group(2)
    return titles


def parse_supplied_filename(filename: str) -> dict[str, Any] | None:
    stem = Path(filename).stem
    m = re.match(r"^FACE[_\-\s]*(\d+)(.*)$", stem, re.IGNORECASE)
    if not m:
        return None
    face_num = int(m.group(1))
    face_id = f"FACE_{face_num:03d}"
    rest = m.group(2)

    hash_match = re.search(r"[_\-\s]([0-9a-fA-F]{6,12})$", rest)
    source_hash = hash_match.group(1).lower() if hash_match else ""
    if hash_match:
        rest = rest[: hash_match.start()]

    cleaned = re.sub(r"^[\s_\-\u2010-\u2015\u2212:|]+", "", rest)
    cleaned = re.sub(r"[\s_]+", " ", cleaned).strip()

    return {
        "faceId": face_id,
        "faceNumber": face_num,
        "descriptiveName": cleaned or f"Resident {face_num:03d}",
        "sourceHash": source_hash,
        "filename": filename,
    }


def parse_existing_master28_filename(filename: str) -> dict[str, Any] | None:
    stem = Path(filename).stem
    m = re.match(r"^master28_face_(\d+)_(.+)$", stem, re.IGNORECASE)
    if not m:
        return None
    face_num = int(m.group(1))
    face_id = f"FACE_{face_num:03d}"
    rest = m.group(2)

    priority = 0
    if "_final" in rest.lower():
        priority = 3
    elif "_fixed" in rest.lower():
        priority = 2
    elif "_v2" in rest.lower():
        priority = 1

    desc = re.sub(r"_\d{10,}$", "", rest)
    desc = re.sub(r"_(final|fixed|v\d+)$", "", desc, flags=re.IGNORECASE)
    desc = desc.replace("_", " ").strip().title()

    return {
        "faceId": face_id,
        "faceNumber": face_num,
        "descriptiveName": desc or f"Resident {face_num:03d}",
        "sourceHash": f"m28_p{priority}",
        "filename": filename,
        "revisionPriority": priority,
    }


def detect_grid_boundaries(
    im: Image.Image,
    cols: int = 7,
    rows: int = 4,
) -> tuple[list[tuple[int, int]], list[tuple[int, int]], list[str]]:
    """Adaptive 7x4 grid boundary detector preserving actual cell boundaries and gutters."""
    w, h = im.size
    issues: list[str] = []

    if w <= h:
        issues.append(f"invalid_orientation:{w}x{h}")
        return [], [], issues

    scale = max(1, w // 1400)
    sw, sh = w // scale, h // scale
    small = im.resize((sw, sh), Image.Resampling.BILINEAR).convert("RGB")
    px = small.load()

    col_min: list[float] = []
    col_mean: list[float] = []
    for x in range(sw):
        lums = [
            0.299 * px[x, y][0] + 0.587 * px[x, y][1] + 0.114 * px[x, y][2]
            for y in range(0, sh, 2)
        ]
        col_min.append(min(lums))
        col_mean.append(sum(lums) / len(lums))

    row_min: list[float] = []
    row_mean: list[float] = []
    for y in range(sh):
        lums = [
            0.299 * px[x, y][0] + 0.587 * px[x, y][1] + 0.114 * px[x, y][2]
            for x in range(0, sw, 2)
        ]
        row_min.append(min(lums))
        row_mean.append(sum(lums) / len(lums))

    def find_axis_cells(
        mins: list[float],
        means: list[float],
        n_cells: int,
        full_len: int,
    ) -> list[tuple[int, int]]:
        n = len(means)
        left_ref = means[0]
        left_edge = 0
        max_margin = n // 16
        while left_edge < max_margin and mins[left_edge] > 195 and abs(means[left_edge] - left_ref) <= 2.5:
            left_edge += 1
        if left_edge < max(2, int(n * 0.005)):
            left_edge = 0

        right_ref = means[n - 1]
        right_edge = n - 1
        while right_edge > n - 1 - max_margin and mins[right_edge] > 195 and abs(means[right_edge] - right_ref) <= 2.5:
            right_edge -= 1
        if (n - 1 - right_edge) < max(2, int(n * 0.005)):
            right_edge = n - 1

        if left_edge > 0 and (n - 1 - right_edge) == 0:
            right_edge = n - 1 - left_edge
        elif (n - 1 - right_edge) > 0 and left_edge == 0:
            left_edge = n - 1 - right_edge

        inner_len = right_edge - left_edge + 1
        max_gutter_half = max(2, int(inner_len / n_cells * 0.08))

        splits: list[tuple[int, int]] = []
        for k in range(1, n_cells):
            expected = left_edge + int(round(k * inner_len / n_cells))
            rad = max(5, int(inner_len * 0.035))
            lo = max(left_edge + 1, expected - rad)
            hi = min(right_edge - 1, expected + rad)
            best_i = max(range(lo, hi + 1), key=lambda i: (mins[i] > 190, means[i]))
            best_m = means[best_i]

            l = best_i
            while l > lo and (best_i - l) < max_gutter_half and mins[l - 1] > 190 and means[l - 1] >= best_m - 2.2:
                l -= 1
            r = best_i
            while r < hi and (r - best_i) < max_gutter_half and mins[r + 1] > 190 and means[r + 1] >= best_m - 2.2:
                r += 1
            splits.append((l * scale, min(full_len, (r + 1) * scale)))

        starts = [left_edge * scale] + [s[1] for s in splits]
        ends = [s[0] for s in splits] + [min(full_len, (right_edge + 1) * scale)]
        return list(zip(starts, ends))

    x_boxes = find_axis_cells(col_min, col_mean, cols, w)
    y_boxes = find_axis_cells(row_min, row_mean, rows, h)

    widths = [b - a for a, b in x_boxes]
    heights = [b - a for a, b in y_boxes]
    if len(widths) != cols or len(heights) != rows:
        issues.append(f"grid_count_mismatch:{len(widths)}x{len(heights)}")
    else:
        med_w = statistics.median(widths)
        med_h = statistics.median(heights)
        for ci, cw in enumerate(widths):
            if cw < med_w * 0.80 or cw > med_w * 1.22:
                issues.append(f"inconsistent_col_width:col={ci}:{cw}vs{med_w:.0f}")
        for ri, ch in enumerate(heights):
            if ch < med_h * 0.80 or ch > med_h * 1.22:
                issues.append(f"inconsistent_row_height:row={ri}:{ch}vs{med_h:.0f}")

    return x_boxes, y_boxes, issues


def trim_drawn_panel_frame(cell_rgb: Image.Image) -> Image.Image:
    """
    Detects and removes drawn rectangular panel border lines (e.g. FACE_079's
    1-6px dark cell frame or thin residual gutter border lines) within the outer
    5% of a cell, without ever clipping character hair or shoulders.
    """
    w, h = cell_rgb.size
    rgb = cell_rgb.convert("RGB")
    px = rgb.load()

    def row_is_frame_line(y: int) -> bool:
        dark = 0
        samples = 0
        for x in range(int(w * 0.12), int(w * 0.88), max(1, w // 40)):
            r, g, b = px[x, y]
            samples += 1
            if (299 * r + 587 * g + 114 * b) < 175000:
                dark += 1
        return samples > 0 and (dark / samples) >= 0.72

    def col_is_frame_line(x: int) -> bool:
        dark = 0
        samples = 0
        for y in range(int(h * 0.12), int(h * 0.82), max(1, h // 40)):
            r, g, b = px[x, y]
            samples += 1
            if (299 * r + 587 * g + 114 * b) < 175000:
                dark += 1
        return samples > 0 and (dark / samples) >= 0.72

    max_tx = max(4, int(w * 0.05))
    max_ty = max(4, int(h * 0.05))
    x0, y0, x1, y1 = 0, 0, w, h

    # Scan inward from top, left, right, bottom for any continuous drawn border line
    for y in range(max_ty):
        if row_is_frame_line(y):
            y0 = y + 3
    for y in range(h - 1, h - 1 - max_ty, -1):
        if row_is_frame_line(y):
            y1 = y - 2
    for x in range(max_tx):
        if col_is_frame_line(x):
            x0 = x + 3
    for x in range(w - 1, w - 1 - max_tx, -1):
        if col_is_frame_line(x):
            x1 = x - 2

    if x1 - x0 > w * 0.85 and y1 - y0 > h * 0.85 and (x0 > 0 or y0 > 0 or x1 < w or y1 < h):
        return rgb.crop((x0, y0, x1, y1))
    return rgb


def extract_clean_full_portrait(
    cell_rgb: Image.Image,
    max_dim: int = MAX_PORTRAIT_DIM,
) -> tuple[Image.Image, dict[str, Any]]:
    """
    Fast C-accelerated coarse-to-fine exterior-connected BFS + exact full-resolution
    2-ring anti-aliased alpha matting & RGB cream decontamination.
    Preserves full upper-body composition (head, hair, neck, shoulders, torso,
    clothing) at native cell aspect ratio without upscaling low-res sheets.
    """
    src_w, src_h = cell_rgb.size
    inset = max(2, min(8, src_w // 140))
    if src_w > inset * 4 and src_h > inset * 4:
        cell_rgb = cell_rgb.crop((inset, inset, src_w - inset, src_h - inset))
    cell_rgb = trim_drawn_panel_frame(cell_rgb)

    w0, h0 = cell_rgb.size
    if max(w0, h0) > max_dim:
        scale = max_dim / float(max(w0, h0))
        im = cell_rgb.resize(
            (max(1, int(round(w0 * scale))), max(1, int(round(h0 * scale)))),
            Image.Resampling.LANCZOS,
        ).convert("RGB")
    else:
        im = cell_rgb.convert("RGB")

    w, h = im.size
    div = 3 if max(w, h) >= 540 else (2 if max(w, h) >= 300 else 1)
    sw, sh = max(1, w // div), max(1, h // div)
    small = im.resize((sw, sh), Image.Resampling.BILINEAR) if div > 1 else im
    sraw = small.tobytes()

    # Estimate per-cell background color from bright upper border pixels
    border_rgb: list[tuple[int, int, int]] = []
    for x in range(0, sw, max(1, sw // 32)):
        i = x * 3
        r, g, b = sraw[i], sraw[i + 1], sraw[i + 2]
        if min(r, g, b) >= 175:
            border_rgb.append((r, g, b))
    for y in range(0, sh // 2, max(1, sh // 24)):
        for x in (0, sw - 1):
            i = (y * sw + x) * 3
            r, g, b = sraw[i], sraw[i + 1], sraw[i + 2]
            if min(r, g, b) >= 175:
                border_rgb.append((r, g, b))
    if not border_rgb:
        border_rgb = [(248, 240, 224)]
    border_rgb.sort(key=lambda c: c[0] + c[1] + c[2])
    bg_r, bg_g, bg_b = border_rgb[len(border_rgb) // 2]

    # 1. Adaptive exterior-connected BFS on coarse grid (handles vignettes cleanly)
    sbg = bytearray(sw * sh)
    q: deque[int] = deque()

    def is_bg_coarse(r: int, g: int, b: int, pr: int, pg: int, pb: int) -> bool:
        if (299 * r + 587 * g + 114 * b) < 178000:
            return False
        if (max(r, g, b) - min(r, g, b)) > 58:
            return False
        gd = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        pd = abs(r - pr) + abs(g - pg) + abs(b - pb)
        return (gd <= 110 and pd <= 54) or (gd <= 145 and pd <= 26)

    def seed(x: int, y: int) -> None:
        idx = y * sw + x
        if sbg[idx]:
            return
        i = idx * 3
        if is_bg_coarse(sraw[i], sraw[i + 1], sraw[i + 2], bg_r, bg_g, bg_b):
            sbg[idx] = 1
            q.append(idx)

    for x in range(sw):
        seed(x, 0)
        if sh > 2:
            seed(x, 2)
    for y in range(int(sh * 0.94)):
        seed(0, y)
        seed(sw - 1, y)
        if sw > 4:
            seed(2, y)
            seed(sw - 3, y)

    while q:
        idx = q.popleft()
        i = idx * 3
        pr, pg, pb = sraw[i], sraw[i + 1], sraw[i + 2]
        x = idx % sw
        y = idx // sw
        if x > 0 and not sbg[idx - 1]:
            ni = (idx - 1) * 3
            if is_bg_coarse(sraw[ni], sraw[ni + 1], sraw[ni + 2], pr, pg, pb):
                sbg[idx - 1] = 1
                q.append(idx - 1)
        if x + 1 < sw and not sbg[idx + 1]:
            ni = (idx + 1) * 3
            if is_bg_coarse(sraw[ni], sraw[ni + 1], sraw[ni + 2], pr, pg, pb):
                sbg[idx + 1] = 1
                q.append(idx + 1)
        if y > 0 and not sbg[idx - sw]:
            ni = (idx - sw) * 3
            if is_bg_coarse(sraw[ni], sraw[ni + 1], sraw[ni + 2], pr, pg, pb):
                sbg[idx - sw] = 1
                q.append(idx - sw)
        if y + 1 < sh and not sbg[idx + sw]:
            ni = (idx + sw) * 3
            if is_bg_coarse(sraw[ni], sraw[ni + 1], sraw[ni + 2], pr, pg, pb):
                sbg[idx + sw] = 1
                q.append(idx + sw)

    # 2. C-speed coarse-to-fine mask boundary band at FULL native resolution
    coarse_bg = Image.frombytes("L", (sw, sh), bytes(255 if v else 0 for v in sbg))
    full_bg = coarse_bg.resize((w, h), Image.Resampling.NEAREST) if div > 1 else coarse_bg
    erode_k = 5 if div >= 3 else 3
    dilate_k = 9 if div >= 3 else 5
    definite_bg = full_bg.filter(ImageFilter.MinFilter(erode_k))
    possible_bg = full_bg.filter(ImageFilter.MaxFilter(dilate_k))
    strip = ImageChops.subtract(possible_bg, definite_bg)

    rgba = im.convert("RGBA")
    rgba.putalpha(ImageChops.invert(definite_bg))
    px = rgba.load()
    spx = strip.load()
    dpx = definite_bg.load()

    # 3. Exact full-res BFS inside narrow boundary strip + 2-ring RGB decontamination
    bb = strip.getbbox()
    if bb:
        strip_bg: set[tuple[int, int]] = set()
        bq: deque[tuple[int, int]] = deque()
        for y in range(bb[1], bb[3]):
            for x in range(bb[0], bb[2]):
                if spx[x, y]:
                    if (
                        (x > 0 and dpx[x - 1, y])
                        or (x + 1 < w and dpx[x + 1, y])
                        or (y > 0 and dpx[x, y - 1])
                        or (y + 1 < h and dpx[x, y + 1])
                    ):
                        r, g, b, _ = px[x, y]
                        if (299 * r + 587 * g + 114 * b) >= 170000 and (
                            (r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2
                        ) < 68 * 68:
                            strip_bg.add((x, y))
                            bq.append((x, y))
        while bq:
            cx, cy = bq.popleft()
            pr, pg, pb, _ = px[cx, cy]
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if bb[0] <= nx < bb[2] and bb[1] <= ny < bb[3] and spx[nx, ny] and (nx, ny) not in strip_bg:
                    r, g, b, _ = px[nx, ny]
                    if (
                        (299 * r + 587 * g + 114 * b) >= 165000
                        and ((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2) < 68 * 68
                        and (abs(r - pr) + abs(g - pg) + abs(b - pb)) <= 60
                    ):
                        strip_bg.add((nx, ny))
                        bq.append((nx, ny))
        for x, y in strip_bg:
            px[x, y] = (0, 0, 0, 0)

        ring1: set[tuple[int, int]] = set()
        for bx, by in strip_bg:
            for nx, ny in ((bx - 1, by), (bx + 1, by), (bx, by - 1), (bx, by + 1)):
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 255:
                    ring1.add((nx, ny))
        ring2: set[tuple[int, int]] = set()
        for rx, ry in ring1:
            for nx, ny in ((rx - 1, ry), (rx + 1, ry), (rx, ry - 1), (rx, ry + 1)):
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 255 and (nx, ny) not in ring1:
                    ring2.add((nx, ny))

        for ring, (lo_d, hi_d) in ((ring1, (18.0, 110.0)), (ring2, (10.0, 62.0))):
            for x, y in ring:
                r, g, b, _ = px[x, y]
                dist = ((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2) ** 0.5
                if dist <= lo_d:
                    px[x, y] = (0, 0, 0, 0)
                elif dist < hi_d:
                    alpha = (dist - lo_d) / (hi_d - lo_d)
                    inv_a = 1.0 - alpha
                    fr = int(max(0, min(255, round((r - inv_a * bg_r) / alpha))))
                    fg = int(max(0, min(255, round((g - inv_a * bg_g) / alpha))))
                    fb = int(max(0, min(255, round((b - inv_a * bg_b) / alpha))))
                    px[x, y] = (fr, fg, fb, int(round(alpha * 255)))

    # Post-cutout automated quality metrics
    alpha_ch = rgba.getchannel("A")
    alpha_hist = alpha_ch.histogram()
    opaque_count = sum(alpha_hist[128:])
    coverage = opaque_count / float(w * h)

    corner_opaque = 0
    for cy in range(min(8, h)):
        for x in list(range(0, min(8, w))) + list(range(max(0, w - 8), w)):
            if px[x, cy][3] > 180:
                corner_opaque += 1
    corner_ratio = corner_opaque / float(max(1, 2 * min(8, h) * min(8, w)))

    # Preserve FULL upper-body composition in original aspect ratio, bottom-aligned on a square canvas
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(rgba, ((side - w) // 2, side - h), rgba)

    return canvas, {
        "empty": coverage < 0.14,
        "coverage": round(coverage, 4),
        "cornerOpaqueRatio": round(corner_ratio, 4),
        "sourceCellDims": [src_w, src_h],
        "outputDims": [side, side],
    }


def process_single_sheet(job: dict[str, Any]) -> dict[str, Any]:
    face_id: str = job["faceId"]
    source_path = Path(job["sourcePath"])
    source_tier: str = job["sourceTier"]
    canonical_title: str = job["canonicalTitle"]
    source_hash: str = job["sourceHash"]
    boundary_override = job.get("boundaryOverride")
    out_base = Path(job["outputDir"])

    result: dict[str, Any] = {
        "faceId": face_id,
        "faceNumber": job["faceNumber"],
        "sourceTier": source_tier,
        "canonicalTitle": canonical_title,
        "sourceHash": source_hash,
        "sourceFile": source_path.name,
        "sourceBytes": source_path.stat().st_size,
        "remappedFrom": job.get("remappedFrom"),
        "status": "ok",
        "issues": [],
        "warnings": [],
        "portraitsExtracted": 0,
        "totalWebpBytes": 0,
        "minWebpBytes": None,
        "maxWebpBytes": None,
        "sheetDimensions": None,
        "cellDimensions": None,
        "outputDimensions": None,
    }

    try:
        with Image.open(source_path) as im:
            im.load()
            result["sheetDimensions"] = [im.width, im.height]

            if boundary_override:
                x_boxes = [tuple(b) for b in boundary_override["xBoxes"]]
                y_boxes = [tuple(b) for b in boundary_override["yBoxes"]]
                grid_issues: list[str] = []
            else:
                x_boxes, y_boxes, grid_issues = detect_grid_boundaries(im, 7, 4)

            if grid_issues:
                result["issues"].extend(grid_issues)
            if len(x_boxes) != 7 or len(y_boxes) != 4:
                result["status"] = "quarantined"
                return result

            out_sizes: list[tuple[int, int]] = []
            cell_sizes: list[tuple[int, int]] = []

            for r_idx, season in enumerate(SEASONS):
                y0, y1 = y_boxes[r_idx]
                season_dir = out_base / face_id / season
                season_dir.mkdir(parents=True, exist_ok=True)

                for c_idx, expr in enumerate(EXPRESSIONS):
                    x0, x1 = x_boxes[c_idx]
                    cell = im.crop((x0, y0, x1, y1))
                    portrait, meta = extract_clean_full_portrait(cell, MAX_PORTRAIT_DIM)

                    if meta["empty"]:
                        result["issues"].append(f"empty_cell:row={r_idx}({season}),col={c_idx}({expr})")
                        continue
                    if meta["cornerOpaqueRatio"] > 0.35:
                        result["warnings"].append(
                            f"residual_corner_bg:row={r_idx}({season}),col={c_idx}({expr}):ratio={meta['cornerOpaqueRatio']}"
                        )

                    out_path = season_dir / f"{expr}.webp"
                    portrait.save(
                        out_path,
                        "WEBP",
                        quality=WEBP_QUALITY,
                        alpha_quality=WEBP_ALPHA_QUALITY,
                        method=WEBP_METHOD,
                    )
                    fsize = out_path.stat().st_size
                    result["portraitsExtracted"] += 1
                    result["totalWebpBytes"] += fsize
                    if result["minWebpBytes"] is None or fsize < result["minWebpBytes"]:
                        result["minWebpBytes"] = fsize
                    if result["maxWebpBytes"] is None or fsize > result["maxWebpBytes"]:
                        result["maxWebpBytes"] = fsize
                    cell_sizes.append(tuple(meta["sourceCellDims"]))
                    out_sizes.append(tuple(meta["outputDims"]))

            if cell_sizes:
                result["cellDimensions"] = [
                    int(round(statistics.median(c[0] for c in cell_sizes))),
                    int(round(statistics.median(c[1] for c in cell_sizes))),
                ]
            if out_sizes:
                result["outputDimensions"] = [
                    int(round(statistics.median(c[0] for c in out_sizes))),
                    int(round(statistics.median(c[1] for c in out_sizes))),
                ]

            if result["portraitsExtracted"] != 28:
                result["status"] = "quarantined"
                result["issues"].append(f"incomplete_extraction:{result['portraitsExtracted']}/28")

    except Exception as exc:
        result["status"] = "quarantined"
        result["issues"].append(f"exception:{type(exc).__name__}:{exc}")

    return result


def build_contact_sheets(extracted_results: list[dict[str, Any]]) -> list[str]:
    """Generate exhaustive QA contact sheets per Section 12 requirements."""
    CONTACT_SHEETS_DIR.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []

    ok_items = sorted(
        [r for r in extracted_results if r["status"] == "ok"],
        key=lambda r: r["faceNumber"],
    )

    # 1. Full 180-character roster overview (neutral expression, spring & winter)
    for season_tag in ("spring", "winter"):
        cols = 15
        tw, th = 128, 154
        rows = (len(ok_items) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * tw, rows * th), (247, 239, 224))
        draw = ImageDraw.Draw(sheet)
        for idx, item in enumerate(ok_items):
            r, c = divmod(idx, cols)
            p = OUTPUT_PORTRAITS_DIR / item["faceId"] / season_tag / "neutral.webp"
            if p.exists():
                with Image.open(p) as im:
                    thumb = im.resize((120, 120), Image.Resampling.LANCZOS)
                    sheet.paste(thumb, (c * tw + 4, r * th + 4), thumb)
            draw.text(
                (c * tw + 5, r * th + 127),
                f"{item['faceId']}",
                fill=(67, 37, 42),
            )
            draw.text(
                (c * tw + 5, r * th + 139),
                item["canonicalTitle"].replace("The ", "")[:16],
                fill=(105, 68, 56),
            )
        out_p = CONTACT_SHEETS_DIR / f"roster_180_{season_tag}_neutral.png"
        sheet.save(out_p)
        generated.append(str(out_p.relative_to(ROOT)))

    # 2. All 4 seasonal outfits for ALL 180 identities (3 clean sheets of 60 each)
    for chunk_i in range(3):
        chunk = ok_items[chunk_i * 60 : (chunk_i + 1) * 60]
        if not chunk:
            continue
        # 3 characters per row x 4 seasons = 12 portraits wide, 20 rows tall
        pairs_per_row = 3
        cell_s = 104
        block_w = 4 * cell_s + 24
        row_h = cell_s + 24
        n_rows = (len(chunk) + pairs_per_row - 1) // pairs_per_row
        sheet = Image.new("RGB", (pairs_per_row * block_w, n_rows * row_h), (247, 239, 224))
        draw = ImageDraw.Draw(sheet)
        for idx, item in enumerate(chunk):
            r, bc = divmod(idx, pairs_per_row)
            bx = bc * block_w + 8
            by = r * row_h + 4
            draw.text(
                (bx, by),
                f"{item['faceId']} — {item['canonicalTitle'][:28]} ({item['outputDimensions'][0]}px)",
                fill=(67, 37, 42),
            )
            for s_i, season in enumerate(SEASONS):
                p = OUTPUT_PORTRAITS_DIR / item["faceId"] / season / "neutral.webp"
                if p.exists():
                    with Image.open(p) as im:
                        thumb = im.resize((cell_s - 4, cell_s - 4), Image.Resampling.LANCZOS)
                        sheet.paste(thumb, (bx + s_i * cell_s, by + 16), thumb)
        start_id = chunk[0]["faceId"]
        end_id = chunk[-1]["faceId"]
        sp = CONTACT_SHEETS_DIR / f"all_seasons_{start_id}_to_{end_id}.png"
        sheet.save(sp)
        generated.append(str(sp.relative_to(ROOT)))

    # 3. Full 28-variant sheets for 20 diverse high-risk characters (including reconciled duplicates, white hair, glasses, all tiers)
    sample_ids = [
        "FACE_001", "FACE_010", "FACE_025", "FACE_045",
        "FACE_046", "FACE_052", "FACE_062", "FACE_063",
        "FACE_067", "FACE_068", "FACE_069", "FACE_072",
        "FACE_073", "FACE_076", "FACE_078", "FACE_079",
        "FACE_121", "FACE_156", "FACE_168", "FACE_180",
    ]
    by_id = {r["faceId"]: r for r in ok_items}
    for fid in sample_ids:
        item = by_id.get(fid)
        if not item:
            continue
        tw, th = 164, 178
        sheet = Image.new("RGB", (7 * tw, 4 * th + 32), (247, 239, 224))
        draw = ImageDraw.Draw(sheet)
        draw.text(
            (10, 8),
            f"{fid} — {item['canonicalTitle']} | tier={item['sourceTier']} | cell={item['cellDimensions']} -> out={item['outputDimensions']}",
            fill=(67, 37, 42),
        )
        for r_idx, season in enumerate(SEASONS):
            for c_idx, expr in enumerate(EXPRESSIONS):
                p = OUTPUT_PORTRAITS_DIR / fid / season / f"{expr}.webp"
                if p.exists():
                    with Image.open(p) as im:
                        thumb = im.resize((tw - 12, tw - 12), Image.Resampling.LANCZOS)
                        sheet.paste(thumb, (c_idx * tw + 6, 32 + r_idx * th + 2), thumb)
                draw.text(
                    (c_idx * tw + 6, 32 + r_idx * th + th - 16),
                    f"{season[:3]}/{expr[:5]}",
                    fill=(90, 52, 46),
                )
        sp = CONTACT_SHEETS_DIR / f"verify_28_{fid}.png"
        sheet.save(sp)
        generated.append(str(sp.relative_to(ROOT)))

    # 4. Light vs Dark transparency quality check sheet across 12 diverse characters
    alpha_check_ids = [
        "FACE_001", "FACE_010", "FACE_046", "FACE_052",
        "FACE_062", "FACE_073", "FACE_079", "FACE_121",
        "FACE_147", "FACE_168", "FACE_178", "FACE_180",
    ]
    tile = 240
    sheet = Image.new("RGB", (4 * tile, 6 * tile), (28, 20, 22))
    draw = ImageDraw.Draw(sheet)
    for idx, fid in enumerate(alpha_check_ids):
        r, pair_c = divmod(idx, 2)
        p = OUTPUT_PORTRAITS_DIR / fid / "winter" / "neutral.webp"
        if not p.exists():
            continue
        with Image.open(p) as im:
            thumb = im.resize((tile - 16, tile - 16), Image.Resampling.LANCZOS)
            # Light backdrop
            lt = Image.new("RGB", (tile, tile), (247, 239, 224))
            lt.paste(thumb, (8, 8), thumb)
            sheet.paste(lt, (pair_c * 2 * tile, r * tile))
            # Dark backdrop
            dk = Image.new("RGB", (tile, tile), (28, 20, 22))
            dk.paste(thumb, (8, 8), thumb)
            sheet.paste(dk, ((pair_c * 2 + 1) * tile, r * tile))
            draw.text((pair_c * 2 * tile + 8, r * tile + 4), f"{fid} (light)", fill=(67, 37, 42))
            draw.text(((pair_c * 2 + 1) * tile + 8, r * tile + 4), f"{fid} (dark)", fill=(247, 239, 224))
    ap = CONTACT_SHEETS_DIR / "alpha_quality_light_vs_dark.png"
    sheet.save(ap)
    generated.append(str(ap.relative_to(ROOT)))

    return generated


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract and optimize all 180 canonical character sheets.")
    parser.add_argument("--workers", type=int, default=max(1, min(6, (os.cpu_count() or 4) - 1)))
    parser.add_argument("--only", type=str, default="", help="Optional comma-separated FACE IDs to process")
    args = parser.parse_args()

    t0 = time.time()
    canonical_titles = load_canonical_titles()
    overrides = json.loads(OVERRIDES_PATH.read_text(encoding="utf-8")) if OVERRIDES_PATH.exists() else {}
    boundary_overrides: dict[str, Any] = overrides.get("boundaryOverrides", {})
    source_to_canonical: dict[str, dict[str, str]] = overrides.get("sourceToCanonicalMap", {})

    # 1. Inventory archival master28 sheets (FACE_001..FACE_045)
    canonical_sources: dict[str, dict[str, Any]] = {}
    if EXISTING_MASTER28_DIR.exists():
        best_m28: dict[str, dict[str, Any]] = {}
        for f in sorted(EXISTING_MASTER28_DIR.iterdir()):
            if not f.is_file() or not f.name.startswith("master28_face_"):
                continue
            parsed = parse_existing_master28_filename(f.name)
            if not parsed:
                continue
            fid = parsed["faceId"]
            prev = best_m28.get(fid)
            if prev is None or parsed["revisionPriority"] > prev["revisionPriority"]:
                parsed["sourcePath"] = str(f)
                parsed["sourceTier"] = "existing_master28"
                best_m28[fid] = parsed
        canonical_sources.update(best_m28)

    # 1b. Prefer any upscaled FACE_001..FACE_045 sheets placed in upscale override folders
    best_upscaled: dict[str, tuple[int, dict[str, Any]]] = {}
    for override_dir in UPSCALE_OVERRIDE_DIRS:
        if not override_dir.exists():
            continue
        for f in sorted(override_dir.iterdir()):
            if not f.is_file() or f.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
                continue
            parsed = parse_supplied_filename(f.name)
            if not parsed:
                continue
            fid = parsed["faceId"]
            with Image.open(f) as im:
                width = im.width
            # Only override low-res master28 when the file is actually higher resolution (>= 2500px wide)
            if width < 2500:
                continue
            parsed["sourcePath"] = str(f)
            parsed["sourceTier"] = "supplied_4k_10k" if width >= 8000 else "supplied_4k_5k"
            parsed["remappedFrom"] = None
            prev = best_upscaled.get(fid)
            if prev is None or width > prev[0]:
                best_upscaled[fid] = (width, parsed)
    for fid, (_, parsed) in best_upscaled.items():
        canonical_sources[fid] = parsed

    # 2. Inventory supplied 4K/8K sheets (135 files -> FACE_046..FACE_180 via auditable reconciliation)
    unresolved_conflicts: dict[str, list[str]] = defaultdict(list)
    unmatched_supplied: list[str] = []
    total_supplied_source_bytes = 0
    reconciled_remaps: list[dict[str, str]] = []

    if SUPPLIED_DIR.exists():
        for f in sorted(SUPPLIED_DIR.iterdir()):
            if not f.is_file() or f.suffix.lower() != ".png":
                continue
            total_supplied_source_bytes += f.stat().st_size
            parsed = parse_supplied_filename(f.name)
            if not parsed:
                unmatched_supplied.append(f.name)
                continue

            override_entry = source_to_canonical.get(f.name)
            if override_entry:
                target_fid = override_entry["canonicalFaceId"]
                target_num = int(target_fid.split("_")[1])
                remapped_from = parsed["faceId"] if parsed["faceId"] != target_fid else None
                parsed["faceId"] = target_fid
                parsed["faceNumber"] = target_num
                parsed["remappedFrom"] = remapped_from
                reconciled_remaps.append({
                    "sourceFile": f.name,
                    "originalPrefix": remapped_from or target_fid,
                    "canonicalFaceId": target_fid,
                    "canonicalTitle": canonical_titles.get(target_fid, override_entry.get("canonicalTitle", "")),
                    "evidence": override_entry.get("evidence", ""),
                })
            else:
                parsed["remappedFrom"] = None

            parsed["sourcePath"] = str(f)
            with Image.open(f) as im:
                parsed["sourceTier"] = "supplied_4k_10k" if im.width >= 8000 else "supplied_4k_5k"

            fid = parsed["faceId"]
            if fid in canonical_sources:
                unresolved_conflicts[fid].append(canonical_sources[fid]["filename"])
                unresolved_conflicts[fid].append(f.name)
                continue
            canonical_sources[fid] = parsed

    missing_ids = [f"FACE_{n:03d}" for n in range(1, 181) if f"FACE_{n:03d}" not in canonical_sources]

    only_set = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else set()

    jobs: list[dict[str, Any]] = []
    for fid in sorted(canonical_sources.keys()):
        if only_set and fid not in only_set:
            continue
        entry = canonical_sources[fid]
        jobs.append({
            "faceId": fid,
            "faceNumber": entry["faceNumber"],
            "sourcePath": entry["sourcePath"],
            "sourceTier": entry["sourceTier"],
            "canonicalTitle": canonical_titles.get(fid, entry["descriptiveName"]),
            "sourceHash": entry["sourceHash"],
            "remappedFrom": entry.get("remappedFrom"),
            "boundaryOverride": boundary_overrides.get(fid),
            "outputDir": str(OUTPUT_PORTRAITS_DIR),
        })

    print(
        f"Reconciled Inventory: total_canonical={len(canonical_sources)}/180, "
        f"unresolved_conflicts={len(unresolved_conflicts)}, missing={len(missing_ids)}, "
        f"processing={len(jobs)} sheets across {args.workers} workers -> max_dim={MAX_PORTRAIT_DIM}, WebP q={WEBP_QUALITY} alpha_q={WEBP_ALPHA_QUALITY}",
        flush=True,
    )

    OUTPUT_PORTRAITS_DIR.mkdir(parents=True, exist_ok=True)
    results: list[dict[str, Any]] = []
    done_count = 0
    with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(process_single_sheet, job) for job in jobs]
        for fut in concurrent.futures.as_completed(futures):
            res = fut.result()
            results.append(res)
            done_count += 1
            if done_count % 15 == 0 or done_count == len(jobs):
                elapsed = time.time() - t0
                print(
                    f"  [{done_count}/{len(jobs)}] elapsed={elapsed:.1f}s "
                    f"(latest: {res['faceId']} -> {res['status']}, out={res['outputDimensions']}, {res['portraitsExtracted']}/28)",
                    flush=True,
                )

    results.sort(key=lambda r: r["faceNumber"])

    ok_results = [r for r in results if r["status"] == "ok"]
    quarantined_results = [r for r in results if r["status"] != "ok"]
    total_portraits = sum(r["portraitsExtracted"] for r in ok_results)
    total_webp_bytes = sum(r["totalWebpBytes"] for r in ok_results)
    total_processed_source_bytes = sum(r["sourceBytes"] for r in results)
    min_webp = min((r["minWebpBytes"] for r in ok_results if r["minWebpBytes"] is not None), default=0)
    max_webp = max((r["maxWebpBytes"] for r in ok_results if r["maxWebpBytes"] is not None), default=0)

    # Write canonical runtime portrait manifest (including per-character native dimensions & source tier)
    if only_set and MANIFEST_OUTPUT_PATH.exists():
        existing_manifest = json.loads(MANIFEST_OUTPUT_PATH.read_text(encoding="utf-8"))
        by_fid = {c["faceId"]: c for c in existing_manifest.get("characters", [])}
        for r in ok_results:
            by_fid[r["faceId"]] = {
                "faceId": r["faceId"],
                "faceNumber": r["faceNumber"],
                "canonicalTitle": r["canonicalTitle"],
                "sourceTier": r["sourceTier"],
                "sourceFile": r["sourceFile"],
                "cellWidth": r["cellDimensions"][0] if r["cellDimensions"] else 0,
                "cellHeight": r["cellDimensions"][1] if r["cellDimensions"] else 0,
                "width": r["outputDimensions"][0] if r["outputDimensions"] else 0,
                "height": r["outputDimensions"][1] if r["outputDimensions"] else 0,
            }
        existing_manifest["characters"] = [by_fid[k] for k in sorted(by_fid.keys())]
        MANIFEST_OUTPUT_PATH.write_text(
            json.dumps(existing_manifest, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        print(f"Updated {len(ok_results)} entries in {MANIFEST_OUTPUT_PATH}", flush=True)
    elif not only_set:
        manifest = {
            "schemaVersion": 2,
            "maxPortraitDim": MAX_PORTRAIT_DIM,
            "format": "webp",
            "webpQuality": WEBP_QUALITY,
            "webpAlphaQuality": WEBP_ALPHA_QUALITY,
            "baseUrl": "assets/characters/portraits",
            "seasons": list(SEASONS),
            "expressions": list(EXPRESSIONS),
            "characters": [
                {
                    "faceId": r["faceId"],
                    "faceNumber": r["faceNumber"],
                    "canonicalTitle": r["canonicalTitle"],
                    "sourceTier": r["sourceTier"],
                    "sourceFile": r["sourceFile"],
                    "cellWidth": r["cellDimensions"][0] if r["cellDimensions"] else 0,
                    "cellHeight": r["cellDimensions"][1] if r["cellDimensions"] else 0,
                    "width": r["outputDimensions"][0] if r["outputDimensions"] else 0,
                    "height": r["outputDimensions"][1] if r["outputDimensions"] else 0,
                }
                for r in ok_results
            ],
            "quarantinedFaceIds": sorted(
                list(unresolved_conflicts.keys()) + [r["faceId"] for r in quarantined_results]
            ),
            "missingFaceIds": missing_ids,
        }
        MANIFEST_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST_OUTPUT_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

        contact_sheets = build_contact_sheets(results)

        tier_stats: dict[str, dict[str, Any]] = {}
        for tier in ("existing_master28", "supplied_4k_5k", "supplied_4k_10k"):
            tr = [r for r in ok_results if r["sourceTier"] == tier]
            if not tr:
                continue
            t_bytes = sum(r["totalWebpBytes"] for r in tr)
            t_count = sum(r["portraitsExtracted"] for r in tr)
            tier_stats[tier] = {
                "characters": len(tr),
                "portraits": t_count,
                "medianCellDims": [
                    int(statistics.median(r["cellDimensions"][0] for r in tr)),
                    int(statistics.median(r["cellDimensions"][1] for r in tr)),
                ],
                "medianOutputDims": [
                    int(statistics.median(r["outputDimensions"][0] for r in tr)),
                    int(statistics.median(r["outputDimensions"][1] for r in tr)),
                ],
                "totalWebpBytes": t_bytes,
                "averageWebpBytes": round(t_bytes / max(1, t_count), 1),
            }

        report = {
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "elapsedSeconds": round(time.time() - t0, 2),
            "maxPortraitDim": MAX_PORTRAIT_DIM,
            "webp": {
                "quality": WEBP_QUALITY,
                "alphaQuality": WEBP_ALPHA_QUALITY,
                "method": WEBP_METHOD,
                "alpha": True,
            },
            "inventory": {
                "expectedCanonicalTotal": 180,
                "totalCanonicalImported": len(ok_results),
                "totalExtractedPortraits": total_portraits,
                "unresolvedDuplicateConflictIds": sorted(unresolved_conflicts.keys()),
                "missingFaceIds": missing_ids,
                "unmatchedSuppliedFiles": unmatched_supplied,
                "quarantinedExtractionCount": len(quarantined_results),
            },
            "reconciledDuplicateMappings": reconciled_remaps,
            "tierBreakdown": tier_stats,
            "storage": {
                "suppliedSourcePngBytes": total_supplied_source_bytes,
                "processedSourceBytes": total_processed_source_bytes,
                "totalRuntimeWebpBytes": total_webp_bytes,
                "averageWebpBytesPerPortrait": round(total_webp_bytes / max(1, total_portraits), 1),
                "smallestPortraitBytes": min_webp,
                "largestPortraitBytes": max_webp,
                "compressionSavingsPercent": round(
                    (1.0 - total_webp_bytes / max(1, total_supplied_source_bytes)) * 100.0, 2
                ),
            },
            "contactSheets": contact_sheets,
            "quarantinedSheets": quarantined_results,
            "warnings": [
                {"faceId": r["faceId"], "warnings": r["warnings"]}
                for r in results
                if r["warnings"]
            ],
        }
        QA_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        (QA_OUTPUT_DIR / "extraction_report.json").write_text(
            json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    print(
        f"\nDONE in {time.time() - t0:.1f}s! Characters={len(ok_results)}/180, "
        f"Portraits={total_portraits}, Runtime WebP={total_webp_bytes/1e6:.2f} MB "
        f"(avg {total_webp_bytes/max(1, total_portraits)/1024:.1f} KB).",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
