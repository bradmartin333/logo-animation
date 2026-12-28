# /// script
# requires-python = ">=3.11"
# ///
"""Rebuild the logo loop videos with the colors in palette files."""

import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
KEYS = ("disk", "ink", "sphere", "cone", "sphere_point", "cone_point")
HYPERFRAMES = "hyperframes@0.10.60"
FPS = 25


def load_palette(path: Path) -> dict[str, str]:
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8-sig"))
    except OSError as error:
        raise SystemExit(f"Cannot read palette {path}: {error.strerror}")
    except (tomllib.TOMLDecodeError, UnicodeDecodeError) as error:
        raise SystemExit(f"{path} is not valid TOML: {error}")
    for key in KEYS:
        if key not in data:
            raise SystemExit(f'{path} is missing the color "{key}"')
        if not re.fullmatch(r"#[0-9A-Fa-f]{6}", str(data[key])):
            raise SystemExit(f'{path}: "{key}" must look like "#1A2B3C", not {data[key]!r}')
    return {key: data[key] for key in KEYS}


def render(palette: Path, out: Path) -> None:
    colors = load_palette(palette)
    tools = {name: shutil.which(name) for name in ("npx", "ffmpeg")}
    for name, found in tools.items():
        if not found:
            raise SystemExit(f"{name} is not installed or not on PATH")

    out = out.resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "HYPERFRAMES_SKIP_SKILLS": "1", "HYPERFRAMES_NO_UPDATE_CHECK": "1"}

    def run(command, what):
        if subprocess.run(command, env=env).returncode != 0:
            raise SystemExit(f"{what} failed (see its output above)")

    # Render beside the target so a failed run leaves the last file alone.
    with tempfile.TemporaryDirectory(dir=out.parent) as scratch:
        variables = Path(scratch) / "variables.json"
        variables.write_text(json.dumps(colors), encoding="utf-8")
        frames = Path(scratch) / "frames"
        run([tools["npx"], "--yes", HYPERFRAMES, "render", str(ROOT / "video"),
             "--format", "png-sequence", "--fps", str(FPS),
             "--variables-file", str(variables), "--output", str(frames)], "HyperFrames render")
        webm = Path(scratch) / "loop.webm"
        run([tools["ffmpeg"], "-v", "error", "-y", "-framerate", str(FPS),
             "-i", str(frames / "frame_%06d.png"),
             "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24",
             str(webm)], "WebM encoding")
        os.replace(webm, out)
    print(f"Wrote {out}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--palette", type=Path, help="render only this palette")
    parser.add_argument("--out", type=Path, help="where to write it (needs --palette)")
    args = parser.parse_args()
    if args.out and not args.palette:
        parser.error("--out needs --palette")
    for palette in [args.palette] if args.palette else sorted((ROOT / "palettes").glob("*.toml")):
        render(palette, args.out or ROOT / "renders" / f"logo-loop-{palette.stem}.webm")


if __name__ == "__main__":
    main()
