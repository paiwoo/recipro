"""The two release archives have explicit, reviewed file lists."""
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / 'extension'
MANIFEST = json.loads((EXT / 'manifest.json').read_text(encoding='utf-8'))
VERSION = MANIFEST['version']
if not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}', VERSION):
    raise ValueError('Expected a three-part release version in manifest.json')

RUNTIME = (
    'manifest.json', 'archive.js', 'content.js', 'desk.css', 'desk.html',
    'desk.js', 'dialogs.js', 'model.js', 'page.js', 'panel.css', 'panel.js',
    'scan.js', 'store.js', 'view.js', 'worker.js',
    'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png',
)
TESTS = (
    'tests/archive.test.cjs', 'tests/model.test.cjs',
    'tests/package.test.cjs', 'tests/worker.test.cjs',
)
SOURCE = (
    '.gitattributes', '.gitignore', '.github/workflows/check.yml',
    '.github/ISSUE_TEMPLATE/issue.yml', '.github/ISSUE_TEMPLATE/feature.yml',
    '.github/PULL_REQUEST_TEMPLATE.md', 'CHANGELOG.md', 'CONTRIBUTING.md',
    'LICENSE', 'README.md', 'README.en.md', 'SECURITY.md', 'DESIGN.md',
    'PRODUCT.md', 'QA.md', 'docs/install.md', 'docs/maintainers.md',
    'assets/recipro-list.png', 'assets/recipro-review.png', 'assets/recipro-wait.png',
    'scripts/build.py', 'scripts/demo.js', 'scripts/icons.py', 'scripts/portable.js',
    'scripts/preview.mjs', 'scripts/release_files.py', 'scripts/verify.py',
    'tests/fixtures.cjs', *TESTS, *('extension/' + name for name in RUNTIME),
)
EXT_ZIP = f'recipro-{VERSION}.zip'
SRC_ZIP = f'recipro-{VERSION}-source.zip'
SINGLE_FILES = ('recipro-demo.html', 'recipro-offline.html')
ASSETS = (EXT_ZIP, SRC_ZIP, *SINGLE_FILES)
ARCHIVES = {
    EXT_ZIP: {**{name: 'extension/' + name for name in RUNTIME}, 'LICENSE': 'LICENSE'},
    SRC_ZIP: {'recipro/' + name: name for name in SOURCE},
}


def require(value, message: str) -> None:
    if not value:
        raise ValueError(message)
