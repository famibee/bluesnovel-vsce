#!/usr/bin/env python3
"""l10n.t('…') の英語キーが、全言語の bundle に揃っているかを検査する（足りなければ exit 1）"""
import glob, json, re, sys
keys = set()
R = re.compile(r"l10n\.t\(\s*(?:'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\")")
for fp in glob.glob('src/*.ts'):
	for m in R.finditer(open(fp, encoding='utf-8').read()):
		s = m.group(1) if m.group(1) is not None else m.group(2)
		keys.add(json.loads('"' + s.replace('"', '\\"').replace("\\'", "'") + '"'))
ng = 0
for lc in ['ja', 'zh-cn', 'zh-tw', 'es']:
	d = json.load(open(f'l10n/bundle.l10n.{lc}.json', encoding='utf-8'))
	miss = sorted(keys - set(d))
	extra = sorted(set(d) - keys)
	print(f'{lc}: 使用 {len(keys)} / bundle {len(d)}  不足 {len(miss)}  余り {len(extra)}')
	for k in miss: print('  不足:', k[:100]); ng = 1
	for k in extra: print('  余り:', k[:100])
sys.exit(ng)
