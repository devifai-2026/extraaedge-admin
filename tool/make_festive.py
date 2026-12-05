#!/usr/bin/env python3
"""Generate the festive popup assets to match the reference promo:
  - snow-edge.svg   : piled snow + icicles for the TOP edge (regenerated)
  - snow-ground.svg : snowy mounded ground for the BOTTOM edge
  - garland.svg      : a string of lights draping between the two top corners
  - hero-gifts.svg   : a stack of wrapped presents with snow on top (centerpiece)
  - santa-cap.svg    : a santa cap for the top-right corner

All use viewBox so CSS can stretch/scale them. Output into the AppDownload dir.
"""
import math, os, random

OUT = os.path.normpath(os.path.join(os.path.dirname(__file__), "..",
                                    "src", "components", "AppDownload"))

def write(name, svg):
    p = os.path.join(OUT, name)
    with open(p, "w") as f:
        f.write(svg)
    print("wrote", p, f"({len(svg)}b)")

# ---------------------------------------------------------------- snow top edge
def snow_edge():
    random.seed(7)
    W, H, BUMPS = 1200, 120, 24
    step = W / BUMPS
    pts = []
    for i in range(BUMPS + 1):
        x = i * step
        y = 40 + random.uniform(-6, 12)
        pts.append((x, max(12, y)))
    d = f"M -20 -20 L -20 {pts[0][1]:.1f} "
    for i in range(1, len(pts)):
        x0, y0 = pts[i-1]; x1, y1 = pts[i]
        mx, my = (x0+x1)/2, (y0+y1)/2 + random.uniform(-4, 10)
        d += f"Q {x0:.1f} {y0:.1f} {mx:.1f} {my:.1f} "
    d += f"L {W+20} {pts[-1][1]:.1f} L {W+20} -20 Z"
    # icicle drips
    drips = []
    n = 8
    for i in range(n):
        cx = (i+0.5)*(W/n) + random.uniform(-30, 30)
        top = 42 + random.uniform(-4, 8)
        length = random.uniform(24, 60); rw = random.uniform(9, 16); rb = rw*0.55
        b = top+length
        drips.append(f"M {cx-rw:.1f} {top:.1f} C {cx-rw:.1f} {top+length*0.5:.1f} {cx-rb:.1f} {b-6:.1f} {cx:.1f} {b:.1f} "
                     f"C {cx+rb:.1f} {b-6:.1f} {cx+rw:.1f} {top+length*0.5:.1f} {cx+rw:.1f} {top:.1f} Z")
    dripsvg = "\n".join(f'    <path d="{x}" fill="url(#sg)"/>' for x in drips)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="none">
  <defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#ffffff"/><stop offset="1" stop-color="#e8eef5"/>
  </linearGradient></defs>
  <g>
{dripsvg}
    <path d="{d}" fill="url(#sg)"/>
  </g>
</svg>
'''

# ------------------------------------------------------------- snowy bottom ground
def snow_ground():
    random.seed(11)
    W, H, BUMPS = 1200, 140, 10
    step = W / BUMPS
    # top of the mound is wavy (snow drifts), bottom is flat (card edge)
    pts = []
    for i in range(BUMPS + 1):
        x = i*step
        y = 70 + random.uniform(-26, 18)
        pts.append((x, y))
    d = f"M -20 {H+20} L -20 {pts[0][1]:.1f} "
    for i in range(1, len(pts)):
        x0,y0 = pts[i-1]; x1,y1 = pts[i]
        mx,my = (x0+x1)/2, (y0+y1)/2 + random.uniform(-14, 8)
        d += f"Q {x0:.1f} {y0:.1f} {mx:.1f} {my:.1f} "
    d += f"L {W+20} {pts[-1][1]:.1f} L {W+20} {H+20} Z"
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="none">
  <defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef3f8"/>
  </linearGradient></defs>
  <path d="{d}" fill="url(#gg)"/>
</svg>
'''

# ------------------------------------------------------------- corner garland
def garland():
    # A cord sagging in a shallow V from top-left to top-right, bulbs hanging below.
    W, H = 1000, 160
    # two drooping arcs meeting at a low centre
    cord = (f"M 20 20 Q 250 150 500 150 Q 750 150 980 20")
    colors = ["#ffd23f", "#ff7b54", "#ffd23f", "#ff7b54", "#ffd23f",
              "#ff7b54", "#ffd23f", "#ff7b54", "#ffd23f"]
    bulbs = []
    N = len(colors)
    # sample points along the quadratic-ish arc (approximate with param)
    def pt(t):
        # two-segment quadratic: 0..0.5 left arc, 0.5..1 right arc
        if t <= 0.5:
            u = t/0.5
            x = (1-u)**2*20 + 2*(1-u)*u*250 + u**2*500
            y = (1-u)**2*20 + 2*(1-u)*u*150 + u**2*150
        else:
            u = (t-0.5)/0.5
            x = (1-u)**2*500 + 2*(1-u)*u*750 + u**2*980
            y = (1-u)**2*150 + 2*(1-u)*u*150 + u**2*20
        return x, y
    for i in range(N):
        t = (i+0.5)/N
        x, y = pt(t)
        c = colors[i]
        bulbs.append(f'<line x1="{x:.0f}" y1="{y:.0f}" x2="{x:.0f}" y2="{y+10:.0f}" stroke="#7a3b10" stroke-width="2"/>')
        bulbs.append(f'<ellipse cx="{x:.0f}" cy="{y+22:.0f}" rx="12" ry="15" fill="{c}" filter="url(#glow)"/>')
        bulbs.append(f'<ellipse cx="{x-3:.0f}" cy="{y+17:.0f}" rx="3" ry="4" fill="#ffffff" opacity="0.6"/>')
    bulbsvg = "\n    ".join(bulbs)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="none">
  <defs><filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
    <feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter></defs>
  <path d="{cord}" fill="none" stroke="#5a2a0a" stroke-width="3"/>
    {bulbsvg}
</svg>
'''

# ------------------------------------------------------------- hero gift stack
def hero_gifts():
    """A premium 3D wrapped present: isometric box (top + two faces), patterned
    wrapping paper, a lush multi-loop gold ribbon bow, highlights, a snow cap,
    and a soft contact shadow. Plus a small second gift behind for depth."""
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 300" width="340" height="300">
  <defs>
    <!-- red box faces -->
    <linearGradient id="rFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f05a5a"/><stop offset="1" stop-color="#c01f2e"/></linearGradient>
    <linearGradient id="rSide"  x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9e1322"/><stop offset="1" stop-color="#7d0e1b"/></linearGradient>
    <linearGradient id="rTop"   x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7b7b"/><stop offset="1" stop-color="#e23b43"/></linearGradient>
    <!-- gold ribbon -->
    <linearGradient id="gold"  x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="0.5" stop-color="#f6b93b"/><stop offset="1" stop-color="#c77d14"/></linearGradient>
    <linearGradient id="goldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6dc"/><stop offset="1" stop-color="#e8a52c"/></linearGradient>
    <radialGradient id="snow" cx="0.5" cy="0.1" r="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6edf5"/></radialGradient>
    <!-- small green gift behind -->
    <linearGradient id="gFront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fd36f"/><stop offset="1" stop-color="#149048"/></linearGradient>
    <linearGradient id="gSide"  x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0f7a3c"/><stop offset="1" stop-color="#0a5e2d"/></linearGradient>
    <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(10)">
      <circle cx="4" cy="4" r="1.6" fill="#ffffff" opacity="0.18"/>
    </pattern>
  </defs>

  <!-- contact shadow -->
  <ellipse cx="180" cy="276" rx="140" ry="16" fill="#4a0b14" opacity="0.38"/>

  <!-- ===== small green gift behind (right) ===== -->
  <g transform="translate(222,150)">
    <polygon points="0,30 54,30 70,16 16,16" fill="#1aa851"/>
    <polygon points="0,30 54,30 54,96 0,96" fill="url(#gFront)"/>
    <polygon points="54,30 70,16 70,82 54,96" fill="url(#gSide)"/>
    <rect x="24" y="30" width="10" height="66" fill="url(#gold)"/>
    <polygon points="24,30 34,30 50,16 40,16" fill="url(#goldH)"/>
    <ellipse cx="34" cy="14" rx="12" ry="8" fill="url(#gold)"/>
    <ellipse cx="50" cy="12" rx="12" ry="8" fill="url(#gold)"/>
    <circle cx="42" cy="14" r="6" fill="#e8a52c"/>
  </g>

  <!-- ===== main red present (isometric) ===== -->
  <g>
    <!-- box body: front + right side + top -->
    <polygon points="60,110 200,110 240,80 100,80" fill="url(#rTop)"/>
    <polygon points="60,110 200,110 200,244 60,244" fill="url(#rFront)"/>
    <polygon points="200,110 240,80 240,214 200,244" fill="url(#rSide)"/>
    <!-- wrapping-paper dot texture on the faces -->
    <polygon points="60,110 200,110 200,244 60,244" fill="url(#dots)"/>
    <polygon points="200,110 240,80 240,214 200,244" fill="url(#dots)"/>
    <!-- subtle top highlight -->
    <polygon points="60,110 200,110 240,80 100,80" fill="#ffffff" opacity="0.08"/>

    <!-- vertical gold ribbon (front + top + side) -->
    <polygon points="118,110 142,110 142,244 118,244" fill="url(#gold)"/>
    <polygon points="118,110 142,110 182,80 158,80" fill="url(#goldH)"/>
    <polygon points="142,110 158,80 158,214 142,244" fill="#d8961f"/>
    <!-- horizontal gold ribbon across the front -->
    <polygon points="60,150 200,150 200,172 60,172" fill="url(#gold)"/>
    <polygon points="200,150 240,120 240,142 200,172" fill="#d8961f"/>
    <!-- ribbon sheen lines -->
    <line x1="123" y1="110" x2="123" y2="244" stroke="#fff7dc" stroke-width="2" opacity="0.6"/>
    <line x1="60" y1="155" x2="200" y2="155" stroke="#fff7dc" stroke-width="2" opacity="0.5"/>

    <!-- ===== lush bow on top ===== -->
    <g transform="translate(150,78)">
      <!-- ribbon tails -->
      <path d="M-6,4 C-26,34 -34,52 -20,56 C-14,46 -8,24 -2,10 Z" fill="url(#gold)"/>
      <path d="M6,4 C26,34 34,52 20,56 C14,46 8,24 2,10 Z" fill="#d8961f"/>
      <!-- left loop -->
      <path d="M-4,0 C-44,-20 -58,10 -34,18 C-20,22 -8,10 -2,4 Z" fill="url(#gold)"/>
      <path d="M-10,4 C-34,-6 -40,8 -28,13 C-20,15 -14,9 -8,6 Z" fill="#c77d14" opacity="0.5"/>
      <!-- right loop -->
      <path d="M4,0 C44,-20 58,10 34,18 C20,22 8,10 2,4 Z" fill="url(#gold)"/>
      <path d="M10,4 C34,-6 40,8 28,13 C20,15 14,9 8,6 Z" fill="#c77d14" opacity="0.5"/>
      <!-- centre knot -->
      <rect x="-9" y="-6" width="18" height="18" rx="5" fill="url(#goldH)"/>
      <rect x="-9" y="-6" width="18" height="18" rx="5" fill="none" stroke="#fff7dc" stroke-width="1" opacity="0.7"/>
    </g>
  </g>
</svg>
'''

# ------------------------------------------------------------- santa cap (corner)
def santa_cap():
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96" width="120" height="96">
  <defs><linearGradient id="cr" x1="0" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#ff5a5a"/><stop offset="1" stop-color="#c81e32"/></linearGradient>
  <radialGradient id="pm" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e9edf2"/></radialGradient></defs>
  <path d="M18 66 C22 28 60 8 96 18 C110 22 112 40 100 44 C84 36 52 40 40 66 Z" fill="url(#cr)"/>
  <path d="M28 58 C36 30 60 16 80 22 C64 26 44 38 40 60 Z" fill="#fff" opacity="0.14"/>
  <g fill="#fff"><circle cx="20" cy="68" r="12"/><circle cx="40" cy="70" r="13"/><circle cx="62" cy="70" r="13"/><circle cx="82" cy="68" r="12"/></g>
  <circle cx="102" cy="40" r="13" fill="url(#pm)"/>
</svg>
'''

if __name__ == "__main__":
    write("snow-edge.svg", snow_edge())
    write("snow-ground.svg", snow_ground())
    write("garland.svg", garland())
    write("hero-gifts.svg", hero_gifts())
    write("santa-cap.svg", santa_cap())
