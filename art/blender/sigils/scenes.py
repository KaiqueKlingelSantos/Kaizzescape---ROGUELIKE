"""One scene to a sigil, by the sigil's id without its `sigil.` prefix (tests/key-art.test.ts holds the list to the catalog)."""
from .deliveries import SCENES as DELIVERIES
from .elements import SCENES as ELEMENTS
from .fusions import SCENES as FUSIONS
from .tools import SCENES as TOOLS

SCENES = {**DELIVERIES, **TOOLS, **ELEMENTS, **FUSIONS}
