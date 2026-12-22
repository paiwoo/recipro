"""Build the installable extension, source archive and two self-contained HTML files."""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from release_files import ARCHIVES, ASSETS, ROOT, SOURCE, TESTS, require
from verify import check_source, verify


def package(target: Path, entries: dict[str, str]) -> None:
    # Use the same filename order, timestamps and permissions on each platform.
    with ZipFile(target, 'w') as archive:
        for name, relative in sorted(entries.items()):
            info = ZipInfo(name, (2026, 12, 22, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (ROOT / relative).read_bytes(),
                             compress_type=ZIP_DEFLATED, compresslevel=9)


def run_node(*args: str) -> None:
    subprocess.run(['node', *args], cwd=ROOT, check=True)


def build(output: Path, check_tracked: bool) -> None:
    output = output.resolve()
    require(output != ROOT and output not in ROOT.parents, 'Choose a dedicated output directory')
    if ROOT in output.parents:
        require(output.relative_to(ROOT).parts[0] in ('release', 'dist'),
                'Use release/ or dist/ for in-project builds')
    output.mkdir(exist_ok=True, parents=True)
    for filename in (*ASSETS, 'SHA256SUMS'):
        require(not (output / filename).is_symlink(), f'Refusing linked output: {filename}')
    check_source(check_tracked)
    for name in SOURCE:
        if name.endswith(('.js', '.mjs', '.cjs')):
            run_node('--check', name)
    run_node('--test', *TESTS)
    run_node('scripts/preview.mjs', str(output))
    for name, entries in ARCHIVES.items():
        package(output / name, entries)
    lines = [f'{hashlib.sha256((output / name).read_bytes()).hexdigest()}  {name}\n'
             for name in ASSETS]
    (output / 'SHA256SUMS').write_text(''.join(lines), encoding='utf-8', newline='\n')
    verify(output)
    print(''.join(lines), end='')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT / 'release')
    parser.add_argument('--check-tracked', action='store_true',
                        help='Require the reviewed file list to match Git exactly')
    args = parser.parse_args()
    if sys.version_info < (3, 10):
        parser.error('Requires Python 3.10 or newer')
    build(args.out, args.check_tracked)
