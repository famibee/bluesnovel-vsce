/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

/** フォルダ名にすると親などを指す名前。発行者名はアンインストーラが消すフォルダ名になる */
export const isUnsafeDirName = (nm: string)=> nm.split(/[\\/]/).some(v=> /^[\s.]*$/.test(v));
