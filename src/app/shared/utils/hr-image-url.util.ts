// 比對 <img ... src="/IMAGES/HR/（雙引號或單引號），$1 為 src= 之前的部分、$2 為引號
const HR_IMG_SRC = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(\/IMAGES\/HR\/)/gi;

/**
 * 將 HTML 中 img src 以 /IMAGES/HR/ 開頭（大小寫不分）者，前綴後端位址（environment.ApiUrl）。
 * 純字串替換，其他內容（含開頭 <style>）與無符合者原樣回傳。
 */
export function prefixHrImageSrc(html: string, apiUrl: string): string {
  if (!html) return html;
  return html.replace(HR_IMG_SRC, (_m, head: string, quote: string, path: string) =>
    `${head}${quote}${apiUrl}${path}`);
}
