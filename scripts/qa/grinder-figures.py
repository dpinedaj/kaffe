"""Grinder starting numbers, 1.9.0 against this code, and how a 1.9.0 correction reads now.

Everything is computed by the two versions' own code; the published V60 ranges are those of
docs/research/grinder-settings.md. Needs node_modules and the v1.9.0 tag.

    python3 scripts/qa/grinder-figures.py > scripts/qa/grinder-figures.txt
"""
import io
import subprocess
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = str(ROOT / "node_modules/.bin/vite-node")

# mill: published V60 range from the research table; None where it names no number.
PUBLISHED = {
    "comandante-c40": (24, 27), "timemore-c3s-pro": (13, 17), "timemore-c2": (13, 16), "1zpresso-j": None,
    "1zpresso-zp6": (4, 5), "1zpresso-zp6-special": (4, 5), "kingrinder-k6": (80, 100),
    "baratza-encore-esp": (23, 25), "niche-zero": (35, 45), "fellow-ode-brew-grinder-gen-2": (4, 5),
    "flair-royal": None, "wacaco-exagrind": (29, 42), "cera-cge01": None,
}


def run(*args, cwd=ROOT):
    return subprocess.run([RUNNER, *args], cwd=cwd, capture_output=True, text=True, check=True).stdout


def read(text):
    rows = [line.split("\t") for line in text.strip().split("\n")][1:]
    return {r[0]: r[1] for r in rows}


def gap(value, span):
    if span is None:
        return "no published number"
    v = float(value)
    lo, hi = span
    if v < lo:
        return f"{lo - v:g} below"
    if v > hi:
        return f"{v - hi:g} above"
    return "inside"


with tempfile.TemporaryDirectory(prefix="kaffe-190-") as tmp:
    old = Path(tmp)
    archive = subprocess.run(["git", "archive", "v1.9.0", "src", "community", "package.json"], cwd=ROOT, capture_output=True, check=True)
    tarfile.open(fileobj=io.BytesIO(archive.stdout)).extractall(old, filter="data")
    (old / "node_modules").symlink_to(ROOT / "node_modules")
    (old / "gap.ts").write_text((ROOT / "scripts/qa/grinder-gap.ts").read_text().replace("../../src/", "./src/"))
    before_text = run("gap.ts", cwd=old)
    after_text = run("scripts/qa/grinder-gap.ts")
    carry = run("scripts/qa/grinder-carryover.ts", "--", str(old))
    before, after = read(before_text), read(after_text)
    print("| Mill | Published V60 | 1.9.0 (medium V60) | Gap before | 1.10.0 | Gap after |")
    print("|---|---|---|---|---|---|")
    for mill, span in PUBLISHED.items():
        pub = "none" if span is None else (f"{span[0]}" if span[0] == span[1] else f"{span[0]}–{span[1]}")
        # 1.9.0 showed the ZP6 dials as whole clicks, so its "3" is not a number.tick: no gap can be taken from it.
        old_gap = "wrong unit" if mill.startswith("1zpresso-zp6") else gap(before[mill], span)
        print(f"| {mill} | {pub} | {before[mill]} | {old_gap} | {after[mill]} | {gap(after[mill], span)} |")
    print("\nAll brews, 1.9.0:\n" + before_text)
    print("All brews, this code:\n" + after_text)
    print(carry, end="")
