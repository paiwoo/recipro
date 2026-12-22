"""Verify Recipro artifacts against a trusted checkout of the same release."""
from __future__ import annotations

import argparse
import base64
import hashlib
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
from zipfile import ZipFile

from release_files import (ARCHIVES, ASSETS, EXT, MANIFEST, ROOT, SINGLE_FILES, SOURCE,
                           SRC_ZIP, VERSION, require)


def check_source(check_tracked: bool = False) -> None:
    require(len(set(SOURCE)) == len(SOURCE), 'Duplicate item in release file list')
    if check_tracked:
        raw = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT)
        tracked = set(raw.decode('utf-8').rstrip('\0').split('\0'))
        require(tracked == set(SOURCE), f'Git and source manifest differ: {sorted(tracked ^ set(SOURCE))}')
        subprocess.run(['git', 'diff', '--exit-code', '--name-only'], cwd=ROOT, check=True)
    links = 0
    for name in SOURCE:
        path = ROOT / name
        require(path.is_file() and path.resolve() == path, f'Missing or linked file: {name}')
        if path.suffix == '.png':
            continue
        source = path.read_bytes()
        require(b'\r' not in source, f'Expected LF line endings: {name}')
        text = source.decode('utf-8')
        if path.suffix == '.md':
            refs = re.findall(r'\]\(([^)\s]+)\)|<img\s+src="([^"]+)"', text)
            for md_link, image in refs:
                url = md_link or image
                if url.startswith(('https://', '#')):
                    continue
                target = (path.parent / url.split('#')[0]).resolve()
                require(target.is_relative_to(ROOT) and target.relative_to(ROOT).as_posix() in SOURCE,
                        f'Missing local link: {name} -> {url}')
                links += 1
    require(MANIFEST['manifest_version'] == 3, 'Expected Manifest V3')
    require(MANIFEST['permissions'] == ['storage'], 'Review extension permissions')
    require(MANIFEST['content_scripts'][0]['matches'] == ['https://x.com/*'], 'Review page scope')
    for size, name in MANIFEST['icons'].items():
        data = (EXT / name).read_bytes()
        require(struct.unpack('>II', data[16:24]) == (int(size), int(size)), f'Wrong icon size: {name}')
    require(f'/releases/tag/v{VERSION}' in (ROOT / 'CHANGELOG.md').read_text(encoding='utf-8'),
            'Missing entry for this release')
    license_text = (ROOT / 'LICENSE').read_text(encoding='utf-8')
    require(license_text.startswith('MIT License') and 'Permission is hereby granted' in license_text,
            'Missing MIT license')
    print(f'Checked {len(SOURCE)} source files and {links} local documentation links.')


def check_html(path: Path) -> None:
    html = path.read_text(encoding='utf-8')
    require((ROOT / 'LICENSE').read_text(encoding='utf-8').strip() in html,
            f'Missing license in {path.name}')
    require(f'name="recipro-version" content="{VERSION}"' in html, 'Mismatched version')
    require("default-src 'none'" in html and '<script src=' not in html, 'Expected a self-contained page')
    policy = re.search(r'script-src ([^;]+);', html)
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    require(policy and scripts, 'Missing embedded script or policy')
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode() + "'"
              for s in scripts]
    require(policy.group(1).split() == hashes, f'Unexpected script policy in {path.name}')


def verify(output: Path) -> None:
    sums = (output / 'SHA256SUMS').read_text(encoding='utf-8').splitlines()
    wanted = [f'{hashlib.sha256((output / name).read_bytes()).hexdigest()}  {name}' for name in ASSETS]
    require(sums == wanted, 'SHA256SUMS does not match the four release files')
    for name, expected in ARCHIVES.items():
        with ZipFile(output / name) as archive:
            require(archive.namelist() == sorted(expected), f'Unexpected entries in {name}')
            for entry, src in expected.items():
                data = (ROOT / src).read_bytes()
                require(archive.getinfo(entry).file_size == len(data) and archive.read(entry) == data,
                        f'{name}: {entry} differs from the checkout')
    for name in SINGLE_FILES:
        check_html(output / name)
    print(f'Checked {VERSION}: both ZIPs, both offline pages and the checksum list.')


def rebuild(output: Path) -> None:
    # Copy only the exact regular files already compared to this checkout. No extractall.
    with tempfile.TemporaryDirectory(dir=output, prefix='rebuild-') as temp:
        folder = Path(temp) / 'recipro'
        with ZipFile(output / SRC_ZIP) as archive:
            for name in SOURCE:
                path = folder / name
                path.parent.mkdir(parents=True, exist_ok=True)
                data = archive.read('recipro/' + name)
                require(data == (ROOT / name).read_bytes(), f'Unexpected source: {name}')
                path.write_bytes(data)
        subprocess.run([sys.executable, 'scripts/build.py'], cwd=folder, check=True)
        for name in (*ASSETS, 'SHA256SUMS'):
            require((folder / 'release' / name).read_bytes() == (output / name).read_bytes(),
                    f'Rebuild differs: {name}')
        print('Clean rebuild matches all release files byte for byte.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--rebuild', action='store_true', help='Re-run tests and build from verified source')
    args = parser.parse_args()
    out = args.directory.resolve()
    check_source()
    verify(out)
    if args.rebuild:
        rebuild(out)
