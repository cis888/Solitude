# update_pawn_font.py
import os
from fontTools.ttLib import TTFont

SOURCE_FONT_PATH = "ludofont - alt.ttf"
TARGET_FONT_PATH = "ludofont.ttf"
OLD_CODEPOINT = 0x1F480
NEW_CODEPOINT = 0x2620

def main():
    if not os.path.exists(SOURCE_FONT_PATH):
        raise FileNotFoundError(f"{SOURCE_FONT_PATH} im aktuellen Ordner nicht gefunden!")

    font = TTFont(SOURCE_FONT_PATH)
    cmap = font.getBestCmap() or {}
    if OLD_CODEPOINT not in cmap:
        raise KeyError(f"U+1F480 ist nicht in {SOURCE_FONT_PATH} enthalten!")

    glyph_name = cmap[OLD_CODEPOINT]

    for table in font["cmap"].tables:
        if table.isUnicode():
            if OLD_CODEPOINT in table.cmap:
                del table.cmap[OLD_CODEPOINT]
            table.cmap[NEW_CODEPOINT] = glyph_name

    font.save(TARGET_FONT_PATH)
    print(f"Fertig! In {SOURCE_FONT_PATH} nur Codepoint U+1F480 auf U+2620 ({glyph_name}) geaendert und als {TARGET_FONT_PATH} gespeichert.")

if __name__ == "__main__":
    main()
