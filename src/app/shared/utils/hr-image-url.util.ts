const HR_IMAGE_PREFIX = /^\/IMAGES\/HR\//i;

/**
 * 將 HTML 中 img src 以 /IMAGES/HR/ 開頭（大小寫不分）者，前綴後端位址（environment.ApiUrl）。
 * 其他 img 與無 img 的內容原樣回傳。
 */
export function prefixHrImageSrc(html: string, apiUrl: string): string {
  if (!html) return html;

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const imgs = Array.from(doc.querySelectorAll('img')).filter(img =>
    HR_IMAGE_PREFIX.test(img.getAttribute('src') ?? ''));
  if (imgs.length === 0) return html;

  for (const img of imgs) {
    img.setAttribute('src', apiUrl + img.getAttribute('src'));
  }
  return doc.body.innerHTML;
}
