/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {t} from '../l10n';
import {openURL} from './bridge';
import {selectIcon, useStg} from './store';
import {CheckField, fmtByte, fmtReduce, Row, Section} from './parts';

// パスが空のあいだのダミーアイコン（白地に音符っぽい四角）
const SRC_ICON_DEF = 'data:image/svg+xml;base64,PHN2ZyBoZWlnaHQ9IjY0MCIgcHJlc2VydmVBc3BlY3RSYXRpbz0ieE1pZFlNaWQgbWVldCIgdmlld0JveD0iMCAwIDY0MCA2NDAiIHdpZHRoPSI2NDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgeG1sbnM6eGxpbms9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGxpbmsiPjxkZWZzPjxwYXRoIGlkPSJhIiBkPSJtMCAzMjBjMCAxNzYuNzIgMTQzLjI4IDMyMCAzMjAgMzIwczMyMC0xNDMuMjggMzIwLTMyMC0xNDMuMjgtMzIwLTMyMC0zMjAtMzIwIDE0My4yOC0zMjAgMzIwem0yMDAgMTAwdi0yMDBoODB2MjAwem0xNjAgMHYtMjAwaDgwdjIwMHoiLz48L2RlZnM+PHBhdGggZD0ibTE0Ny40OSAxODAuNDFoMzUyLjR2MjgyLjY5aC0zNTIuNHoiIGZpbGw9IiNmZmYiLz48dXNlIGZpbGw9IiMyZTJlMmUiIHhsaW5rOmhyZWY9IiNhIi8+PHVzZSBmaWxsPSJub25lIiB4bGluazpocmVmPSIjYSIvPjwvc3ZnPg==';

export function StgPkg() {
	const oWss = useStg(s=> s.oWss);
	const hDisabled = useStg(s=> s.hDisabled);
	const setWss = useStg(s=> s.setWss);
	const aCnvFont = useStg(s=> s.aCnvFont);
	const pathIcon = useStg(s=> s.pathIcon);
	const errIcon = useStg(s=> s.errIcon);
	const fld_src = useStg(s=> s.fld_src);
	const picRev = useStg(s=> s.picRev);

	const srcIcon = pathIcon ?`${pathIcon}?${String(picRev)}` :SRC_ICON_DEF;

	return <Row>
		<div class="stg-field">
			<label class="stg-label" for="open.readme.txt">{t('Open readme.txt')}</label>
			<div class="stg-input-group">
				<span class="stg-label">【build/include/readme.txt】</span>
				<button type="button" id="open.readme.txt" class="stg-btn"
					onClick={()=> {openURL('ws-file:///build/include/readme.txt')}}>{t('Open')}</button>
			</div>
		</div>
		<div class="stg-field">
			<label class="stg-label">{t('Font size optimization')}</label>
			<CheckField isSwitch id="cnv.font.subset" label={t('Minimize to what is needed')}
				checked={oWss['cnv.font.subset']} disabled={hDisabled['cnv.font.subset']}
				onChange={v=> {setWss('cnv.font.subset', v)}}/>
		</div>

		<Section>{t('Font information')}</Section>
		<div class="stg-full stg-table-scroll">
			<table class="stg-table"><thead><tr>
				<th>{t('File name')}</th>
				<th>{t('Original file location')}</th>
				<th>{t('Size (original)')}</th>
				<th>{t('Size (output)')}</th>
				<th>{t('Reduction')}</th>
				<th>{t('Log')}</th>
			</tr></thead><tbody>
			{aCnvFont.map(e=> <>
				<tr key={e.nm}>
					<td>{e.nm}</td>
					<td>{e.mes}</td>
					<td class="num">{fmtByte(e.iSize)}</td>
					<td class="num">{fmtByte(e.oSize)}</td>
					<td>{fmtReduce(e.oSize, e.iSize)}</td>
					<td>
						<button type="button" class="stg-btn"
							onClick={()=> {openURL(`ws-file:///${fld_src}/font/subset_font_${e.nm}.txt`)}}>{t('Open')}</button>
					</td>
				</tr>
				{e.err && <tr class="stg-table-row-err">
					<td/>
					<td colSpan={5}>{e.err}</td>
				</tr>}
			</>)}
			</tbody></table>
		</div>

		<Section>{t('App icon')}</Section>
		<div class="stg-field">
			<img loading="lazy" src={srcIcon} onClick={selectIcon} class="stg-icon-pic"/>
		</div>
		<div class="stg-field">
			<label class="stg-label">{t('Create automatically from an image')}</label>
			<ul class="stg-radio-list">
				<li class="stg-radio">
					<input type="radio" class="stg-radio-input" name="rgCnvIconShape" id="rgCnvIconShape0"
						checked={oWss['cnv.icon.shape'] === 0}
						onChange={()=> {setWss('cnv.icon.shape', 0)}}/>
					<label class="stg-radio-label" for="rgCnvIconShape0">{t('No processing')}</label>
				</li>
				<li class="stg-radio">
					<input type="radio" class="stg-radio-input" name="rgCnvIconShape" id="rgCnvIconShape1"
						checked={oWss['cnv.icon.shape'] === 1}
						onChange={()=> {setWss('cnv.icon.shape', 1)}}/>
					<label class="stg-radio-label" for="rgCnvIconShape1">{t('Round')}</label>
				</li>
				<li class="stg-radio">
					<input type="radio" class="stg-radio-input" name="rgCnvIconShape" id="rgCnvIconShape2"
						checked={oWss['cnv.icon.shape'] === 2}
						onChange={()=> {setWss('cnv.icon.shape', 2)}}/>
					<label class="stg-radio-label" for="rgCnvIconShape2">{t('Rounded corners')}</label>
				</li>
			</ul>
			<div class="stg-input-group" style={{marginTop: '.5rem'}}>
				<button type="button" class="stg-btn" onClick={selectIcon}>{t('Select file')}</button>
				{errIcon && <span class="stg-invalid-feedback">{errIcon}</span>}
			</div>
		</div>
	</Row>;
}
