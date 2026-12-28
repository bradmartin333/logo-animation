import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import render  # noqa: E402

COLORS = {
    "disk": "#EFE8D8",
    "ink": "#000000",
    "sphere": "#101528",
    "cone": "#34406B",
    "sphere_point": "#5566C8",
    "cone_point": "#8C9BE8",
}


def write_palette(tmp_path, colors):
    path = tmp_path / "p.toml"
    path.write_text("".join(f'{k} = "{v}"\n' for k, v in colors.items()), encoding="utf-8")
    return path


@pytest.fixture
def tools(monkeypatch):
    monkeypatch.setattr(render.shutil, "which", lambda name: f"/bin/{name}")


def fake_run(calls, fail=None):
    """Stands in for npx and ffmpeg; fail names the tool that returns an error."""

    def run(cmd, **kwargs):
        tool = Path(cmd[0]).name
        record = {"tool": tool, "cmd": cmd}
        if tool == "npx":
            variables = Path(cmd[cmd.index("--variables-file") + 1])
            record["variables"] = json.loads(variables.read_text())
        calls.append(record)
        if tool == fail:
            return subprocess.CompletedProcess(cmd, 1)
        if tool == "npx":
            frames = Path(cmd[cmd.index("--output") + 1])
            frames.mkdir()
            (frames / "frame_000001.png").write_bytes(b"png")
        else:
            Path(cmd[-1]).write_bytes(f"new {Path(cmd[-1]).suffix}".encode())
        return subprocess.CompletedProcess(cmd, 0)

    return run


def test_default_palette_is_complete():
    assert len(render.load_palette(render.ROOT / "palettes/light.toml")) == len(COLORS)


@pytest.mark.parametrize("bad", ["#FFF", "red", ""])
def test_bad_color_names_the_key(tmp_path, bad):
    with pytest.raises(SystemExit, match="cone"):
        render.load_palette(write_palette(tmp_path, {**COLORS, "cone": bad}))


def test_missing_key_is_named(tmp_path):
    colors = {k: v for k, v in COLORS.items() if k != "ink"}
    with pytest.raises(SystemExit, match="ink"):
        render.load_palette(write_palette(tmp_path, colors))


def test_missing_palette_file_is_reported(tmp_path):
    with pytest.raises(SystemExit, match="nope.toml"):
        render.load_palette(tmp_path / "nope.toml")


@pytest.mark.parametrize("missing", ["npx", "ffmpeg"])
def test_missing_tool_is_named(tmp_path, monkeypatch, missing):
    monkeypatch.setattr(render.shutil, "which", lambda n: None if n == missing else f"/bin/{n}")
    with pytest.raises(SystemExit, match=missing):
        render.render(write_palette(tmp_path, COLORS), tmp_path / "out.webm")


def test_render_writes_one_transparent_webm_from_any_folder(tmp_path, monkeypatch, tools):
    calls = []
    monkeypatch.setattr(render.subprocess, "run", fake_run(calls))
    monkeypatch.chdir(tmp_path)
    write_palette(tmp_path, COLORS)
    render.render(Path("p.toml"), Path("out.webm"))
    assert [call["tool"] for call in calls] == ["npx", "ffmpeg"]
    npx = calls[0]["cmd"]
    assert "--format png-sequence --fps 25" in " ".join(npx)
    assert "hyperframes@0.10.60" in npx
    assert calls[0]["variables"] == COLORS
    assert str(render.ROOT / "video") in npx
    webm = " ".join(calls[1]["cmd"])
    assert "libvpx-vp9" in webm and "yuva420p" in webm and "-framerate 25" in webm
    assert (tmp_path / "out.webm").read_bytes() == b"new .webm"
    assert sorted(p.name for p in tmp_path.iterdir()) == ["out.webm", "p.toml"]


@pytest.mark.parametrize("tool", ["npx", "ffmpeg"])
def test_failed_render_keeps_the_previous_files(tmp_path, monkeypatch, tools, tool):
    out = tmp_path / "out.webm"
    out.write_bytes(b"old webm")
    monkeypatch.setattr(render.subprocess, "run", fake_run([], fail=tool))
    with pytest.raises(SystemExit, match="failed"):
        render.render(write_palette(tmp_path, COLORS), out)
    assert out.read_bytes() == b"old webm"


@pytest.mark.parametrize("name", ["palettes/light.toml", "palettes/dark.toml", "palettes/white.toml"])
def test_every_palette_has_a_darker_sphere_than_cone(name):
    colors = render.load_palette(render.ROOT / name)
    light = lambda c: sum(int(c[i : i + 2], 16) for i in (1, 3, 5))
    assert light(colors["sphere"]) < light(colors["cone"])


def run_main(monkeypatch, *args):
    done = []
    monkeypatch.setattr(render, "render", lambda palette, out: done.append((palette, out)))
    monkeypatch.setattr("sys.argv", ["render.py", *args])
    render.main()
    return done


def test_a_plain_run_renders_every_palette(monkeypatch):
    assert run_main(monkeypatch) == [
        (render.ROOT / "palettes" / f"{name}.toml", render.ROOT / "renders" / f"logo-loop-{name}.webm")
        for name in ("dark", "light", "white")
    ]


def test_one_palette_can_be_rendered_alone(monkeypatch):
    out = render.ROOT / "renders" / "logo-loop-mine.webm"
    assert run_main(monkeypatch, "--palette", "mine.toml") == [(Path("mine.toml"), out)]
    assert run_main(monkeypatch, "--palette", "mine.toml", "--out", "x.webm") == [(Path("mine.toml"), Path("x.webm"))]
