// ブログ記事のプレビュー
//	本文（同じフォルダの blog.html）を VSCode の地球儀ボタンで開くと、ブログの枠と CSS を付ける。
//	本文の先頭のコメントと <!DOCTYPE> <meta> <script> の行は FC2 に一緒に貼っても影響しない
//	（FC2 では、このファイルが見つからず何も起きない）。
//	・表題は本文の <!-- 表題: … --> から取る
//	・FC2 の画像は、同じ名前のファイルが本文の隣にあれば手元のものを出す

/* global document, location, Node, addEventListener */

addEventListener('DOMContentLoaded', ()=> {
	if (location.protocol !== 'file:') return;

	// ブログ本体の CSS。テンプレート作者のものなので取り込まず、公開中のものを読む
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = 'https://blog-imgs-123.fc2.com/f/a/m/famibee/css/0c0b2.css';
	document.head.append(link);
	document.title = 'ブログ記事プレビュー';

	const el = (tag, attr, ...child)=> {
		const e = Object.assign(document.createElement(tag), attr);
		e.append(...child);
		return e;
	};
	const comment = [...document.childNodes, ...document.head.childNodes, ...document.body.childNodes]
		.find(n=> n.nodeType === Node.COMMENT_NODE && n.data.includes('表題:'));
	const title = comment?.data.split('表題:')[1].trim() ?? '（表題なし）';

	const body = el('div', {className: 'entry_body'}, ...document.body.childNodes);
	document.body.append(
		el('div', {id: 'container'},
			el('div', {id: 'bg_con'},
				el('div', {id: 'main'},
					el('div', {className: 'content'},
						el('h2', {className: 'entry_header', textContent: title}),
						body)),
				el('div', {id: 'sidemenu'}))),
	);

	for (const img of body.querySelectorAll('img[src*=".fc2.com/"]')) {
		const url = img.src;
		img.addEventListener('error', ()=> {img.src = url}, {once: true});
		img.src = url.slice(url.lastIndexOf('/') + 1);
	}
});
