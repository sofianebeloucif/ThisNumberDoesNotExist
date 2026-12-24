import re
import shutil
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
FENCED_BLOCK = re.compile(r"^```(\w*)\n(.*?)^```$", re.MULTILINE | re.DOTALL)
# Markdown links and images, then their HTML counterparts
LINK = re.compile(r"\]\(([^)\s]+)\)|(?:src|href)=\"([^\"]+)\"")


def _relative_links(text):
    """Targets inside the repository, code blocks and anchors left out"""
    links = [a or b for a, b in LINK.findall(FENCED_BLOCK.sub("", text))]
    paths = [link.partition("#")[0] for link in links
             if not re.match(r"[a-z]+:", link)]
    return [path for path in paths if path]


def test_python_example_runs(tmp_path, monkeypatch):
    # The example reads models/ and may write files in the current directory
    shutil.copytree(ROOT / "models", tmp_path / "models")
    monkeypatch.chdir(tmp_path)

    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    blocks = FENCED_BLOCK.findall(readme)
    examples = [code for language, code in blocks if language == "python"]
    assert examples
    for code in examples:
        exec(compile(code, "README.md", "exec"), {})


@pytest.mark.parametrize("name", ["README.md", "TECHNICAL.md"])
def test_relative_links_exist(name):
    links = _relative_links((ROOT / name).read_text(encoding="utf-8"))
    assert links
    assert [link for link in links if not (ROOT / link).exists()] == []
