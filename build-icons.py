#!/usr/bin/env python3
"""Generate the Float Suite icon set.

One flat SVG per app is the source of truth. The art follows the in-app
design system: flat fills, thick dark borders, a hard offset shadow and the
same accent colours used by the UI tokens. No gradients, blur or glow.

PNG/ICO files are rendered from the SVGs with rsvg-convert, so every
platform icon stays in sync with the brand art.
"""
import os
import struct
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'favicons')

INK = '#15151A'      # --c-border / --c-text
BLACK = INK
WHITE = '#FFFFFF'
YELLOW = '#FFDE59'   # suite / Paint.web
PINK = '#F272B6'     # Inkling
BLUE = '#2F6FED'     # Thesis
PURPLE = '#7C3AED'   # Notebase
RED = '#FF3355'      # paint accent

# Shared frame: 104x104 tile at (8,8), 6px ink border, hard 8px offset shadow.
# Every page uses the same rectangle, so the family reads as one set.
SHADOW = '<rect x="16" y="16" width="104" height="104" rx="12" fill="%s"/>' % INK
TILE = '<rect x="8" y="8" width="104" height="104" rx="12" fill="%s" stroke="%s" stroke-width="6"/>'


def svg(body, bg=YELLOW):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" '
        'width="128" height="128">\n'
        '  <!-- Flat neo-brutalist Float Suite mark: flat fill, ink border, hard shadow. -->\n'
        '  ' + SHADOW + '\n'
        '  ' + (TILE % (bg, INK)) + '\n'
        + body +
        '</svg>\n'
    )


# ---------------------------------------------------------------- Suite
FLOAT = svg('''  <!-- Block "F" plus four app pixels. -->
  <rect x="34" y="30" width="14" height="68" fill="%s"/>
  <rect x="34" y="30" width="44" height="14" fill="%s"/>
  <rect x="34" y="57" width="32" height="14" fill="%s"/>
  <g stroke="%s" stroke-width="3">
    <rect x="82" y="31" width="12" height="12" fill="%s"/>
    <rect x="96" y="31" width="12" height="12" fill="%s"/>
    <rect x="82" y="45" width="12" height="12" fill="%s"/>
    <rect x="96" y="45" width="12" height="12" fill="%s"/>
  </g>
''' % (INK, INK, INK, INK, PINK, BLUE, PURPLE, WHITE))

# ---------------------------------------------------------------- Paint.web
PAINT = svg('''  <!-- Diagonal brush: ink handle, white ferrule, red bristles, one drip. -->
  <g transform="rotate(-45 64 64)">
    <rect x="57" y="22" width="14" height="34" rx="4" fill="%s"/>
    <rect x="53" y="54" width="22" height="18" fill="%s" stroke="%s" stroke-width="5"/>
    <path d="M 53 72 L 75 72 L 69 94 L 59 94 Z" fill="%s" stroke="%s"
          stroke-width="5" stroke-linejoin="round"/>
  </g>
  <circle cx="28" cy="98" r="8" fill="%s"/>
  <circle cx="26" cy="96" r="2.6" fill="%s"/>
''' % (INK, WHITE, INK, RED, INK, INK, WHITE))

# ---------------------------------------------------------------- Inkling
INKLING = svg('''  <!-- Pen nib: bold silhouette, white counter and slit. -->
  <path d="M 64 20 L 84 60 C 87 78 74 100 64 108 C 54 100 41 78 44 60 Z"
        fill="%s" stroke="%s" stroke-width="6" stroke-linejoin="round"/>
  <circle cx="64" cy="60" r="8" fill="%s"/>
  <line x1="64" y1="70" x2="64" y2="94" stroke="%s" stroke-width="5" stroke-linecap="round"/>
  <line x1="52" y1="50" x2="55" y2="60" stroke="%s" stroke-width="4" stroke-linecap="round"/>
''' % (INK, INK, WHITE, WHITE, WHITE), PINK)

# ---------------------------------------------------------------- Thesis
THESIS = svg('''  <!-- Open book with ink page lines and a yellow bookmark. -->
  <path d="M 20 40 C 34 34 50 36 62 44 L 62 96 C 50 88 34 86 20 92 Z"
        fill="%s" stroke="%s" stroke-width="6" stroke-linejoin="round"/>
  <path d="M 108 40 C 94 34 78 36 66 44 L 66 96 C 78 88 94 86 108 92 Z"
        fill="%s" stroke="%s" stroke-width="6" stroke-linejoin="round"/>
  <path d="M 62 44 L 66 44 L 66 96 L 62 96 Z" fill="%s"/>
  <g stroke="%s" stroke-width="5" stroke-linecap="round">
    <line x1="28" y1="54" x2="54" y2="59"/>
    <line x1="28" y1="68" x2="54" y2="73"/>
    <line x1="28" y1="82" x2="46" y2="86"/>
    <line x1="74" y1="59" x2="100" y2="54"/>
    <line x1="74" y1="73" x2="100" y2="68"/>
  </g>
  <path d="M 84 42 L 98 42 L 98 70 L 91 63 L 84 70 Z"
        fill="%s" stroke="%s" stroke-width="5" stroke-linejoin="round"/>
''' % (WHITE, INK, WHITE, INK, INK, INK, YELLOW, INK), BLUE)

# ---------------------------------------------------------------- Notebase
NOTES = svg('''  <!-- Note card with list marks and a pink tag on the edge. -->
  <rect x="26" y="18" width="76" height="92" fill="%s" stroke="%s" stroke-width="6"/>
  <g fill="%s">
    <rect x="36" y="34" width="9" height="9"/>
    <rect x="36" y="54" width="9" height="9"/>
    <rect x="36" y="74" width="9" height="9"/>
  </g>
  <g stroke="%s" stroke-linecap="round">
    <line x1="52" y1="38" x2="92" y2="38" stroke-width="8"/>
    <line x1="52" y1="58" x2="84" y2="58" stroke-width="6"/>
    <line x1="52" y1="78" x2="88" y2="78" stroke-width="6"/>
  </g>
  <path d="M 82 18 L 96 18 L 96 44 L 89 37 L 82 44 Z"
        fill="%s" stroke="%s" stroke-width="5" stroke-linejoin="round"/>
''' % (WHITE, INK, INK, INK, RED, INK), PURPLE)

SOURCES = {
    'paint': PAINT,
    'inkling': INKLING,
    'thesis': THESIS,
    'notes': NOTES,
    'float': FLOAT,
}

SIZES = [16, 32, 48, 180, 256, 512]


def write_ico(pngs, dest):
    """Pack PNGs into a Windows .ico (PNG-compressed entries, Vista+)."""
    offset = 6 + 16 * len(pngs)
    header = struct.pack('<HHH', 0, 1, len(pngs))
    table = []
    payload = []
    for size, data in pngs:
        table.append(struct.pack(
            '<BBBBHHII',
            0 if size >= 256 else size,
            0 if size >= 256 else size,
            0, 0, 1, 32, len(data), offset
        ))
        payload.append(data)
        offset += len(data)
    with open(dest, 'wb') as f:
        f.write(header + b''.join(table) + b''.join(payload))


def main():
    os.makedirs(OUT, exist_ok=True)
    import shutil

    for name, source in SOURCES.items():
        svg_path = os.path.join(OUT, name + '.svg')
        with open(svg_path, 'w') as f:
            f.write(source)

        for size in SIZES:
            dest = os.path.join(OUT, '%s-%d.png' % (name, size))
            subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size),
                            '-b', 'none', svg_path, '-o', dest], check=True)

        shutil.copyfile(os.path.join(OUT, '%s-180.png' % name),
                        os.path.join(OUT, '%s-apple-touch.png' % name))
        shutil.copyfile(os.path.join(OUT, '%s-512.png' % name),
                        os.path.join(OUT, '%s-icon.png' % name))

        ico_sizes = [16, 32, 48, 256]
        pngs = [(s, open(os.path.join(OUT, '%s-%d.png' % (name, s)), 'rb').read())
                for s in ico_sizes]
        write_ico(pngs, os.path.join(OUT, name + '.ico'))
        print('rendered', name)


if __name__ == '__main__':
    main()
