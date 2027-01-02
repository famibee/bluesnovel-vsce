/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {t} from '../l10n';
import {openURL, copyTxt} from './bridge';
import {useStg} from './store';
import {CheckField, Row, Section} from './parts';

// T_CFG.debug はすべて必須の真偽値なので、この並びで固定（本体の型と合わせて変える）
// .tsx では `<const>` 記法が JSX と衝突して構文エラーになるため `as const` のまま
// eslint-disable-next-line @typescript-eslint/consistent-type-assertions
const A_DEBUG_KEY = ['devtool', 'dumpHtm', 'token', 'tag', 'putCh', 'debugLog', 'baseTx', 'masume', 'variable'] as const;
const DEF_DEBUG = {
	devtool: false, dumpHtm: false, token: false, tag: false, putCh: false,
	debugLog: false, baseTx: false, masume: false, variable: false,
};

export function StgDebug() {
	const oCfg = useStg(s=> s.oCfg);
	const patchCfg = useStg(s=> s.patchCfg);
	const debug = oCfg.debug ?? DEF_DEBUG;
	const mask = useStg(s=> s.mask);
	const maskBusy = useStg(s=> s.maskBusy);
	const setMask = useStg(s=> s.setMask);

	return <Row>
		<Section>{t('Debug switches')}</Section>
		{A_DEBUG_KEY.map(nm=> <CheckField
			key={nm} id={`debug.${nm}`} label={nm}
			checked={debug[nm]}
			onChange={v=> {patchCfg({debug: {...debug, [nm]: v}})}}
		/>)}

		<Section>{t('Text masking')}</Section>
		<div class="stg-field">
			<CheckField isSwitch id="mask" label={t('Mask scripts and images')}
				checked={mask} disabled={maskBusy} onChange={setMask}/>
		</div>

		<Section>{t('Open save data location')}</Section>
		<div class="stg-field">
			<label class="stg-label" for="open.dev.save_path">{t('Reference: developer information')}</label>
			<div class="stg-input-group">
				<span class="stg-label">{t('[Save data location]')}</span>
				<button type="button" id="open.dev.save_path" class="stg-btn"
					onClick={()=> {openURL('https://famibee.github.io/SKYNovel/dev.html#save_path')}}>{t('Open')}</button>
			</div>
		</div>
		<div class="stg-field">
			<label class="stg-label">{t('Browser version')}</label>
			<span class="stg-label">{t('Saved in the browser\'s local storage')}</span>
		</div>
		<div class="stg-field">
			<label class="stg-label" for="copy.folder_save_app">{t('App version (normal run)')}</label>
			<div class="stg-input-group">
				<span class="stg-label">{t('Please open it manually')}</span>
				<button type="button" id="copy.folder_save_app" class="stg-btn"
					onClick={()=> {copyTxt('copy.folder_save_app')}}>Copy Path</button>
			</div>
		</div>
		<div class="stg-field">
			<label class="stg-label" for="open.folder_save_dbg">{t('App version (debug run)')}</label>
			<div class="stg-input-group">
				<span class="stg-label">.vscode/storage/</span>
				<button type="button" id="open.folder_save_dbg" class="stg-btn"
					onClick={()=> {openURL('ws-folder:///.vscode/storage/')}}>{t('Open')}</button>
			</div>
		</div>
	</Row>;
}
