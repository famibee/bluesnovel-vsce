/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {t} from '../l10n';
import {useStg} from './store';
import {CheckField, fmtByte, fmtReduce, Row} from './parts';

export function StgSndOpt() {
	const oWss = useStg(s=> s.oWss);
	const hDisabled = useStg(s=> s.hDisabled);
	const setWss = useStg(s=> s.setWss);
	const oOptSnd = useStg(s=> s.oOptSnd);

	const aSize = Object.entries(oOptSnd.hSize)
		.map(([nm, v], key)=> ({key, nm, id: `acdMC${nm.replaceAll('.', '_')}`, ...v}));

	return <Row>
		<div class="stg-field">
			<CheckField isSwitch id="cnv.mat.snd" label={t('Convert mp3 and wav with a codec')}
				checked={oWss['cnv.mat.snd']} disabled={hDisabled['cnv.mat.snd']}
				onChange={v=> {setWss('cnv.mat.snd', v)}}/>
		</div>

		<div class="stg-field">
			<label class="stg-label" for="cnv.mat.snd.codec">{t('Audio codec')}</label>
			<select id="cnv.mat.snd.codec" class="stg-select"
				value={oWss['cnv.mat.snd.codec']}
				onChange={e=> {setWss('cnv.mat.snd.codec', e.currentTarget.value)}}
			>
				<option value="opus">(.m4a) Opus</option>
				<option value="aac">(.aac) Advanced Audio Coding</option>
				<option value="ogg">(.ogg) Vorbis</option>
			</select>
		</div>

		{oOptSnd.sum.baseSize > 0 && <div class="stg-field">
			<table class="stg-table"><thead><tr>
				<th>{t('Total original audio size')}</th>
				<th>{t('After conversion')}</th>
				<th>{t('Reduction')}</th>
			</tr></thead><tbody>
			<tr>
				<td class="num">{fmtByte(oOptSnd.sum.baseSize)}</td>
				<td class="num">{fmtByte(oOptSnd.sum.optSize)}</td>
				<td>{fmtReduce(oOptSnd.sum.optSize, oOptSnd.sum.baseSize)}</td>
			</tr>
			</tbody></table>
		</div>}

		{oOptSnd.sum.baseSize > 0 && <div class="stg-full stg-table-scroll">
			<table class="stg-table"><thead><tr>
				<th>{t('File name')}</th>
				<th>{t('Original audio size')}</th>
				<th>{t('After conversion')}</th>
				<th>{t('Reduction')}</th>
			</tr></thead><tbody>
			{aSize.map(e=> <tr key={e.key} id={e.id}>
				<td>{e.nm}</td>
				<td class="num">{fmtByte(e.baseSize)}</td>
				<td class="num">{fmtByte(e.optSize)}</td>
				<td>{fmtReduce(e.optSize, e.baseSize)}</td>
			</tr>)}
			</tbody></table>
		</div>}
	</Row>;
}
