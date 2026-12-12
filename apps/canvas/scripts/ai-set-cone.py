#!/usr/bin/env python3
"""
ai-set-cone.py — Ultra-fast (<15-50ms) 2D Spatial Camera Cone Stamper & One-Take Prompt Compiler
for Infinity Studio `ai-set:studio` (Phim trường AI).

Usage:
  python apps/canvas/scripts/ai-set-cone.py \
    --map <path_to_map.png> \
    --out-dir <dir> \
    --preset <interior|military|exterior> \
    --cameras-json <json_string_or_file>

Yaw convention:
  0°   = North (-Y, up)
  90°  = East  (+X, right)
  180° = South (+Y, down)
  270° = West  (-X, left)
"""

from __future__ import annotations

import argparse
import concurrent.futures
import io
import json
import math
import os
import re
import sys
import time
from typing import Any, Dict, List, Tuple

from PIL import Image, ImageDraw, JpegImagePlugin, PngImagePlugin

_PRELOADED_PIL_PLUGINS = (JpegImagePlugin, PngImagePlugin)


CONE_FILL_RGBA = (239, 68, 68, 78)       # rgba(239, 68, 68, 78) requested spec
CONE_EDGE_RGBA = (239, 68, 68, 238)      # crisp viewing ray border
CONE_AXIS_RGBA = (239, 68, 68, 170)      # subtle optical center axis
PIN_FILL_RGBA = (239, 68, 68, 255)       # camera pin red core
PIN_BORDER_RGBA = (255, 255, 255, 255)   # camera pin white border

ROUTE_HALO_RGBA = (255, 255, 255, 230)
ROUTE_LINE_RGBA = (16, 185, 129, 245)    # emerald route arrow (#10b981)
BADGE_BG_RGBA = (15, 23, 42, 225)
BADGE_TEXT_RGBA = (255, 255, 255, 255)


def clamp(val: float, lo: float, hi: float) -> float:
    return lo if val < lo else (hi if val > hi else val)


def sanitize_id(raw_id: str, fallback: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", str(raw_id or "").strip()).strip("_")
    return cleaned or fallback


def yaw_to_vec(yaw_deg: float) -> Tuple[float, float]:
    """Convert yaw (0=North/-Y, 90=East/+X, 180=South/+Y, 270=West/-X) to unit (dx, dy)."""
    rad = math.radians(yaw_deg)
    return math.sin(rad), -math.cos(rad)


def vec_to_yaw(dx: float, dy: float) -> float:
    """Convert image-space vector (dx, dy) to yaw degrees in [0, 360)."""
    return (math.degrees(math.atan2(dx, -dy)) + 360.0) % 360.0


def cardinal_name(yaw_deg: float) -> str:
    dirs = [
        "North (Top/-Y)",
        "North-East",
        "East (Right/+X)",
        "South-East",
        "South (Bottom/+Y)",
        "South-West",
        "West (Left/-X)",
        "North-West",
    ]
    idx = int(((yaw_deg % 360.0) + 22.5) // 45.0) % 8
    return dirs[idx]


def map_zone_name(x: float, y: float) -> str:
    horiz = "west/left" if x < 0.36 else ("east/right" if x > 0.64 else "central")
    vert = "north/upper" if y < 0.36 else ("south/lower" if y > 0.64 else "mid")
    if horiz == "central" and vert == "mid":
        return "central zone"
    return f"{vert}-{horiz} zone"


def lens_description(fov: float) -> str:
    if fov >= 70:
        return f"24mm wide-angle cinema lens (~{fov:.0f}° horizontal FOV)"
    if fov >= 50:
        return f"35mm natural cinema lens (~{fov:.0f}° horizontal FOV)"
    return f"50mm medium-close cinema lens (~{fov:.0f}° horizontal FOV)"


def pitch_description(pitch: str) -> str:
    p = (pitch or "eye").strip().lower()
    if p in ("high", "top", "down", "overhead", "tu-tren-xuong", "từ trên xuống", "俯拍"):
        return "elevated high-angle cinema camera (~2.4m height, angled ~20° downward)"
    if p in ("low", "up", "worm", "tu-duoi-len", "từ dưới lên", "仰拍"):
        return "low-angle cinema camera (~0.85m height, angled ~15° upward)"
    return "eye-level cinema camera (~1.6m human eye height, level horizon)"


def preset_restoration_clause(preset: str) -> str:
    if preset == "military":
        return (
            "Photorealistic live-action military/naval cinema frame. "
            "FULLY RESTORE realistic overhead steel deck ceilings/bulkheads (for interior CIC/hangar compartments) "
            "or full realistic sky and horizon depth (for exterior flight deck/compound zones), with full-height structural walls, "
            "hatches, conduits, and realistic tactical lighting — completely eliminating the top-down cutaway miniature look."
        )
    if preset == "exterior":
        return (
            "Photorealistic ground-level exterior architectural/street cinema frame. "
            "FULLY RESTORE full-scale building heights, realistic atmospheric sky, natural horizon depth, and real-world daylighting — "
            "completely eliminating the bird's-eye architectural model look."
        )
    return (
        "Photorealistic ground-level live-action interior film set photograph. "
        "FULLY RESTORE a complete realistic ceiling with practical architectural light fixtures and full-height floor-to-ceiling walls "
        "and doorframes — completely eliminating the open-ceiling cutaway floorplan look."
    )


def build_cone_polygon(
    cx: float, cy: float, radius: float, yaw_deg: float, fov_deg: float, steps: int = 24
) -> Tuple[List[Tuple[float, float]], Tuple[float, float], Tuple[float, float], Tuple[float, float]]:
    half = max(8.0, min(85.0, fov_deg * 0.5))
    start_deg = yaw_deg - half
    end_deg = yaw_deg + half
    arc_pts: List[Tuple[float, float]] = []
    for i in range(steps + 1):
        ang = start_deg + (end_deg - start_deg) * (i / steps)
        dx, dy = yaw_to_vec(ang)
        arc_pts.append((cx + dx * radius, cy + dy * radius))
    left_pt = arc_pts[0]
    right_pt = arc_pts[-1]
    mdx, mdy = yaw_to_vec(yaw_deg)
    mid_pt = (cx + mdx * (radius * 0.92), cy + mdy * (radius * 0.92))
    return [(cx, cy)] + arc_pts, left_pt, right_pt, mid_pt


def cone_radius_for_fov(min_dim: int, fov: float) -> float:
    if fov <= 45:
        return min_dim * 0.34
    if fov <= 65:
        return min_dim * 0.30
    return min_dim * 0.26


def draw_single_camera_cone(base_rgb: Image.Image, cam: Dict[str, Any]) -> Image.Image:
    """
    Draw strictly clean FOV cone + crisp ray edges + red/white camera dot on a copy of the map.
    NO text or labels are drawn so image generation models never hallucinate text onto walls.
    """
    img = base_rgb.copy()
    w, h = img.size
    min_dim = min(w, h)
    draw = ImageDraw.Draw(img, "RGBA")

    cx = cam["x"] * w
    cy = cam["y"] * h
    yaw = cam["yaw"]
    fov = cam["fov"]

    radius = cone_radius_for_fov(min_dim, fov)
    poly, left_pt, right_pt, mid_pt = build_cone_polygon(cx, cy, radius, yaw, fov, steps=24)

    edge_w = max(2, round(min_dim * 0.0045))
    arc_w = max(2, round(min_dim * 0.003))
    dot_r = max(6, round(min_dim * 0.013))
    ring_w = max(2, round(min_dim * 0.0045))

    # 1. Translucent red-orange FOV cone fill
    draw.polygon(poly, fill=CONE_FILL_RGBA)

    # 2. Crisp viewing boundary rays + outer arc + subtle center axis
    arc_pts = poly[1:]
    if len(arc_pts) >= 2:
        draw.line(arc_pts, fill=CONE_EDGE_RGBA, width=arc_w)
    draw.line([(cx, cy), left_pt], fill=CONE_EDGE_RGBA, width=edge_w)
    draw.line([(cx, cy), right_pt], fill=CONE_EDGE_RGBA, width=edge_w)
    draw.line([(cx, cy), mid_pt], fill=CONE_AXIS_RGBA, width=max(1, edge_w - 1))

    # 3. Camera pin: red circle with crisp white border
    outer_r = dot_r + ring_w
    draw.ellipse([cx - outer_r, cy - outer_r, cx + outer_r, cy + outer_r], fill=PIN_BORDER_RGBA)
    draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=PIN_FILL_RGBA)

    return img


def draw_arrow_segment(
    draw: ImageDraw.ImageDraw,
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    min_dim: int,
    color: Tuple[int, int, int, int],
    halo: Tuple[int, int, int, int],
) -> None:
    dx = p2[0] - p1[0]
    dy = p2[1] - p1[1]
    dist = math.hypot(dx, dy)
    if dist < 6.0:
        return
    ux, uy = dx / dist, dy / dist
    margin = max(10.0, min_dim * 0.022)
    if dist > margin * 2.4:
        start = (p1[0] + ux * margin, p1[1] + uy * margin)
        end = (p2[0] - ux * margin, p2[1] - uy * margin)
    else:
        start, end = p1, p2

    line_w = max(3, round(min_dim * 0.0055))
    draw.line([start, end], fill=halo, width=line_w + 2)

    # Dashed emerald overlay for clear One-Take trajectory
    seg_dx = end[0] - start[0]
    seg_dy = end[1] - start[1]
    seg_len = math.hypot(seg_dx, seg_dy)
    dash_len = max(10.0, min_dim * 0.022)
    gap_len = max(6.0, min_dim * 0.012)
    pos = 0.0
    while pos < seg_len:
        t0 = pos / max(seg_len, 1e-6)
        t1 = min(seg_len, pos + dash_len) / max(seg_len, 1e-6)
        q0 = (start[0] + seg_dx * t0, start[1] + seg_dy * t0)
        q1 = (start[0] + seg_dx * t1, start[1] + seg_dy * t1)
        draw.line([q0, q1], fill=color, width=line_w)
        pos += dash_len + gap_len

    # Arrowhead at `end`
    ah_len = max(10.0, min_dim * 0.024)
    ah_half_w = ah_len * 0.55
    px, py = -uy, ux
    tip = end
    left = (end[0] - ux * ah_len + px * ah_half_w, end[1] - uy * ah_len + py * ah_half_w)
    right = (end[0] - ux * ah_len - px * ah_half_w, end[1] - uy * ah_len - py * ah_half_w)
    draw.polygon([tip, left, right], fill=color, outline=halo)


# Ultra-fast 5x7 pixel bitmap glyphs (avoids loading FreeType DLL, saves ~12-18ms on Windows)
GLYPHS_5X7: Dict[str, Tuple[int, ...]] = {
    "0": (0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110),
    "1": (0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110),
    "2": (0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111),
    "3": (0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110),
    "4": (0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010),
    "5": (0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110),
    "6": (0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110),
    "7": (0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000),
    "8": (0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110),
    "9": (0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100),
    "C": (0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110),
    "N": (0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001),
    "S": (0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110),
    "^": (0b00100, 0b01110, 0b10101, 0b00100, 0b00100, 0b00100, 0b00100),
    "-": (0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000),
    "_": (0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b11111),
}


def draw_tiny_label(
    draw: ImageDraw.ImageDraw, x: float, y: float, text: str, color: Tuple[int, int, int, int]
) -> None:
    pts: List[Tuple[float, float]] = []
    cursor_x = round(x)
    base_y = round(y)
    for ch in text.upper():
        if ch == " ":
            cursor_x += 4
            continue
        rows = GLYPHS_5X7.get(ch)
        if rows is None:
            rows = (0b11111, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11111)
        for r_idx, mask in enumerate(rows):
            for c_idx in range(5):
                if mask & (1 << (4 - c_idx)):
                    pts.append((cursor_x + c_idx, base_y + r_idx))
        cursor_x += 6
    if pts:
        draw.point(pts, fill=color)


def draw_route_overview(base_rgb: Image.Image, cameras: List[Dict[str, Any]]) -> Image.Image:
    """
    Draw all camera cones C1..CN + route arrows C1 -> C2 -> ... + compact C1..CN badges.
    Used for Canvas visual route overview and Storyboard sheet generation.
    """
    img = base_rgb.copy()
    w, h = img.size
    min_dim = min(w, h)
    draw = ImageDraw.Draw(img, "RGBA")

    edge_w = max(2, round(min_dim * 0.0038))
    dot_r = max(6, round(min_dim * 0.014))
    ring_w = max(2, round(min_dim * 0.0045))

    # 1. Draw all cones first
    centers: List[Tuple[float, float]] = []
    for cam in cameras:
        cx = cam["x"] * w
        cy = cam["y"] * h
        centers.append((cx, cy))
        radius = cone_radius_for_fov(min_dim, cam["fov"]) * 0.85
        poly, left_pt, right_pt, _ = build_cone_polygon(cx, cy, radius, cam["yaw"], cam["fov"], steps=18)
        draw.polygon(poly, fill=(239, 68, 68, 58))
        draw.line([(cx, cy), left_pt], fill=CONE_EDGE_RGBA, width=edge_w)
        draw.line([(cx, cy), right_pt], fill=CONE_EDGE_RGBA, width=edge_w)

    # 2. Draw One-Take route arrows C1 -> C2 -> ...
    for idx in range(len(centers) - 1):
        draw_arrow_segment(draw, centers[idx], centers[idx + 1], min_dim, ROUTE_LINE_RGBA, ROUTE_HALO_RGBA)

    # 3. Draw camera pins + compact ID badges
    for cam, (cx, cy) in zip(cameras, centers):
        outer_r = dot_r + ring_w
        draw.ellipse([cx - outer_r, cy - outer_r, cx + outer_r, cy + outer_r], fill=PIN_BORDER_RGBA)
        draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=PIN_FILL_RGBA)

        label = str(cam["id"])[:6]
        tw = max(14, len(label) * 6 + 7)
        th = 13
        bx = clamp(cx + outer_r + 3, 4, w - tw - 4)
        by = clamp(cy - outer_r - th, 4, h - th - 4)
        draw.rectangle([bx, by, bx + tw, by + th], fill=BADGE_BG_RGBA, outline=PIN_BORDER_RGBA, width=1)
        draw_tiny_label(draw, bx + 4, by + 3, label, BADGE_TEXT_RGBA)

    # 4. Small North compass indicator in top-right
    cb_w, cb_h = 26, 15
    draw.rectangle([w - cb_w - 8, 8, w - 8, 8 + cb_h], fill=BADGE_BG_RGBA, outline=PIN_BORDER_RGBA, width=1)
    draw_tiny_label(draw, w - cb_w - 3, 12, "N ^", BADGE_TEXT_RGBA)

    return img


def compile_view_prompt(cam: Dict[str, Any], preset: str) -> str:
    yaw = cam["yaw"]
    fov = cam["fov"]
    pitch = cam["pitch"]
    name = cam["name"]
    action = cam["action"]

    center_dir = cardinal_name(yaw)
    left_dir = cardinal_name((yaw - 90.0) % 360.0)
    right_dir = cardinal_name((yaw + 90.0) % 360.0)
    back_dir = cardinal_name((yaw + 180.0) % 360.0)
    zone = map_zone_name(cam["x"], cam["y"])
    lens = lens_description(fov)
    pitch_desc = pitch_description(pitch)
    restore_clause = preset_restoration_clause(preset)

    parts = [
        restore_clause,
        (
            f"CAMERA PLACEMENT & SPATIAL AXIS LOCK ({cam['id']} — {name}): "
            f"The camera is positioned inside '{name}' at the {zone} of the set layout "
            f"(normalized coordinates x={cam['x']:.2f}, y={cam['y']:.2f} on Reference Image 1 & 2, where Top=North 0°, Right=East 90°, Bottom=South 180°, Left=West 270°). "
            f"Shot on a {lens} at {pitch_desc}, pointing {center_dir} (yaw {yaw:.0f}°). "
            f"Left side of the frame corresponds to {left_dir}; right side of the frame corresponds to {right_dir}; behind the lens is {back_dir}."
        ),
        (
            "100% ARCHITECTURE & PROP CONTINUITY: "
            "Strictly reproduce the exact room geometry, doorways, corridor openings, wall finishes, floor materials, "
            "and furniture/equipment visible inside the red translucent viewing cone in Reference Image 2, cross-referenced "
            "against the clean unmarked master layout in Reference Image 1. Do not invent non-existent doors or flip left-right layout."
        ),
        (
            "MARKER REMOVAL (CRITICAL): "
            "Completely remove and omit the red camera dot, red translucent FOV cone, red boundary lines, and any floorplan cutaway edges. "
            "The output must look 100% like a real on-location cinema still frame."
        ),
    ]

    if action:
        parts.append(
            f"CHARACTER & SCENE BLOCKING (Reference Image 3): "
            f"Place the exact character from Reference Image 3 (preserving 100% facial identity, hairstyle, costume details, and proportions) "
            f"naturally inside '{name}', performing this exact moment: {action}. "
            f"Ensure realistic lighting integration, eye-line consistency, and floor contact shadows, with no extra duplicate people."
        )
    else:
        parts.append(
            "CLEAN SET PLATE: Zero people in frame, natural cinematic key and practical fill lighting, rich surface texture."
        )

    parts.append("Ultra-detailed 35mm cinema still, sharp focus, no text overlays, no labels, no watermarks, no captions.")
    return " ".join(parts)


def compile_spatial_axis_rule(cameras: List[Dict[str, Any]], preset: str) -> str:
    cam_summaries = [
        f"{c['id']} ({c['name']} @ x={c['x']:.2f}, y={c['y']:.2f}, facing {cardinal_name(c['yaw'])} yaw {c['yaw']:.0f}°)"
        for c in cameras
    ]
    return (
        f"SPATIAL AXIS & 180° CONTINUITY RULE ({preset.upper()} SET — NORTH=0° TOP, EAST=90° RIGHT, SOUTH=180° BOTTOM, WEST=270° LEFT): "
        f"All shots share one continuous physical 3D environment across {', '.join(cam_summaries)}. "
        f"Doorways, wall colors, lighting direction, and left/right architectural landmarks must remain 100% consistent as the Steadicam transitions sequentially."
    )


def compile_relay_segments(cameras: List[Dict[str, Any]], preset: str, aspect: float = 16 / 9) -> List[Dict[str, Any]]:
    segments: List[Dict[str, Any]] = []
    if len(cameras) < 2:
        return segments

    for i in range(len(cameras) - 1):
        c1 = cameras[i]
        c2 = cameras[i + 1]
        dx = c2["x"] - c1["x"]
        dy = c2["y"] - c1["y"]
        dist = math.hypot(dx, dy)

        if dist > 0.025:
            travel_yaw = vec_to_yaw(dx * aspect, dy)  # toa do chuan hoa 0..1: nhan aspect = W/H de huong dung tren ban do khong vuong
            travel_card = cardinal_name(travel_yaw)
            rel_move = ((travel_yaw - c1["yaw"] + 540.0) % 360.0) - 180.0
            if abs(rel_move) <= 45.0:
                move_verb = "Continuous Steadicam push-in / dolly forward"
            elif abs(rel_move) >= 135.0:
                move_verb = "Continuous Steadicam pull-back / backward tracking shot"
            elif rel_move > 0:
                move_verb = "Continuous Steadicam lateral tracking right & dolly glide"
            else:
                move_verb = "Continuous Steadicam lateral tracking left & dolly glide"
            travel_desc = f"{move_verb} heading {travel_card} (map delta {dist:.2f}) from '{c1['name']}' into '{c2['name']}'"
        else:
            travel_card = cardinal_name(c2["yaw"])
            travel_desc = f"Anchored nodal tripod/Steadicam pivot inside '{c1['name']}'"

        turn_deg = ((c2["yaw"] - c1["yaw"] + 540.0) % 360.0) - 180.0
        if turn_deg > 8.0:
            turn_desc = f"smoothly panning right (clockwise) by {abs(turn_deg):.0f}° from yaw {c1['yaw']:.0f}° ({cardinal_name(c1['yaw'])}) to yaw {c2['yaw']:.0f}° ({cardinal_name(c2['yaw'])})"
        elif turn_deg < -8.0:
            turn_desc = f"smoothly panning left (counter-clockwise) by {abs(turn_deg):.0f}° from yaw {c1['yaw']:.0f}° ({cardinal_name(c1['yaw'])}) to yaw {c2['yaw']:.0f}° ({cardinal_name(c2['yaw'])})"
        else:
            turn_desc = f"maintaining locked heading toward {cardinal_name(c2['yaw'])} (yaw {c2['yaw']:.0f}°)"

        action_clause = ""
        if c1["action"] and c2["action"]:
            action_clause = (
                f"Character continuity: the character transitions seamlessly from ({c1['action']}) "
                f"to ({c2['action']}) with natural footsteps, consistent outfit, and unbroken body momentum. "
            )
        elif c1["action"] or c2["action"]:
            act = c1["action"] or c2["action"]
            action_clause = f"Character blocking continuity: {act}, keeping 100% consistent appearance and natural motion. "

        prompt = (
            f"Seamless single-take continuous Steadicam shot ({preset} set) bridging the exact start keyframe ({c1['id']}: {c1['name']}) "
            f"to the exact end keyframe ({c2['id']}: {c2['name']}) with zero hard cuts. "
            f"{travel_desc}, while {turn_desc}. "
            f"{action_clause}"
            f"Maintain strict 3D architectural parallax through doorways/corridors, consistent ceiling and practical lighting, "
            f"natural motion blur, no morphing walls, no teleporting, "
            f"no speech, mouth closed, no talking, no text overlays, no captions, no logos."
        )

        segments.append(
            {
                "index": i + 1,
                "id": f"{c1['id']}_to_{c2['id']}",
                "fromCameraId": c1["id"],
                "toCameraId": c2["id"],
                "fromName": c1["name"],
                "toName": c2["name"],
                "travelDistance": round(dist, 4),
                "travelDirection": travel_card,
                "turnAngleDeg": round(turn_deg, 1),
                "turnDescription": turn_desc,
                "prompt": prompt,
            }
        )

    return segments


def compile_storyboard_prompt(cameras: List[Dict[str, Any]], preset: str) -> str:
    n = len(cameras)
    cols = min(3, max(1, n))
    rows = math.ceil(n / cols)
    panel_lines: List[str] = []
    for idx, cam in enumerate(cameras, start=1):
        act_part = f" — Action: {cam['action']}" if cam["action"] else ""
        panel_lines.append(
            f"Panel S{idx:02d} ({cam['id']} - {cam['name']}): {lens_description(cam['fov'])}, "
            f"facing {cardinal_name(cam['yaw'])} (yaw {cam['yaw']:.0f}°){act_part}"
        )

    has_any_action = any(bool(c["action"]) for c in cameras)
    char_note = (
        "Keep the character design from Reference Image 3 recognizable across every panel. "
        if has_any_action
        else ""
    )

    return (
        f"Professional black-and-white cinema director's storyboard sheet (16:9), crisp graphite pencil and ink wash sketch style, "
        f"arranged in a clean {cols}x{rows} grid of {n} sequential panels (S01 to S{n:02d}) following the exact camera route "
        f"marked on Reference Image 2 over the {preset} master layout in Reference Image 1. "
        f"Restore full room ceilings/walls in every panel (no top-down floorplan view inside panels) and include subtle directional "
        f"camera movement arrows between panels: {'; '.join(panel_lines)}. "
        f"{char_note}Clean white panel borders, small panel numbers S01..S{n:02d} only, high-contrast cinematic framing."
    )


def save_png_fast(img: Image.Image, out_path: str) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG", compress_level=1)
    with open(out_path, "wb") as f:
        f.write(buf.getbuffer())
    return out_path


def load_cameras_spec(raw_arg: str) -> List[Dict[str, Any]]:
    candidate = raw_arg.strip()
    if candidate.startswith("@"):
        candidate = candidate[1:].strip()

    if os.path.isfile(candidate):
        with open(candidate, "r", encoding="utf-8-sig") as f:
            parsed = json.load(f)
    else:
        parsed = json.loads(raw_arg)

    if isinstance(parsed, dict) and isinstance(parsed.get("cameras"), list):
        items = parsed["cameras"]
    elif isinstance(parsed, list):
        items = parsed
    else:
        raise ValueError("--cameras-json must be a JSON array of cameras or an object containing a 'cameras' array.")

    if not items:
        raise ValueError("cameras list cannot be empty.")

    cameras: List[Dict[str, Any]] = []
    for idx, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            raise ValueError(f"Camera #{idx} must be a JSON object.")
        fallback_id = f"C{idx}"
        cid = sanitize_id(item.get("id", fallback_id), fallback_id)
        name = str(item.get("name") or f"Góc máy {idx}").strip()
        x = clamp(float(item.get("x", 0.5)), 0.0, 1.0)
        y = clamp(float(item.get("y", 0.5)), 0.0, 1.0)
        yaw = float(item.get("yaw", 0.0)) % 360.0
        fov = clamp(float(item.get("fov", 60.0)), 20.0, 120.0)
        pitch = str(item.get("pitch") or "eye").strip()
        action = str(item.get("action") or "").strip()
        cameras.append(
            {
                "id": cid,
                "name": name,
                "x": x,
                "y": y,
                "yaw": yaw,
                "fov": fov,
                "pitch": pitch,
                "action": action,
            }
        )
    return cameras


def load_base_map(map_path: str, max_width: int) -> Tuple[Image.Image, Tuple[int, int]]:
    if not os.path.isfile(map_path):
        raise FileNotFoundError(f"Map image not found: {map_path}")
    im = Image.open(map_path)
    orig_size = im.size
    if max_width > 0 and orig_size[0] > max_width:
        # Pass slightly smaller hint so libjpeg picks 1/4 or 1/2 DCT downscale directly
        hint_w = max(1, int(max_width * 0.92))
        hint_h = max(1, int(orig_size[1] * hint_w / orig_size[0]))
        im.draft("RGB", (hint_w, hint_h))
    im.load()
    if im.mode != "RGB":
        im = im.convert("RGB")
    if max_width > 0 and im.width > max_width:
        target_h = max(1, round(im.height * max_width / im.width))
        im = im.resize((max_width, target_h), Image.Resampling.NEAREST)
    return im, orig_size


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Stamp 2D FOV camera cones + One-Take route onto an AI Set 3D floorplan and compile spatial prompts."
    )
    parser.add_argument("--map", required=True, dest="map_path", help="Path to clean 3D floorplan / master map image.")
    parser.add_argument("--out-dir", required=True, dest="out_dir", help="Output directory for cone_<id>.png and route_overview.png.")
    parser.add_argument(
        "--preset",
        default="interior",
        choices=["interior", "military", "exterior"],
        help="Spatial environment preset (interior | military | exterior).",
    )
    parser.add_argument(
        "--cameras-json",
        required=True,
        dest="cameras_json",
        help="JSON string or path to JSON file defining cameras [{id, name, x, y, yaw, fov, pitch, action}, ...].",
    )
    parser.add_argument(
        "--max-width",
        type=int,
        default=680,
        dest="max_width",
        help="Max output marker image width for ultra-fast stamping (0 keeps original resolution; default 680).",
    )
    return parser.parse_args()


def main() -> int:
    t0 = time.perf_counter()
    try:
        args = parse_args()
        out_dir = os.path.abspath(args.out_dir)
        os.makedirs(out_dir, exist_ok=True)

        cameras = load_cameras_spec(args.cameras_json)
        max_workers = min(3, max(1, len(cameras)))
        with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as pool:
            base_img, orig_size = load_base_map(os.path.abspath(args.map_path), args.max_width)
            work_size = base_img.size

            futures: List[concurrent.futures.Future[str]] = []
            cone_paths: List[str] = []

            for cam in cameras:
                cone_path = os.path.join(out_dir, f"cone_{cam['id']}.png")
                cone_paths.append(cone_path)
                cone_img = draw_single_camera_cone(base_img, cam)
                futures.append(pool.submit(save_png_fast, cone_img, cone_path))

            route_overview_path = os.path.join(out_dir, "route_overview.png")
            route_img = draw_route_overview(base_img, cameras)
            # Save route_overview on main thread while worker threads save camera cones
            save_png_fast(route_img, route_overview_path)

            camera_outputs: List[Dict[str, Any]] = []
            for cam, cone_path in zip(cameras, cone_paths):
                camera_outputs.append(
                    {
                        **cam,
                        "coneImagePath": cone_path,
                        "cardinal": cardinal_name(cam["yaw"]),
                        "viewPrompt": compile_view_prompt(cam, args.preset),
                    }
                )
            storyboard_prompt = compile_storyboard_prompt(cameras, args.preset)
            spatial_axis_rule = compile_spatial_axis_rule(cameras, args.preset)
            relay_segments = compile_relay_segments(cameras, args.preset, orig_size[0] / max(1, orig_size[1]))
            relay_video_prompts = [seg["prompt"] for seg in relay_segments]

            for fut in futures:
                fut.result()

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        result = {
            "ok": True,
            "elapsedMs": elapsed_ms,
            "preset": args.preset,
            "mapPath": os.path.abspath(args.map_path),
            "sourceMapSize": {"width": orig_size[0], "height": orig_size[1]},
            "markerImageSize": {"width": work_size[0], "height": work_size[1]},
            "routeOverviewPath": route_overview_path,
            "spatialAxisRule": spatial_axis_rule,
            "storyboardPrompt": storyboard_prompt,
            "cameras": camera_outputs,
            "relaySegments": relay_segments,
            "relayVideoPrompts": relay_video_prompts,
        }
        sys.stdout.buffer.write((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
        return 0
    except Exception as exc:
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        err_payload = {
            "ok": False,
            "elapsedMs": elapsed_ms,
            "error": str(exc),
        }
        sys.stdout.buffer.write((json.dumps(err_payload, ensure_ascii=False) + "\n").encode("utf-8"))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
