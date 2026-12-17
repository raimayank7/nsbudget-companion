"""Lists the start screen's English texts (every t('...') in src/App.tsx, src/Connection.tsx and the messages that reach the start
screen) and which ones src/startText.json does not translate yet. Run: python -X utf8 scripts/start_text.py [--json] """
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'src')
texts = []
for f in ('App.tsx', 'Connection.tsx'):
    s = open(os.path.join(SRC, f), encoding='utf-8').read()
    texts += [m.group(2) for m in re.finditer(r"""\bt\((['"])((?:(?!\1).)+)\1""", s)]
# messages shown as a problem on the start screen: the Companion's own, the connection's and the camera's
STR = r"'((?:[^'\\]|\\.)*)'|`((?:[^`$\\]|\\.|\$(?!\{))*?)(?:\$\{STILL\})?`"
for f in ('client.ts', '../shared/session.ts', '../shared/qr.tsx', '../shared/offline.ts'):
    s = open(os.path.join(SRC, f), encoding='utf-8').read()
    for a, b in re.findall(STR, s):
        x = (a or b).replace("\\'", "'").strip()
        if re.match(r'[A-Z][^/]{10,}[.!?:]$', x) and ' ' in x:
            texts.append(x)
texts.append('NSBudget still works while this page stays open.')
seen, out = set(), []
for t in texts:
    t = t.strip()
    for part in (re.split(r'(?<=[.?!])\s+', t) if len(t) > 120 else [t]):
        if part not in seen and not part.startswith('{'):
            seen.add(part); out.append(part)
have = json.load(open(os.path.join(SRC, 'startText.json'), encoding='utf-8'))
missing = [t for t in out if any(t not in have[c] for c in ('hi', 'pa'))]
if '--json' in sys.argv:
    print(json.dumps(missing, ensure_ascii=False, indent=1))
else:
    print(len(out), 'texts,', len(missing), 'not translated yet')
