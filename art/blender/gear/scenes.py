"""One scene to a piece, by the piece's id without its `gear.` prefix (tests/key-art.test.ts holds the list to the catalog)."""
from .weapons import SCENES as WEAPONS
from .worn import SCENES as WORN

SCENES = {**WEAPONS, **WORN}
