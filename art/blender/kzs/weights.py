"""Skin weights computed by script (docs/characters/CHARACTER_ASSET_PIPELINE.md §6).

Deterministic and unable to fail the way Blender's heat weighting fails on overlapping cloth:
- rigid pieces (props) follow one bone, or a fixed share of several (a dict: the lames of a pauldron, half with the arm);
- a piece may bring its own rule: a function of the vertex that returns (bone, share) pairs (a head: the face goes with the
  skull whole, only the throat bends);
- other pieces list the bones that may move them, with a reach multiplier each. A vertex finds its nearest
  bone segment, then blends only with that bone's parent and children ("adjacent" mode, for bodies: a finger
  never pulls its neighbour, a thigh never pulls the other thigh) or with every listed bone ("free" mode, for
  cloth that should spread over several bones). Inverse distance to the 4th power, at most 4 influences.
"""
from __future__ import annotations

from mathutils import Vector

MAX_INFLUENCES = 4
POWER = 4.0
MIN_WEIGHT = 0.02


def seg_dist(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (a + ab * t - p).length


def _normalize(pairs: list[tuple[str, float]]) -> list[tuple[str, float]]:
    pairs.sort(key=lambda x: (-x[1], x[0]))
    pairs = pairs[:MAX_INFLUENCES]
    total = sum(w for _, w in pairs)
    pairs = [(b, w / total) for b, w in pairs]
    pairs = [(b, w) for b, w in pairs if w >= MIN_WEIGHT]
    total = sum(w for _, w in pairs)
    return [(b, w / total) for b, w in pairs]


def vertex_weights(v: Vector, rule, segs: dict, adjacent: bool) -> list[tuple[str, float]]:
    if isinstance(rule, str):
        return [(rule, 1.0)]
    if isinstance(rule, dict):
        return _normalize(list(rule.items()))
    if callable(rule):
        return _normalize([(b, w) for b, w in rule(v) if w > 0])
    reach = dict(rule)
    dists = {b: max(seg_dist(v, segs[b][0], segs[b][1]) / m, 1e-4) for b, m in reach.items()}
    allowed = list(reach)
    if adjacent:
        near = min(dists, key=lambda b: (dists[b], b))
        family = {near}
        parent = segs[near][2]
        if parent in reach:
            family.add(parent)
        for b in reach:
            if segs[b][2] == near:
                family.add(b)
        allowed = sorted(family)
    return _normalize([(b, 1.0 / dists[b] ** POWER) for b in allowed])


def apply(ob, assembled_ranges: list[tuple], segs: dict) -> None:
    """assembled_ranges: (start, count, verts, rule, adjacent) per piece, in the order of `assemble`."""
    groups = {}
    for start, count, verts, rule, adjacent in assembled_ranges:
        for i in range(count):
            for bone, w in vertex_weights(verts[i], rule, segs, adjacent):
                g = groups.get(bone)
                if g is None:
                    g = ob.vertex_groups.new(name=bone)
                    groups[bone] = g
                g.add([start + i], w, 'REPLACE')
