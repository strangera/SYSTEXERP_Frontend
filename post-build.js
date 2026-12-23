const fs = require('fs');
const path = require('path');

// 從命令行參數獲取配置名稱和目標 URL
const configName = process.argv[2];
const rewriteUrl = process.argv[3];

// 確保輸出路徑與 angular.json 中的一致
// 修正點：加上 'browser' 子目錄
const baseOutputPath = 'dist/tsrderp-frontend';
const outputPath = path.join(baseOutputPath, 'browser');

if (!configName || !rewriteUrl) {
  console.error('Usage: node post-build.js <configName> <rewriteUrl>');
  process.exit(1);
}

const templateFileName = 'web.config.template';
const finalFileName = 'web.config';

// 修正點：使用新的 outputPath
const templatePath = path.join(__dirname, outputPath, templateFileName);
const targetPath = path.join(__dirname, outputPath, finalFileName);

try {
  // 1. 讀取模板內容
  let content = fs.readFileSync(templatePath, 'utf8');

  // 2. 替換佔位符
  content = content.replace('@@IIS_REWRITE_URL@@', rewriteUrl);

  // 3. 寫入最終的 web.config
  fs.writeFileSync(targetPath, content, 'utf8');

  // 4. 移除模板檔案
  fs.unlinkSync(templatePath);

  console.log(`[${configName}] web.config 已成功生成!`);
  console.log(`檔案位置: ${targetPath}`);
} catch (error) {
  console.error('生成 web.config 失敗:', error.message);
  console.error(`請確認 ${templatePath} 檔案是否存在。`);
  process.exit(1);
}

// 依打包版本替換 index.html 的 favicon / <title>（src/index.html 預設為南紡）
// <title> 必須在靜態 HTML 就換掉：app.component 的 setTitle() 要等 JS 載完才執行，
// 網路慢或 F5 重整時，瀏覽器分頁會先顯示 index.html 原本的南紡標題。
// title 直接從 environment 檔讀 brand.documentTitle，不在此重複寫死，避免兩邊不同步。
const brandMap = {
  'tsrdweb-systex': { favicon: 'systex-favicon.ico', envFile: 'src/environments/environment.systex.ts' },
};
const brand = brandMap[configName];
if (brand) {
  const envSource = fs.readFileSync(path.join(__dirname, brand.envFile), 'utf8');
  const titleMatch = envSource.match(/documentTitle\s*:\s*(['"`])(.*?)\1/);
  if (!titleMatch) {
    console.error(`[${configName}] ${brand.envFile} 找不到 brand.documentTitle，標題替換失敗`);
    process.exit(1);
  }
  brand.title = titleMatch[2];
  const indexPath = path.join(__dirname, outputPath, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  if (!html.includes('href="favicon.ico"')) {
    console.error(`[${configName}] index.html 找不到 href="favicon.ico"，favicon 替換失敗`);
    process.exit(1);
  }
  if (!/<title>[^<]*<\/title>/.test(html)) {
    console.error(`[${configName}] index.html 找不到 <title>，標題替換失敗`);
    process.exit(1);
  }
  html = html
    .replace('href="favicon.ico"', `href="${brand.favicon}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${brand.title}</title>`);
  fs.writeFileSync(indexPath, html, 'utf8');
  console.log(`[${configName}] index.html favicon 已替換為 ${brand.favicon}，title 已替換為 ${brand.title}`);
}
