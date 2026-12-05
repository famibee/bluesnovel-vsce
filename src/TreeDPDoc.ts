/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {oIcon} from './ActivityBar';

import type {TreeDataProvider, ExtensionContext} from 'vscode';
import {commands, env, TreeItem, ThemeIcon, TreeItemCollapsibleState, Uri} from 'vscode';

type TTmpTI = {
	label		: string;
	icon?		: string;
	url?		: string;
	children?	: TTmpTI[];
}

export class TreeDPDoc implements TreeDataProvider<TreeItem> {
	readonly	#aTreeTmp: TTmpTI[]	= [
		{label: '開発者向け情報', icon: 'document',
			url: 'https://famibee.github.io/SKYNovel/dev.html'},
		{label: 'タグリファレンス', icon: 'document',
			url: 'https://famibee.github.io/SKYNovel/tag.html'},
		{label: 'マクロ・プラグインリファレンス', icon: 'document',
			url: 'https://famibee.github.io/SKYNovel/macro_plg.html'},
		{label: '機能ギャラリー', icon: 'document',
			url: 'https://famibee.github.io/SKYNovel_gallery/'},
		{label: 'famibee  連絡先', children: [
			{label: 'famibee blog', icon: 'document', url: 'https://famibee.blog.fc2.com/'},
			{label: 'famibee Mail', icon: 'mail', url: 'mailto:famibee@gmail.com'},
			{label: 'famibee Twitter', icon: 'twitter', url: 'https://twitter.com/famibee'},
		]},
		{label: 'オススメVSCode拡張機能', children: [
			{label: '日本語化', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=MS-CEINTL.vscode-language-pack-ja'},
			{label: 'Material Icon Theme', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=PKief.material-icon-theme'},
			{label: 'Bookmarks', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=alefragnani.Bookmarks'},
			{label: 'HTML Preview', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=tht13.html-preview-vscode'},
			{label: 'HTMLHint', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=mkaufman.HTMLHint'},
			{label: 'Live Server', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer'},
			{label: 'glTF Tools', icon: 'gear', url: 'https://marketplace.visualstudio.com/items?itemName=cesium.gltf-vscode'},
		]},
	];
	readonly	#aTiRoot: TreeItem[];
	// 項目とコマンドは一度だけ作る（同じ ID のコマンドは二重に登録できない）
	readonly	#mTi2Children	= new Map<TreeItem, TreeItem[]>;

	constructor(private readonly ctx: ExtensionContext) {
		this.#aTiRoot = this.#generate('doc', this.#aTreeTmp);
	}

	#generate(parent: string, aTi: TTmpTI[]): TreeItem[] {
		return aTi.map((o, idx)=> {
			const id = (parent === 'doc' ?'skynovel.' :'') +`${parent}/${String(idx)}`;
			const t = new TreeItem(o.label);
			t.contextValue = id;
			if (o.children) {
				t.iconPath = ThemeIcon.Folder;
				t.collapsibleState = TreeItemCollapsibleState.Collapsed;
				this.#mTi2Children.set(t, this.#generate(id, o.children));
			}
			else t.iconPath = o.icon ?oIcon(o.icon) :ThemeIcon.File;

			if (o.url) this.ctx.subscriptions.push(commands.registerCommand(
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				id, ()=> env.openExternal(Uri.parse(o.url!))
			));

			return t;
		});
	}

	readonly getTreeItem = (t: TreeItem)=> t;
	getChildren(t?: TreeItem): TreeItem[] {	// 下に子が居ると何度も呼ばれる
		return t ?this.#mTi2Children.get(t) ?? [] :this.#aTiRoot;
	}
}
