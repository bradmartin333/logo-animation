# Logo loop

A 10 s looping video, transparent outside the ring: a ring turns around the logo and leaves it as a wireframe,
which turns in 3D. At the steepest tilt the ring turns again
and swaps the wireframe for color. It shrinks to a point and is redrawn as an outline, which
holds until the ring's next turn.

## Rebuild

```
uv run render.py                                  # every palette
uv run render.py --palette palettes/dark.toml     # just one
```

Each `palettes/<name>.toml` renders to `renders/logo-loop-<name>.webm` (800×800,
25 fps, VP9 with alpha): `light`, `dark` and `white`. `--out` picks another path
for a single palette.
Needs `uv`, Node.js 22.19 or newer, FFmpeg and a network connection (HyperFrames
and GSAP are downloaded).

## Palette

Each file in `palettes/` holds six `#RRGGBB` colors:

| Key | Used for |
|---|---|
| `disk` | inside the ring |
| `ink` | the ring and the drawn outline |
| `sphere` | the sphere (keep it darker than the cone) |
| `cone` | the cone |
| `sphere_point` | the point drawing the circle |
| `cone_point` | the point the triangle is drawn from |

## Layout

- `video/compositions/loop.html`: the SVG layers and their styles
- `video/assets/js/geometry.js`: the model, projection, fill outlines and ring
- `video/assets/js/state.js`: what happens when
- `video/assets/js/draw.js`: draws one moment onto the SVG

Preview in the browser: `cd video && npx hyperframes@0.10.60 preview`

## Tests

```
node --test tests/*.test.cjs
uv run --with pytest pytest tests/test_render.py
```
