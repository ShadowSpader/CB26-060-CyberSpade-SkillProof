#!/usr/bin/env python3
"""Generate crisp, 4x-supersampled SkillProof brand icons and splash screens
for all Android mipmap and drawable densities inside mobile_app/android/.

Brand palette:
  Deep Navy  #0F172A
  Teal Core  #0D9488
  Teal Glow  #14B8A6
  Bright Mint #5EEAD4
  Pure White #FFFFFF
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"

NAVY = (15, 23, 42)
NAVY_MID = (19, 44, 65)
TEAL_DEEP = (15, 76, 76)
TEAL = (13, 148, 136)
TEAL_BRIGHT = (20, 184, 166)
MINT = (94, 234, 212)
WHITE = (255, 255, 255)
SLATE_LIGHT = (148, 163, 184)


def make_gradient_bg(w: int, h: int, top_color=NAVY, mid_color=NAVY_MID, glow_color=TEAL_DEEP, glow_pos=(0.5, 0.42), glow_radius=0.58) -> Image.Image:
    """Create a smooth deep-navy background with a subtle teal radial glow."""
    # Compute at reduced resolution then bicubic upscale for speed & silky smoothness
    sw = max(64, min(320, w // 3 or 64))
    sh = max(64, min(320, h // 3 or 64))
    img = Image.new("RGBA", (sw, sh))
    px = img.load()
    gx = glow_pos[0] * sw
    gy = glow_pos[1] * sh
    gr = max(sw, sh) * glow_radius
    inv_gr = 1.0 / max(1.0, gr)
    for y in range(sh):
        ty = y / max(1, sh - 1)
        # subtle vertical navy gradient
        br = top_color[0] + (mid_color[0] - top_color[0]) * (ty * 0.85)
        bg = top_color[1] + (mid_color[1] - top_color[1]) * (ty * 0.85)
        bb = top_color[2] + (mid_color[2] - top_color[2]) * (ty * 0.85)
        for x in range(sw):
            dx = x - gx
            dy = y - gy
            d = math.sqrt(dx * dx + dy * dy) * inv_gr
            g = max(0.0, 1.0 - d)
            g = g * g * 0.72
            r = int(min(255, br + (glow_color[0] - br) * g))
            gg = int(min(255, bg + (glow_color[1] - bg) * g))
            b = int(min(255, bb + (glow_color[2] - bb) * g))
            px[x, y] = (r, gg, b, 255)
    return img.resize((w, h), Image.Resampling.BICUBIC)


def shield_polygon(cx: float, cy: float, size: float, inset: float = 0.0) -> list[tuple[float, float]]:
    """Build a refined geometric shield polygon centered at (cx, cy)."""
    s = size * (1.0 - inset)
    hw = s * 0.42
    top_y = cy - s * 0.48
    shoulder_y = cy - s * 0.30
    curve_start = cy - s * 0.02
    bot_y = cy + s * 0.50

    pts: list[tuple[float, float]] = [
        (cx, top_y),
        (cx + hw * 0.96, shoulder_y),
    ]
    # Smooth right curve down to bottom tip
    steps = 36
    for i in range(1, steps + 1):
        t = i / steps
        if t < 0.35:
            u = t / 0.35
            x = cx + hw * (0.96 + 0.04 * math.sin(u * math.pi * 0.5))
            y = shoulder_y + (curve_start - shoulder_y) * u
        else:
            u = (t - 0.35) / 0.65
            # ease-in curve to sharp-soft point
            x = cx + hw * (1.0 - u ** 1.55)
            y = curve_start + (bot_y - curve_start) * (1.0 - (1.0 - u) ** 1.25)
        pts.append((x, y))
    # Mirror left side back up to top
    for i in range(steps - 1, -1, -1):
        rx, ry = pts[2 + i]
        pts.append((2 * cx - rx, ry))
    return pts


def draw_shield_mark(canvas: Image.Image, cx: float, cy: float, size: float, with_shadow: bool = True, monochrome: bool = False) -> None:
    """Draw the antialiased SkillProof shield-checkmark emblem onto an RGBA canvas."""
    scale = 4
    pad = int(size * 0.35)
    box = int(size + pad * 2)
    hi_box = box * scale
    hcx = hi_box / 2.0
    hcy = hi_box / 2.0
    hsize = size * scale

    outer_pts = shield_polygon(hcx, hcy, hsize, inset=0.0)
    inner_pts = shield_polygon(hcx, hcy, hsize, inset=0.115)

    mark = Image.new("RGBA", (hi_box, hi_box), (0, 0, 0, 0))

    if monochrome:
        draw = ImageDraw.Draw(mark)
        draw.polygon(outer_pts, fill=(255, 255, 255, 255))
        # Carve out checkmark as transparent for Android themed icons
        check_pts = [
            (hcx - hsize * 0.19, hcy + hsize * 0.01),
            (hcx - hsize * 0.05, hcy + hsize * 0.15),
            (hcx + hsize * 0.21, hcy - hsize * 0.12),
        ]
        draw.line(check_pts, fill=(0, 0, 0, 0), width=max(4, int(hsize * 0.115)), joint="curve")
        for px, py in check_pts:
            r = max(2, int(hsize * 0.0575))
            draw.ellipse((px - r, py - r, px + r, py + r), fill=(0, 0, 0, 0))
        small = mark.resize((box, box), Image.Resampling.LANCZOS)
        canvas.alpha_composite(small, (int(cx - box / 2), int(cy - box / 2)))
        return

    if with_shadow:
        shadow = Image.new("RGBA", (hi_box, hi_box), (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shadow)
        offset_y = hsize * 0.045
        sdraw.polygon([(x, y + offset_y) for x, y in outer_pts], fill=(2, 6, 23, 145))
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=hsize * 0.055))
        mark.alpha_composite(shadow)

    # Outer teal-to-mint rim gradient masked to shield
    rim_mask = Image.new("L", (hi_box, hi_box), 0)
    ImageDraw.Draw(rim_mask).polygon(outer_pts, fill=255)
    rim_grad = Image.new("RGBA", (hi_box, hi_box))
    gpx = rim_grad.load()
    for y in range(0, hi_box, 4):
        t = y / max(1, hi_box - 1)
        r = int(MINT[0] + (TEAL[0] - MINT[0]) * t)
        g = int(MINT[1] + (TEAL[1] - MINT[1]) * t)
        b = int(MINT[2] + (TEAL[2] - MINT[2]) * t)
        for y2 in range(y, min(hi_box, y + 4)):
            for x in range(hi_box):
                gpx[x, y2] = (r, g, b, 255)
    mark.paste(rim_grad, (0, 0), rim_mask)

    # Inner deep-teal body gradient masked to inner shield
    inner_mask = Image.new("L", (hi_box, hi_box), 0)
    ImageDraw.Draw(inner_mask).polygon(inner_pts, fill=255)
    body_grad = Image.new("RGBA", (hi_box, hi_box))
    bpx = body_grad.load()
    for y in range(0, hi_box, 4):
        t = y / max(1, hi_box - 1)
        r = int(TEAL_BRIGHT[0] + (10 - TEAL_BRIGHT[0]) * t)
        g = int(TEAL_BRIGHT[1] + (102 - TEAL_BRIGHT[1]) * t)
        b = int(TEAL_BRIGHT[2] + (98 - TEAL_BRIGHT[2]) * t)
        for y2 in range(y, min(hi_box, y + 4)):
            for x in range(hi_box):
                bpx[x, y2] = (r, g, b, 255)
    # Soft top specular sheen inside the shield
    sheen = Image.new("RGBA", (hi_box, hi_box), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).ellipse(
        (hcx - hsize * 0.45, hcy - hsize * 0.72, hcx + hsize * 0.45, hcy - hsize * 0.02),
        fill=(255, 255, 255, 42),
    )
    body_grad.alpha_composite(sheen)
    mark.paste(body_grad, (0, 0), inner_mask)

    # Crisp white verified checkmark with subtle dark drop-shadow
    check_pts = [
        (hcx - hsize * 0.185, hcy + hsize * 0.015),
        (hcx - hsize * 0.045, hcy + hsize * 0.155),
        (hcx + hsize * 0.205, hcy - hsize * 0.115),
    ]
    stroke_w = max(6, int(hsize * 0.11))
    cap_r = stroke_w / 2.0

    ck_shadow = Image.new("RGBA", (hi_box, hi_box), (0, 0, 0, 0))
    csd = ImageDraw.Draw(ck_shadow)
    sh_pts = [(x, y + hsize * 0.022) for x, y in check_pts]
    csd.line(sh_pts, fill=(4, 47, 46, 120), width=stroke_w, joint="curve")
    for px, py in sh_pts:
        csd.ellipse((px - cap_r, py - cap_r, px + cap_r, py + cap_r), fill=(4, 47, 46, 120))
    ck_shadow = ck_shadow.filter(ImageFilter.GaussianBlur(radius=hsize * 0.018))
    mark.alpha_composite(ck_shadow)

    draw = ImageDraw.Draw(mark)
    draw.line(check_pts, fill=WHITE + (255,), width=stroke_w, joint="curve")
    for px, py in check_pts:
        draw.ellipse((px - cap_r, py - cap_r, px + cap_r, py + cap_r), fill=WHITE + (255,))

    small = mark.resize((box, box), Image.Resampling.LANCZOS)
    canvas.alpha_composite(small, (int(cx - box / 2), int(cy - box / 2)))


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/calibrib.ttf" if bold else "C:/Windows/Fonts/calibri.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def generate_launcher_icons() -> None:
    legacy_sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    fg_sizes = {
        "mipmap-mdpi": 108,
        "mipmap-hdpi": 162,
        "mipmap-xhdpi": 216,
        "mipmap-xxhdpi": 324,
        "mipmap-xxxhdpi": 432,
    }

    for folder, size in legacy_sizes.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)

        # Standard rounded-square launcher icon
        base = make_gradient_bg(size, size, top_color=NAVY, mid_color=NAVY_MID, glow_color=(13, 102, 98), glow_pos=(0.5, 0.36), glow_radius=0.68)
        draw_shield_mark(base, size / 2, size / 2 + size * 0.01, size * 0.64, with_shadow=True)

        # Rounded squircle mask
        mask = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * 0.22), fill=255)
        mask = mask.resize((size, size), Image.Resampling.LANCZOS)
        sq = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        sq.paste(base, (0, 0), mask)
        sq.save(out_dir / "ic_launcher.png", "PNG", optimize=True)

        # Round launcher icon
        rmask = Image.new("L", (size * 4, size * 4), 0)
        ImageDraw.Draw(rmask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
        rmask = rmask.resize((size, size), Image.Resampling.LANCZOS)
        rnd = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        rnd.paste(base, (0, 0), rmask)
        rnd.save(out_dir / "ic_launcher_round.png", "PNG", optimize=True)

        # Adaptive icon foreground (centered cleanly inside 66/108 safe zone)
        fg_size = fg_sizes[folder]
        fg = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
        draw_shield_mark(fg, fg_size / 2, fg_size / 2, fg_size * 0.46, with_shadow=True)
        fg.save(out_dir / "ic_launcher_foreground.png", "PNG", optimize=True)

    print("Generated launcher icons for mdpi..xxxhdpi")


def make_splash(w: int, h: int) -> Image.Image:
    """Create a crisp branded splash screen for any aspect ratio."""
    img = make_gradient_bg(w, h, top_color=NAVY, mid_color=(11, 24, 42), glow_color=(13, 100, 96), glow_pos=(0.5, 0.44), glow_radius=0.48)
    min_dim = min(w, h)
    shield_sz = min_dim * 0.28
    center_y = h * 0.43 if h >= w else h * 0.39
    draw_shield_mark(img, w / 2, center_y, shield_sz, with_shadow=True)

    draw = ImageDraw.Draw(img)
    title_sz = max(18, int(min_dim * 0.082))
    sub_sz = max(10, int(min_dim * 0.029))
    title_font = load_font(title_sz, bold=True)
    sub_font = load_font(sub_sz, bold=False)

    title = "SkillProof"
    tb = draw.textbbox((0, 0), title, font=title_font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    title_y = center_y + shield_sz * 0.62
    draw.text((w / 2 - tw / 2, title_y), title, font=title_font, fill=WHITE + (255,))

    sub = "VERIFIED ABILITY  •  CYBERSPADE"
    sb = draw.textbbox((0, 0), sub, font=sub_font)
    sw = sb[2] - sb[0]
    sub_y = title_y + th + max(18, int(min_dim * 0.045))
    draw.text((w / 2 - sw / 2, sub_y), sub, font=sub_font, fill=MINT + (220,))

    # Subtle bottom bar accent
    foot_font = load_font(max(9, int(min_dim * 0.024)), bold=False)
    foot = "CodeBharat 2026  ·  PS3"
    fb = draw.textbbox((0, 0), foot, font=foot_font)
    fw = fb[2] - fb[0]
    draw.text((w / 2 - fw / 2, h - max(28, int(h * 0.075))), foot, font=foot_font, fill=SLATE_LIGHT + (165,))

    return img


def generate_splashes() -> None:
    targets = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (w, h) in targets.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        splash = make_splash(w, h)
        splash.convert("RGB").save(out_dir / "splash.png", "PNG", optimize=True)
    print("Generated branded splash screens for all densities")


def main() -> None:
    generate_launcher_icons()
    generate_splashes()


if __name__ == "__main__":
    main()
