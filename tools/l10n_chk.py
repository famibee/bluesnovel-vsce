#!/usr/bin/env python3
"""l10n.t('…')（拡張機能）・t('…')（views/ の webview）・{{…}}（htm）の英語キーが、全言語の bundle に揃っているかを検査する（足りなければ exit 1）"""
import glob, json, re, sys
keys = set()
def dec(s):
	return json.loads('"' + s.replace('"', '\\"').replace("\\'", "'") + '"')
R  = re.compile(r"l10n\.t\(\s*'((?:[^'\\]|\\.)*)'")
RT = re.compile(r"(?<![\w.])t\(\s*'((?:[^'\\]|\\.)*)'")
RH = re.compile(r"\{\{\{?(.+?)\}?\}\}")
for fp in glob.glob('src/*.ts') + glob.glob('src/batch/*.ts'):
	for m in R.finditer(open(fp, encoding='utf-8').read()): keys.add(dec(m.group(1)))
for fp in glob.glob('server/src/*.ts'):
	for m in RT.finditer(open(fp, encoding='utf-8').read()): keys.add(dec(m.group(1)))
# 動的キー: src/CmnLib.ts の hDiagL2s の mes（Config.ts・Project.ts が l10n.t(mes) で引く）
for m in re.finditer(r"mes\t: '((?:[^'\\]|\\.)*)'", open('src/CmnLib.ts', encoding='utf-8').read()): keys.add(dec(m.group(1)))
for fp in glob.glob('views/*.ts') + glob.glob('views/stg/*.ts*'):
	for m in RT.finditer(open(fp, encoding='utf-8').read()): keys.add(dec(m.group(1)))
for fp in ['views/tmpwiz.htm', 'views/envinfo.htm', 'views/folder.htm', 'views/setting.htm']:
	for m in RH.finditer(open(fp, encoding='utf-8').read()): keys.add(m.group(1).replace('{', '').replace('}', ''))
ng = 0
for lc in ['ja', 'zh-cn', 'zh-tw', 'es', 'ko', 'fr', 'pt-br', 'hi', 'ar']:
	d = json.load(open(f'l10n/bundle.l10n.{lc}.json', encoding='utf-8'))
	miss = sorted(keys - set(d))
	extra = sorted(set(d) - keys)
	print(f'{lc}: 使用 {len(keys)} / bundle {len(d)}  不足 {len(miss)}  余り {len(extra)}')
	for k in miss: print('  不足:', k[:100]); ng = 1
	# プレースホルダ（`$`・`{n}`）の個数が原文と違う訳は、値がずれる・欠けるので落とす
	for k, v in d.items():
		if k.count('$') != v.count('$') or sorted(re.findall(r'\{\d+\}', k)) != sorted(re.findall(r'\{\d+\}', v)):
			print('  プレースホルダ不一致:', k[:80]); ng = 1
	for k in extra: print('  余り:', k[:100])
sys.exit(ng)
