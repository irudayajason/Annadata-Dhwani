"""The web dashboard and the Buyer app ship the same transport component: a change in one copy must reach the other."""
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize("name", ["transport.js", "transport.css"])
def test_both_copies_are_the_same(name):
    web, phone = (ROOT / d / name for d in ("frontend/public/v2", "android/buyer-android/assets"))
    if not web.exists():
        pytest.skip("frontend is not part of this checkout")
    assert web.read_text(encoding="utf-8") == phone.read_text(encoding="utf-8")
