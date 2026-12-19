// fontverter 同梱の index.d.ts は export が無く import できないので、必要な分だけ宣言する
declare module 'fontverter' {
	type Format = 'truetype' | 'sfnt' | 'woff' | 'woff2';
	const fontverter: {
		convert(buf: Buffer, toFormat: Format, fromFormat?: Format): Promise<Buffer>;
	};
	export default fontverter;
}
