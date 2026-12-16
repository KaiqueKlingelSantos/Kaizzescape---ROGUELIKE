"""Palette atlas (docs/characters/CHARACTER_ASSET_PIPELINE.md §7.1).

A 256 x 256 sRGB image cut into a 16 x 16 grid of 16 px cells. Each material zone of a hero owns one cell.
Inside a cell the color darkens a little from top to bottom; a vertex's `grad` (0 = bottom, 1 = top) picks
its height in that gradient, so tall pieces get a soft painted fall-off with no extra texture.
"""
from __future__ import annotations

import bpy

SIZE = 256
GRID = 16
CELL = SIZE // GRID
# Brightness at the bottom and top of a cell's gradient (multiplies the zone color).
DARK = 0.78
LIGHT = 1.0
# Rows of a cell the UVs may use: keep a margin so linear filtering never reads the next cell.
MARGIN = 1.5


def hex_to_rgb(h: int) -> tuple[float, float, float]:
    return ((h >> 16) & 255) / 255.0, ((h >> 8) & 255) / 255.0, (h & 255) / 255.0


def cell_uv(cell: int, grad: float) -> tuple[float, float]:
    """UV (Blender convention, origin bottom-left) for a cell index and a gradient position 0..1."""
    col, row = cell % GRID, cell // GRID
    u = (col * CELL + CELL / 2) / SIZE
    g = min(1.0, max(0.0, grad))
    v = (row * CELL + MARGIN + g * (CELL - 2 * MARGIN)) / SIZE
    return u, v


def make_image(name: str, colors: dict[int, int]) -> bpy.types.Image:
    """Writes the palette: `colors` maps cell index -> 0xRRGGBB (sRGB). Unused cells are mid grey."""
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    img.colorspace_settings.name = 'sRGB'
    px = [0.5] * (SIZE * SIZE * 4)
    for cell in range(GRID * GRID):
        rgb = hex_to_rgb(colors.get(cell, 0x808080))
        col, row = cell % GRID, cell // GRID
        for y in range(CELL):
            k = DARK + (LIGHT - DARK) * (y / (CELL - 1))
            py = row * CELL + y
            for x in range(CELL):
                i = (py * SIZE + col * CELL + x) * 4
                px[i] = rgb[0] * k
                px[i + 1] = rgb[1] * k
                px[i + 2] = rgb[2] * k
                px[i + 3] = 1.0
    img.pixels = px
    img.file_format = 'PNG'
    img.pack()
    return img
