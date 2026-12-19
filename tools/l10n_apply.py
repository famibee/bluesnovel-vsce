#!/usr/bin/env python3
"""
文字列を `l10n.t()` に置き換え、翻訳を l10n/bundle.l10n.{ja,zh-cn,zh-tw,es}.json へ追記する道具。
使い方: tools/l10n_apply.py <edits.py>
edits.py は FILE（対象 .ts）と ENTRIES を定義する:
  ENTRIES = [(old, new, en, ja, cn, tw, es), ...]
	old … ソース内の置換対象（完全一致。複数あれば全部置換）
	new … 置換後のコード（l10n.t(...)）
	en  … l10n.t の第1引数と同じ文字列（バンドルのキー。{0} 形式）
	ja,cn,tw,es … 各言語の訳。None ならバンドルに足さない
"""
import json, sys, collections, runpy, os
ns = runpy.run_path(sys.argv[1])
FILES = ns['FILES'] if 'FILES' in ns else {ns['FILE']: ns['ENTRIES']}
LOC = ['ja', 'zh-cn', 'zh-tw', 'es']
for fp, entries in FILES.items():
	src = open(fp, encoding='utf-8').read()
	for old, new, *_ in entries:
		if not old: continue	# 翻訳だけ足すエントリ
		assert src.count(old) >= 1, f'{fp}: 見つからない: {old[:60]}'
		src = src.replace(old, new)
	open(fp, 'w', encoding='utf-8').write(src)
	for i, lc in enumerate(LOC):
		f = f'l10n/bundle.l10n.{lc}.json'
		d = json.load(open(f, encoding='utf-8'), object_pairs_hook=collections.OrderedDict) if os.path.exists(f) else collections.OrderedDict()
		for old, new, en, *tr in entries:
			if en and tr[i] is not None: d[en] = tr[i]
		open(f, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent='\t') + '\n')
	print(fp, len(entries), 'entries')
