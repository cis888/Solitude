# fix_skull_codepoint.py
import os
import re

EXTENSIONS = (".html", ".js")

def propose_replacement(line):
    new_line = re.sub(r'2620', 'E001', line, flags=re.IGNORECASE)
    new_line = new_line.replace('\u2620', '\uE001')
    return new_line

def main():
    files = sorted(
        f for f in os.listdir(".")
        if os.path.isfile(f)
        and f.lower().endswith(EXTENSIONS)
        and "kopie" not in f.lower()
    )

    changes_by_file = {}

    for fname in files:
        with open(fname, "r", encoding="utf-8") as fh:
            lines = fh.readlines()

        file_changes = []
        new_lines = []
        for idx, line in enumerate(lines, start=1):
            updated = propose_replacement(line)
            new_lines.append(updated)
            if updated != line:
                file_changes.append((idx, line.rstrip("\r\n"), updated.rstrip("\r\n")))

        if file_changes:
            changes_by_file[fname] = (new_lines, file_changes)

    if not changes_by_file:
        print("Keine Stellen mit 2620 gefunden.")
        return

    print("Gefundene Stellen und vorgeschlagene Korrekturen:\n")
    for fname, (_, file_changes) in changes_by_file.items():
        print(f"=== {fname} ===")
        for line_no, old_txt, new_txt in file_changes:
            print(f"  Zeile {line_no}:")
            print(f"    ALT: {old_txt}")
            print(f"    NEU: {new_txt}")
        print()

    answer = input("Vorgeschlagene Korrekturen jetzt in die Dateien schreiben? (j/n): ").strip().lower()
    if answer == "j":
        for fname, (new_lines, _) in changes_by_file.items():
            with open(fname, "w", encoding="utf-8", newline="") as fh:
                fh.writelines(new_lines)
        print("Fertig! Alle Korrekturen wurden gespeichert.")
    else:
        print("Abgebrochen – es wurden keine Dateien geaendert.")

if __name__ == "__main__":
    main()
