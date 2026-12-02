#!/usr/bin/env python3
"""Upload previous-year magazine PDFs in ./public/books pdf to Cloudinary."""

from __future__ import annotations

import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS_DIR = ROOT / 'public' / 'books pdf'
ENV_FILES = (ROOT / '.env.local', ROOT / '.env')

BOOK_TARGETS: tuple[tuple[str, str], ...] = (
    ('Bhor2025.pdf', 'bhor-magazine/bhor-2025'),
    ('Bhor2024.pdf', 'bhor-magazine/bhor-2024'),
    ('Bhor2023.pdf', 'bhor-magazine/bhor-2023'),
)


def load_env() -> dict[str, str]:
    env = dict(os.environ)
    for env_path in ENV_FILES:
        if not env_path.is_file():
            continue
        for raw_line in env_path.read_text(encoding='utf-8').splitlines():
            line = raw_line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, val = line.split('=', 1)
            env.setdefault(key.strip(), val.strip().strip('"').strip("'"))
    return env


def sign_params(params: dict[str, str], api_secret: str) -> str:
    payload = '&'.join(f'{k}={params[k]}' for k in sorted(params) if params[k] != '')
    return hashlib.sha1(f'{payload}{api_secret}'.encode('utf-8')).hexdigest()


def upload_pdf_to_cloudinary(
    file_path: Path,
    public_id: str,
    cloud_name: str,
    api_key: str,
    api_secret: str,
) -> dict[str, object]:
    timestamp = str(int(time.time()))
    signed_fields = {
        'overwrite': 'true',
        'public_id': public_id,
        'timestamp': timestamp,
    }
    signature = sign_params(signed_fields, api_secret)

    fields = {
        **signed_fields,
        'api_key': api_key,
        'signature': signature,
    }

    boundary = f'----CloudinaryBoundary{uuid.uuid4().hex}'
    body = bytearray()

    for key, value in fields.items():
        body.extend(f'--{boundary}\r\n'.encode('utf-8'))
        body.extend(f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode('utf-8'))
        body.extend(f'{value}\r\n'.encode('utf-8'))

    body.extend(f'--{boundary}\r\n'.encode('utf-8'))
    body.extend(
        f'Content-Disposition: form-data; name="file"; filename="{file_path.name}"\r\n'.encode('utf-8')
    )
    body.extend(b'Content-Type: application/pdf\r\n\r\n')
    body.extend(file_path.read_bytes())
    body.extend(f'\r\n--{boundary}--\r\n'.encode('utf-8'))

    url = f'https://api.cloudinary.com/v1_1/{cloud_name}/image/upload'
    last_error: Exception | None = None
    for attempt in range(1, 4):
        req = urllib.request.Request(
            url,
            data=bytes(body),
            headers={
                'Content-Type': f'multipart/form-data; boundary={boundary}',
                'Content-Length': str(len(body)),
            },
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode('utf-8', errors='replace')
            raise RuntimeError(f'Cloudinary upload failed for {public_id} ({exc.code}): {detail}') from exc
        except (TimeoutError, urllib.error.URLError, OSError) as exc:
            last_error = exc
            if attempt < 3:
                time.sleep(attempt * 2)
    raise RuntimeError(f'Cloudinary upload timed out for {public_id}: {last_error}') from last_error


def main() -> int:
    env = load_env()
    cloud_name = env.get('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', '').strip() or 'jaboeclf'
    api_key = env.get('CLOUDINARY_API_KEY', '').strip()
    api_secret = env.get('CLOUDINARY_API_SECRET', '').strip()

    if not api_key or not api_secret:
        print(
            'Missing CLOUDINARY_API_KEY or CLOUDINARY_API_SECRET in environment / .env / .env.local.',
            file=sys.stderr,
        )
        return 1

    if not BOOKS_DIR.is_dir():
        print(f'Missing directory: {BOOKS_DIR}', file=sys.stderr)
        return 1

    requested = {arg for arg in sys.argv[1:]}
    results: list[dict[str, object]] = []

    for filename, public_id in BOOK_TARGETS:
        if requested and filename not in requested and Path(filename).stem not in requested:
            continue
        pdf_path = BOOKS_DIR / filename
        if not pdf_path.is_file():
            print(f'Missing PDF file: {pdf_path}', file=sys.stderr)
            return 1
        res = upload_pdf_to_cloudinary(pdf_path, public_id, cloud_name, api_key, api_secret)
        print(f'Uploaded {public_id} ({res.get("bytes")} B)', file=sys.stderr, flush=True)
        results.append(
            {
                'source': filename,
                'public_id': res.get('public_id'),
                'format': res.get('format'),
                'bytes': res.get('bytes'),
                'secure_url': res.get('secure_url'),
            }
        )

    print(json.dumps(results, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
