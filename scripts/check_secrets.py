#!/usr/bin/env python3
"""Small offline guard, not a substitute for a dedicated secret/security audit."""
from pathlib import Path
import re, subprocess, sys
ROOT = Path(__file__).resolve().parents[1]
PATTERNS = [
    r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    r"(?:AKIA|ASIA)[A-Z0-9]{16}",
    r"gh[pousr]_[A-Za-z0-9]{36,}",
    r"github_pat_[A-Za-z0-9_]{50,}",
    r"sk_live_[A-Za-z0-9]{20,}",
    r"sk-(?:proj-)?[A-Za-z0-9_-]{40,}",
]
secret = re.compile('|'.join(PATTERNS))
errors = []
for path in ROOT.rglob('*'):
    rel = path.relative_to(ROOT)
    if not path.is_file() or any(p in {'.git', 'node_modules', 'dist', '__pycache__', '.wrangler'} for p in rel.parts):
        continue
    if path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2'}:
        continue
    text = path.read_text(errors='ignore')
    if secret.search(text):
        errors.append(f'{rel}: possible credential; rotate and investigate (value suppressed)')
    if path.name.startswith(('.env', '.dev.vars')) and path.name not in {'.env.example', '.dev.vars.example'}:
        errors.append(f'{rel}: local secret file must not be committed')
if '--history' in sys.argv:
    result = subprocess.run(['git', 'log', '--all', '-p', '--format='], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if result.returncode:
        errors.append('Cannot scan Git history')
    elif secret.search(result.stdout):
        errors.append('Possible credential in Git history; values suppressed. Rotate, then arrange cleanup.')
for error in errors:
    print(error, file=sys.stderr)
if errors:
    sys.exit(1)
print('Credential pattern scan passed' + (' (including available Git history)' if '--history' in sys.argv else ''))
