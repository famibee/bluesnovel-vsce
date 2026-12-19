/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {t} from '../l10n';
import {openURL} from './bridge';
import {useStg} from './store';
import {Full, Row, TextField} from './parts';
import {compose, vMatches, vNotOneOf, vRequired, vUrl, vUrlOrMail} from './validate';

const vSaveNs = compose(
	vRequired(),
	vMatches(/^[\w.]+$/, t('Only alphanumerics, "_" and "." are allowed')),
	vNotOneOf(['hatsune', 'uc']),
);
const vTitle = compose(vRequired(), vNotOneOf(['初音館にて', '桜の樹の下には']));
const vCreator = compose(vRequired(), vNotOneOf(['ふぁみべぇ']));
const vCreUrl = compose(
	vRequired(),
	vNotOneOf(['https://twitter.com/famibee', 'https://twitter.com/ugainovel']),
	vUrlOrMail(),
);
const vPublisher = compose(vRequired(), vNotOneOf(['電子演劇部']));
const vPubUrl = compose(
	vRequired(), vUrl(),
	vNotOneOf(['https://famibee.blog.fc2.com/', 'https://ugainovel.blog.fc2.com/']),
);
const vDetail = compose(vRequired(), vNotOneOf([
	'江戸川乱歩「孤島の鬼」二次創作ノベルゲームサンプルです。',
	'梶井基次郎「桜の樹の下には」をノベルゲーム化したものです。',
]));

export function StgBasic() {
	const oCfg = useStg(s=> s.oCfg);
	const patchCfg = useStg(s=> s.patchCfg);
	const book = oCfg.book ?? {};

	return <Row>
		<TextField id="save_ns" label={t('Project name')} value={oCfg.save_ns ?? ''}
			placeholder={t('Reverse domain of the publisher URL recommended, e.g. com.example.mygame')}
			validate={vSaveNs} onCommit={v=> {patchCfg({save_ns: v})}}/>
		<TextField id="book.title" label={t('Title of the work')} value={book.title ?? ''}
			placeholder={t('(Any language is fine)')}
			validate={vTitle} onCommit={v=> {patchCfg({book: {...book, title: v}})}}/>

		<TextField id="book.creator" label={t('Author')} value={book.creator ?? ''}
			placeholder={t('Pen name, handle, etc.')}
			validate={vCreator} onCommit={v=> {patchCfg({book: {...book, creator: v}})}}/>
		<TextField id="book.cre_url" label={t('Contact URL / mail')} value={book.cre_url ?? ''}
			placeholder={t('Email, social media, etc.')}
			validate={vCreUrl} onCommit={v=> {patchCfg({book: {...book, cre_url: v}})}}
			after={{label: t('Open'), disabled: Boolean(vCreUrl(book.cre_url ?? '')), onClick: ()=> {openURL(book.cre_url ?? '')}}}/>

		<TextField id="book.publisher" label={t('Publisher')} value={book.publisher ?? ''}
			placeholder={t('Circle name, organization name, etc.')}
			validate={vPublisher} onCommit={v=> {patchCfg({book: {...book, publisher: v}})}}/>
		<TextField id="book.pub_url" label={t('Publisher URL')} value={book.pub_url ?? ''}
			placeholder={t('Your official website, etc.')} type="url"
			validate={vPubUrl} onCommit={v=> {patchCfg({book: {...book, pub_url: v}})}}
			after={{label: t('Open'), disabled: Boolean(vPubUrl(book.pub_url ?? '')), onClick: ()=> {openURL(book.pub_url ?? '')}}}/>

		<Full>
			<div class="stg-field">
				<label class="stg-label" for="book.detail">{t('Description: about the project')}</label>
				<textarea id="book.detail" placeholder={t('Description shown in the installer')}
					class={vDetail(book.detail ?? '') ?'stg-textarea is-invalid' :'stg-textarea'}
					value={book.detail ?? ''}
					onInput={e=> {patchCfg({book: {...book, detail: e.currentTarget.value}})}}
				/>
				{vDetail(book.detail ?? '') && <div class="stg-invalid-feedback">{vDetail(book.detail ?? '')}</div>}
			</div>
		</Full>
	</Row>;
}
