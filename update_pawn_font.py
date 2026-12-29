# update_pawn_font.py
import os
from fontTools.ttLib import TTFont

SOURCE_FONT_PATH = "ludofont - alt totenkopf.ttf"
TARGET_FONT_PATH = "ludofont.ttf"
CANDIDATE_CODEPOINTS = (0x2620, 0x1F480, 0xE001)
TARGET_CODEPOINT = 0xE001

def main():
    if not os.path.exists(SOURCE_FONT_PATH):
        raise FileNotFoundError(f"{SOURCE_FONT_PATH} nicht gefunden!")

    font = TTFont(SOURCE_FONT_PATH)
    cmap = font.getBestCmap() or {}

    old_cp = next((cp for cp in CANDIDATE_CODEPOINTS if cp in cmap), None)
    if old_cp is None:
        raise KeyError(f"Kein Totenkopf-Codepoint ({[hex(c) for c in CANDIDATE_CODEPOINTS]}) in {SOURCE_FONT_PATH} gefunden!")

    glyph_name = cmap[old_cp]

    for table in font["cmap"].tables:
        if table.isUnicode():
            for cp in CANDIDATE_CODEPOINTS:
                if cp in table.cmap:
                    del table.cmap[cp]
            table.cmap[TARGET_CODEPOINT] = glyph_name

    # Bit 60 = Private Use Area (U+E000..U+F8FF) -> Bit 28 in ulUnicodeRange2
    font["OS/2"].ulUnicodeRange2 |= (1 << 28)

    # GDEF-Klasse 1 (Base Glyph), exakt wie bei uni265F und allen anderen Symbolen
    if "GDEF" in font and getattr(font["GDEF"].table, "GlyphClassDef", None):
        font["GDEF"].table.GlyphClassDef.classDefs[glyph_name] = 1

    font.save(TARGET_FONT_PATH)

    # Ergebnis direkt aus der gespeicherten Zieldatei auslesen und anzeigen
    out = TTFont(TARGET_FONT_PATH)
    gdef_map = dict(out["GDEF"].table.GlyphClassDef.classDefs) if ("GDEF" in out and getattr(out["GDEF"].table, "GlyphClassDef", None)) else {}
    print(f"Fertig! {SOURCE_FONT_PATH} -> {TARGET_FONT_PATH} (U+{old_cp:04X} -> U+{TARGET_CODEPOINT:04X})\n")
    print(f"OS/2 ulUnicodeRange2: {out['OS/2'].ulUnicodeRange2} (Bit 60 PUA aktiv: {bool(out['OS/2'].ulUnicodeRange2 & (1 << 28))})\n")
    for cp, name in sorted(out.getBestCmap().items()):
        in_fmt4 = cp in out["cmap"].getcmap(3, 1).cmap
        in_fmt12 = cp in out["cmap"].getcmap(3, 10).cmap
        print(f"  U+{cp:04X} | {name:<10} | Fmt4={str(in_fmt4):<5} | Fmt12={str(in_fmt12):<5} | GDEF={gdef_map.get(name)} | Konturen={out['glyf'][name].numberOfContours}")

if __name__ == "__main__":
    main()
