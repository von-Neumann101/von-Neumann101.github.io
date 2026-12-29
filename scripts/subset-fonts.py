"""Regenerate the checked-in WOFF2 subsets after a font update (optional).
Run from the repository root after npm ci with Python and fonttools[woff].
Normal Astro builds only read the generated files. No Python is needed there.
"""
import hashlib
import json
import re
from pathlib import Path
from string import ascii_lowercase

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
dest = root / "src/fonts"
dest.mkdir(exist_ok=True)
ascii_printable = "".join(chr(c) for c in range(32, 127))
latin = ascii_printable + "\u00a0©±²·×–—‘’“”•…−"

# Stable ranges keep the same files in cache across posts. CSS serves the
# original faces for all other writing systems, accents and math symbols.
faces = [
    ("Sans", "dm-sans-latin", latin),
    # Display headings, post titles and the three recording titles.
    ("Serif", "newsreader-latin", " 0:ABCDEGILMOPQRSTVWZ\u00a0" + ascii_lowercase),
    ("Digits", "jetbrains-mono-latin", " 0123456789.-/"),
    ("Mono", "jetbrains-mono-latin", latin + "′"),
    ("Symbols", "dm-sans-extra", "π←→∂∏∑∞∫≈≤"),
    ("ScriptL", "dm-sans-latin-ext", "ℓ"),
    ("MonoL", "jetbrains-mono-latin-ext", "ℓ"),
    ("Greek", "jetbrains-mono-greek", "ΘΩ"),
    ("Blackboard", "KaTeX_AMS-Regular", "EFHQRZ∅"),
    ("Calligraphic", "KaTeX_Caligraphic-Regular", "ACEFGKLNVW"),
    ("Script", "KaTeX_Script-Regular", "L"),
    ("MathBold", "KaTeX_Main-Bold", "1X"),
    ("Math", "KaTeX_Main-Regular", ascii_printable + "\u00a0±×ˉ˙ΔΘΞΠΣΦΩ“”†…′ℓ→↦∀∂∃∇∈−∖∗∘∞∣∥∩∪∼≅≈≤≥⊂⊆⊗⊙⊤⊥⋅⋮⋯⌣♯⟶⟹⟺⟼\ue020"),
    ("MathLetters", "KaTeX_Math-Italic", ascii_printable + "αγδεθλμνξπρστφχϕϵ"),
    ("SizeOne", "KaTeX_Size1-Regular", "()∑∫"),
    ("SizeTwo", "KaTeX_Size2-Regular", "()∏∑∫"),
    ("SizeFour", "KaTeX_Size4-Regular", "(){⎧⎨⎩"),
]


def source(name):
    if name.startswith("KaTeX_"):
        return root / f"node_modules/katex/dist/fonts/{name}.woff2"
    family = name.split("-latin")[0].removesuffix("-extra").removesuffix("-greek")
    return root / f"node_modules/@fontsource-variable/{family}/files/{name}-wght-normal.woff2"


def ranges(codes):
    runs = []
    for n in sorted(codes):
        if runs and n == runs[-1][1] + 1:
            runs[-1][1] = n
        else:
            runs.append([n, n])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in runs)


def generate(key, path, chars):
    font = TTFont(path, recalcTimestamp=False, recalcBBoxes=False)
    original = set(font.getBestCmap())
    keep = original.intersection(map(ord, chars))
    options = subset.Options()
    options.name_IDs = options.name_languages = ["*"]
    # Retain shaping and tabular figures, omit unused fraction alternates.
    options.layout_features = ["calt", "ccmp", "locl", "kern", "liga", "clig",
                               "rlig", "mark", "mkmk", "tnum", "pnum"]
    options.notdef_outline = True
    options.prune_unicode_ranges = options.recalc_timestamp = options.recalc_bounds = False
    cutter = subset.Subsetter(options=options)
    cutter.populate(unicodes=keep)
    cutter.subset(font)
    # Rename the derived faces. Preserve the copyright and license records.
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16, 21, 25):
            record.string = ("Site" + key).encode(record.getEncoding())
    target = dest / f"{key}.woff2"
    font.save(target)
    output = TTFont(target)
    assert keep and keep.issubset(output.getBestCmap())
    assert target.stat().st_size < path.stat().st_size
    result = {
        "source": hashlib.sha256(path.read_bytes()).hexdigest(),
        "hash": hashlib.sha256(target.read_bytes()).hexdigest(),
        "range": ranges(keep),
    }
    # The original definitions of these faces claim unsupported Unicode
    # characters. Bound the fallback to prevent a second, fruitless download.
    if key == "Math":
        result["coverage"] = ranges(original)
    if key in ("Mono", "Digits"):
        css = (path.parents[1] / "index.css").read_text(encoding="utf-8")
        rule = css.split(path.name, 1)[1].split("}", 1)[0]
        allowed = set()
        for lo, hi in re.findall(r"U\+([\dA-F]+)(?:-([\dA-F]+))?", rule, re.I):
            allowed.update(range(int(lo, 16), int(hi or lo, 16) + 1))
        assert keep <= allowed
        result["coverage"] = ranges(original & allowed)
    return result


manifest = {key: generate(key, source(name), chars) for key, name, chars in faces}
(dest / "manifest.json").write_bytes((json.dumps(manifest, indent=2) + "\n").encode())
