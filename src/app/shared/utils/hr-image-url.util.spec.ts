import { prefixHrImageSrc } from './hr-image-url.util';

describe('prefixHrImageSrc', () => {
  const api = '/TSRD_WEBAPI';

  it('/IMAGES/HR/ 開頭的 img src 補上 ApiUrl', () => {
    const out = prefixHrImageSrc('<p><img src="/IMAGES/HR/2026000647.jpg"></p>', api);
    expect(out).toContain('src="/TSRD_WEBAPI/IMAGES/HR/2026000647.jpg"');
  });

  it('ApiUrl 為完整網址也能補', () => {
    const out = prefixHrImageSrc('<img src="/IMAGES/HR/a.jpg">', 'http://h:5142');
    expect(out).toContain('src="http://h:5142/IMAGES/HR/a.jpg"');
  });

  it('完整網址不變', () => {
    const html = '<img src="https://x.com/IMAGES/HR/a.jpg">';
    expect(prefixHrImageSrc(html, api)).toBe(html);
  });

  it('其他路徑不變', () => {
    const html = '<img src="/IMAGES/OTHER/a.jpg"><img src="data:image/png;base64,AAAA">';
    expect(prefixHrImageSrc(html, api)).toBe(html);
  });

  it('無 img 不變', () => {
    const html = '<p>到職通知 <strong>abc</strong></p>';
    expect(prefixHrImageSrc(html, api)).toBe(html);
  });

  it('多張 img 各自處理', () => {
    const out = prefixHrImageSrc(
      '<img src="/IMAGES/HR/a.jpg"><img src="https://x/y.png"><img src="/IMAGES/HR/b.jpg">', api);
    expect(out).toContain('src="/TSRD_WEBAPI/IMAGES/HR/a.jpg"');
    expect(out).toContain('src="/TSRD_WEBAPI/IMAGES/HR/b.jpg"');
    expect(out).toContain('src="https://x/y.png"');
  });

  it('大小寫不分', () => {
    const out = prefixHrImageSrc('<img src="/images/hr/a.jpg">', api);
    expect(out).toContain('src="/TSRD_WEBAPI/images/hr/a.jpg"');
  });

  it('單引號 src 也能補、開頭 <style> 保留', () => {
    const out = prefixHrImageSrc("<style>p{color:red}</style><img src='/IMAGES/HR/a.jpg'>", api);
    expect(out).toBe("<style>p{color:red}</style><img src='/TSRD_WEBAPI/IMAGES/HR/a.jpg'>");
  });

  it('空字串不變', () => {
    expect(prefixHrImageSrc('', api)).toBe('');
  });
});
