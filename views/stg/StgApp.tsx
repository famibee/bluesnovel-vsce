/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {t} from '../l10n';
import {useStg} from './store';
import {NumField, Row, Section, TextField} from './parts';
import {compose, RE_SEMVER, vBgColor, vInteger, vMatches, vMin, vRequired} from './validate';

const MES_REQ = t('This field is required');
const vWidth	= compose(vRequired(MES_REQ), vInteger(), vMin(300, t('Must be {0} or more', 300)));
const vHeight	= compose(vRequired(MES_REQ), vInteger(), vMin(300, t('Must be {0} or more', 300)));
const vVersion	= compose(vRequired(MES_REQ), vMatches(RE_SEMVER, t('Use semantic versioning such as 1.0.0')));
const vMaxLen	= compose(vRequired(MES_REQ), vInteger(), vMin(10, t('Must be {0} or more', 10)));
const vTagch	= compose(vRequired(MES_REQ), vInteger(), vMin(1, t('Must be {0} or more', 1)));
const vAutoWait	= compose(vRequired(MES_REQ), vInteger(), vMin(1, t('Must be {0} or more', 1)));

// oCfg.*? が未着（ブラウザ直開き・初期化前）のときの穴埋め。DEF_CFG と値を揃える
const DEF_WINDOW = {width: 300, height: 300};
const DEF_LOG = {max_len: 1024};
const DEF_INIT = {bg_color: '#000000', tagch_msecwait: 10, auto_msecpagewait: 3500, escape: ''};

export function StgApp() {
	const oCfg = useStg(s=> s.oCfg);
	const patchCfg = useStg(s=> s.patchCfg);
	const book = oCfg.book ?? {};
	const o_window = oCfg.window ?? DEF_WINDOW;
	const log = oCfg.log ?? DEF_LOG;
	const init = oCfg.init ?? DEF_INIT;

	return <Row>
		<NumField id="book.width" label={t('App width')} value={o_window.width} validate={vWidth}
			onCommit={v=> {patchCfg({window: {...o_window, width: v}})}}/>
		<NumField id="book.height" label={t('App height')} value={o_window.height} validate={vHeight}
			onCommit={v=> {patchCfg({window: {...o_window, height: v}})}}/>

		<TextField id="book.version" label={t('Version')} value={book.version ?? ''}
			placeholder={t('e.g. 1.0.0')} validate={vVersion}
			onCommit={v=> {patchCfg({book: {...book, version: v}})}}/>

		<NumField id="book.max_len" label={t('Log length')} value={log.max_len} validate={vMaxLen}
			onCommit={v=> {patchCfg({log: {max_len: v}})}}/>

		<Section>{t('Initial values')}</Section>
		<NumField id="book.tagch_msecwait" label={t('Text display wait (ms)')} value={init.tagch_msecwait} validate={vTagch}
			onCommit={v=> {patchCfg({init: {...init, tagch_msecwait: v}})}}/>
		<NumField id="book.auto_msecpagewait" label={t('Text display wait in auto mode (ms)')} value={init.auto_msecpagewait} validate={vAutoWait}
			onCommit={v=> {patchCfg({init: {...init, auto_msecpagewait: v}})}}/>

		<TextField id="book.escape" label={t('Escape character')} value={init.escape} placeholder={t('Half-width symbol recommended')}
			onCommit={v=> {patchCfg({init: {...init, escape: v.replaceAll(/[ &()*;[\]]/g, '')}})}}/>

		<div class="stg-field">
			<label class="stg-label" for="book.bg_color">{t('Background color')}</label>
			<input id="book.bg_color" type="color" class="stg-input"
				value={vBgColor(init.bg_color) ?'#000000' :init.bg_color}
				onInput={e=> {patchCfg({init: {...init, bg_color: e.currentTarget.value}})}}/>
		</div>
	</Row>;
}
