"""Render the five reference-style PDFs, editable Word copies and text extracts."""
import argparse
import os
import re
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree

from layout import html
from word import write_docx
import content as c

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'files'
PREFIX = 'Manvith_Reddy_Dayam_'


def read(*args):
    return subprocess.check_output(args, text=True)


def verify(pdf, word=False):
    info = read('pdfinfo', pdf)
    xml = ElementTree.fromstring(read('pdftotext', '-bbox', pdf, '-'))
    words = xml.findall('.//{*}word')
    top = min(float(w.get('yMin')) for w in words)
    bottom = 792 - max(float(w.get('yMax')) for w in words)
    pages = int(re.search(r'^Pages:\s+(\d+)', info, re.M)[1])
    plain = read('pdftotext', '-raw', '-nopgbrk', pdf, '-')
    print(pdf.stem.removeprefix(PREFIX), 'Word' if word else 'PDF', pages, 'page(s),',
          len(plain.split()), 'words, margins', round(top,1), round(bottom,1))
    assert pages == 1 and bottom >= 20 and top >= 15, 'Check pagination'
    assert all(float(w.get('xMin')) > 24 and float(w.get('xMax')) < 590 for w in words)
    assert 'Type 3' not in read('pdffonts', pdf)
    assert re.search(r'^Page size:\s+612 x 792 pts', info, re.M)
    if not word:
        assert re.search(r'^Tagged:\s+yes', info, re.M)
        assert 750 <= len(plain.split()) <= 880 and bottom < 46
    return plain


def build(folder, publish):
    folder.mkdir(exist_ok=True)
    proof = folder / 'word'
    proof.mkdir(exist_ok=True)
    files = {}
    for key, role in c.ROLES.items():
        assert len(role['projects']) >= 3
        for _, _, links, _, _ in role['projects']:
            assert len(links) == 1 and links[0][0] == 'Portfolio' and links[0][1].startswith(c.DETAIL)
        for _, links in role['work']:
            assert all(label == 'Portfolio' and url.startswith(c.DETAIL) for label, url in links)
        path = folder / (PREFIX + key + '.docx')
        files[path] = role
        path.with_suffix('.html').write_text(html(role))
        write_docx(role, path, lead=10.1)
    subprocess.run(['node', ROOT/'render.mjs', *(f.with_suffix('.html') for f in files)], check=True)
    subprocess.run(['libreoffice', '-env:UserInstallation=' + (folder / 'profile').as_uri(),
                    '--headless', '--convert-to', 'pdf', '--outdir', proof, *files],
                   stdout=subprocess.DEVNULL, check=True,
                   env={**os.environ, 'XDG_CACHE_HOME': str(folder), 'XDG_RUNTIME_DIR': str(folder)})
    errors = []
    for path, role in files.items():
        pdf = path.with_suffix('.pdf')
        try:
            plain = verify(pdf)
            path.with_suffix('.txt').write_text(plain)
            proof_text = verify(proof / pdf.name, word=True)
            with ZipFile(path) as z:
                body = ElementTree.fromstring(z.read('word/document.xml'))
                rels = ElementTree.fromstring(z.read('word/_rels/document.xml.rels'))
            source = ''.join(n.text or '' for n in body.findall('.//{*}t'))
            for text in [plain, proof_text]:
                a, b = ''.join(text.split()), ''.join(source.split())
                if a != b:
                    i = next((k for k, (x, y) in enumerate(zip(a,b)) if x!=y), min(len(a),len(b)))
                    raise ValueError(f'Unexpected text at {a[i-20:i+30]!r}, expected {b[i-20:i+30]!r}')
            links = read('pdfinfo','-url',pdf)
            for rel in rels:
                if rel.get('TargetMode')=='External':
                    url = rel.get('Target')
                    assert url in links, url
        except (AssertionError, ValueError) as e:
            errors.append((pdf.stem, str(e)))
    if errors:
        raise SystemExit(errors)
    if not publish:
        return
    OUT.mkdir(exist_ok=True)
    with ZipFile(ROOT / 'Manvith_Reddy_Dayam_Resumes.zip', 'w', ZIP_DEFLATED) as bundle:
        for path in files:
            for ext in ('.docx', '.pdf', '.txt'):
                file = path.with_suffix(ext)
                (OUT / file.name).write_bytes(file.read_bytes())
                bundle.write(file, file.name)
    software = OUT / (PREFIX + 'Software_Data.pdf')
    (ROOT.parents[1] / 'public' / 'resume.pdf').write_bytes(software.read_bytes())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--preview', type=Path, help='Save proofs here and leave application files unchanged')
    args = parser.parse_args()
    if args.preview:
        build(args.preview.resolve(), False)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            build(Path(tmp), True)
