#!/usr/bin/env python3
"""Generate a 'piled snow with icicle drips' SVG edge for the festive popup.

The SVG is a wide, short strip meant to sit on the TOP inner edge of the card:
a soft lumpy white mound with a few drips/icicles hanging below it. It uses a
viewBox so it scales to any width (preserveAspectRatio none → stretches).

Output: src/components/AppDownload/snow-edge.svg
"""
import math
import os
import random

random.seed(7)  # stable output

W, H = 1200, 120          # viewBox; stretched horizontally by the CSS
MOUND_TOP = 8             # how high the snow sits
BUMPS = 22                # number of lumps across the top mound

def mound_path():
    """A lumpy snow mound filling the top, with a wavy bottom edge."""
    pts = []
    # top edge — nearly flat, slight lumps
    step = W / BUMPS
    y_base = 42
    for i in range(BUMPS + 1):
        x = i * step
        y = y_base + random.uniform(-6, 10) - (MOUND_TOP if i % 2 == 0 else 0)
        pts.append((x, max(10, y)))
    # Build a smooth path across the bottom of the mound using quadratic curves
    d = f"M -20 -20 L -20 {pts[0][1]:.1f} "
    for i in range(1, len(pts)):
        x0, y0 = pts[i - 1]
        x1, y1 = pts[i]
        mx = (x0 + x1) / 2
        my = (y0 + y1) / 2 + random.uniform(-4, 10)
        d += f"Q {x0:.1f} {y0:.1f} {mx:.1f} {my:.1f} "
    d += f"L {W + 20} {pts[-1][1]:.1f} L {W + 20} -20 Z"
    return d

def drips():
    """A few rounded icicle drips hanging below the mound."""
    out = []
    n = 7
    for i in range(n):
        cx = (i + 0.5) * (W / n) + random.uniform(-40, 40)
        top = 44 + random.uniform(-4, 8)
        length = random.uniform(20, 56)
        rw = random.uniform(10, 18)   # drip half-width at top
        rb = rw * 0.6
        bottom = top + length
        # teardrop: two side curves meeting at a rounded tip
        d = (f"M {cx - rw:.1f} {top:.1f} "
             f"C {cx - rw:.1f} {top + length*0.5:.1f} {cx - rb:.1f} {bottom - 6:.1f} {cx:.1f} {bottom:.1f} "
             f"C {cx + rb:.1f} {bottom - 6:.1f} {cx + rw:.1f} {top + length*0.5:.1f} {cx + rw:.1f} {top:.1f} Z")
        out.append(d)
    return out

def build():
    mound = mound_path()
    drip_paths = drips()
    drip_svg = "\n".join(
        f'    <path d="{d}" fill="url(#snowGrad)" />' for d in drip_paths
    )
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="none">
  <defs>
    <linearGradient id="snowGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.7" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#e8eef5"/>
    </linearGradient>
    <filter id="soft" x="-5%" y="-5%" width="110%" height="140%">
      <feGaussianBlur stdDeviation="0.6"/>
    </filter>
  </defs>
  <g filter="url(#soft)">
{drip_svg}
    <path d="{mound}" fill="url(#snowGrad)"/>
    <!-- a faint blue shading line under the mound for depth -->
    <path d="{mound}" fill="none" stroke="#cdd9e6" stroke-opacity="0.5" stroke-width="1.5"/>
  </g>
</svg>
'''
    out = os.path.join(os.path.dirname(__file__), "..", "src",
                       "components", "AppDownload", "snow-edge.svg")
    out = os.path.normpath(out)
    with open(out, "w") as f:
        f.write(svg)
    print("wrote", out, f"({len(svg)} bytes)")

if __name__ == "__main__":
    build()
