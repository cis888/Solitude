# inspect_glyphs_all.py
import os
import re
from fontTools.ttLib import TTFont

SOLITUDE_FONT = "ludofont.ttf"
LUDO_DIR = r"F:\Games\SuperDice\Ludo"
EXTENSIONS = (".html", ".js", ".css", ".py")

def collect_files(folder, label):
    result = []
    if not os.path.isdir(folder):
        return result
    for fname in sorted(os.listdir(folder)):
        full = os.path.join(folder, fname)
        if not os.path.isfile(full):
            continue
        if not fname.lower().endswith(EXTENSIONS):
            continue
        if "kopie" in fname.lower():
            continue
        if fname.startswith(("inspect_", "fix_", "update_")):
            continue
        result.append((label, fname, full))
    return result

def get_css_blocks(html_path):
    if not os.path.exists(html_path):
        return {}
    text = open(html_path, "r", encoding="utf-8").read()
    blocks = {}
    for m in re.finditer(r'([^{}\n]+)\{([^{}]+)\}', text):
        sel = m.group(1).strip()
        body = " ".join(line.strip() for line in m.group(2).strip().splitlines())
        if any(k in sel.lower() or k in body.lower() for k in ("ludofont", "pawn", "glyph", "brand", "sound", "body", "font-family", "font-variant", "font-weight")):
            blocks[sel] = body
    return blocks

def inspect_font_table(font_path):
    f = TTFont(font_path)
    fmt4 = {}
    fmt12 = {}
    for t in f["cmap"].tables:
        if t.format == 4 and t.isUnicode():
            fmt4 = dict(t.cmap)
        elif t.format == 12 and t.isUnicode():
            fmt12 = dict(t.cmap)

    gdef_classes = {}
    if "GDEF" in f and getattr(f["GDEF"].table, "GlyphClassDef", None):
        gdef_classes = dict(f["GDEF"].table.GlyphClassDef.classDefs)

    rows = []
    for cp in sorted(set(fmt4.keys()) | set(fmt12.keys())):
        gname = fmt12.get(cp) or fmt4.get(cp)
        glyf = f["glyf"][gname]
        adv, lsb = f["hmtx"].metrics[gname]
        rows.append({
            "cp": cp,
            "hex": f"{cp:04X}",
            "char": chr(cp),
            "gname": gname,
            "fmt4": cp in fmt4,
            "fmt12": cp in fmt12,
            "gdef": gdef_classes.get(gname, None),
            "contours": glyf.numberOfContours,
            "adv": adv,
            "lsb": lsb,
            "bounds": (glyf.xMin, glyf.yMin, glyf.xMax, glyf.yMax) if glyf.numberOfContours != 0 else None
        })
    return rows

def find_occurrences(cp_hex, cp_char, all_files):
    pattern = re.compile(
        rf'(\\u\{{{cp_hex}\}}|&#x{cp_hex};|0x{cp_hex}|\b{cp_hex}\b|{re.escape(cp_char)})',
        re.IGNORECASE
    )
    matches = []
    for label, fname, full in all_files:
        lines = open(full, "r", encoding="utf-8", errors="replace").readlines()
        for idx, line in enumerate(lines, start=1):
            if pattern.search(line):
                start = max(0, idx - 3)
                end = min(len(lines), idx + 3)
                context = []
                for c_idx in range(start, end):
                    prefix = ">>>" if (c_idx + 1) == idx else "   "
                    context.append(f"      {prefix} {c_idx + 1:>4}: {lines[c_idx].rstrip()}")
                matches.append((label, fname, idx, line.rstrip(), "\n".join(context)))
    return matches

def main():
    if not os.path.exists(SOLITUDE_FONT):
        raise FileNotFoundError(f"{SOLITUDE_FONT} nicht gefunden!")

    glyphs = inspect_font_table(SOLITUDE_FONT)
    all_files = collect_files(".", "SOLITUDE") + collect_files(LUDO_DIR, "LUDO")

    print("=" * 95)
    print("1. ALLE GLYPHEN IN ludofont.ttf (KOMPLETTE TABELLEN-DATEN)")
    print("=" * 95)
    for g in glyphs:
        print(
            f"  U+{g['hex']} ({g['char']}) | Glyph={g['gname']:<10} | "
            f"Fmt4={str(g['fmt4']):<5} | Fmt12={str(g['fmt12']):<5} | "
            f"GDEF={str(g['gdef']):<4} | Konturen={g['contours']:<3} | "
            f"Breite={g['adv']} | LSB={g['lsb']} | Bounds={g['bounds']}"
        )

    print("\n" + "=" * 95)
    print("2. ALLE FONT- & GLYPHEN-RELEVANTEN CSS-REGELN (SOLITUDE vs. LUDO)")
    print("=" * 95)
    print("  --- solitude.html ---")
    for sel, body in get_css_blocks("solitude.html").items():
        print(f"    {sel} {{ {body} }}")
    print("  --- ludo3468.html ---")
    for sel, body in get_css_blocks(os.path.join(LUDO_DIR, "ludo3468.html")).items():
        print(f"    {sel} {{ {body} }}")

    print("\n" + "=" * 95)
    print("3. JEDE EINZELNE GLYPHE IN ALLEN SKRIPTEN (SOLITUDE + LUDO) MIT KONTEXT")
    print("=" * 95)
    for g in glyphs:
        print(f"\n{'#' * 95}")
        print(f"GLYPHE: U+{g['hex']}  Zeichen: {g['char']}  Name: {g['gname']}  (GDEF={g['gdef']}, Fmt4={g['fmt4']}, Fmt12={g['fmt12']})")
        print(f"{'#' * 95}")
        hits = find_occurrences(g["hex"], g["char"], all_files)
        if not hits:
            print("  -> KEINE FUNDSTELLE IN DEN SKRIPTEN.")
            continue
        for label, fname, line_no, raw_line, ctx in hits:
            print(f"  [{label}] {fname} (Zeile {line_no}):")
            print(ctx)

if __name__ == "__main__":
    main()
