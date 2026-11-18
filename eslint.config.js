// @ts-check
const eslint = require("@eslint/js");
const tseslint = require("typescript-eslint");
const angular = require("angular-eslint");
const unusedImports = require("eslint-plugin-unused-imports");

module.exports = tseslint.config(
  {
    files: ["**/*.ts"],
    extends: [
      eslint.configs.recommended,
      // @ts-ignore
      ...tseslint.configs.recommended,
      // @ts-ignore
      ...tseslint.configs.stylistic,
      // @ts-ignore
      ...angular.configs.tsRecommended,
    ],
    plugins: {
      "unused-imports": unusedImports,
    },
    processor: angular.processInlineTemplates,
    rules: {
      "@angular-eslint/directive-selector": [
        "error",
        {
          type: "attribute",
          prefix: "app",
          style: "camelCase",
        },
      ],
      "@angular-eslint/component-selector": [
        "error",
        {
          type: "element",
          prefix: "app",
          style: "kebab-case",
        },
      ],
      "unused-imports/no-unused-imports": "error",
    },
  },
  {
    // 頁面元件不寫 constructor：依賴用 inject() 當 class field，初始化放欄位初始化式或 ngOnInit（見 CLAUDE.md）。
    // 既有頁面仍有大量舊式 constructor（技術負債），先設 warn；改到該頁時順手移除。
    files: ["src/app/pages/**/*.component.ts"],
    rules: {
      "no-restricted-syntax": [
        "warn",
        {
          selector: "MethodDefinition[kind='constructor']",
          message:
            "頁面元件不寫 constructor：依賴用 inject() 當 class field，初始化放欄位初始化式或 ngOnInit。",
        },
      ],
    },
  },
  {
    // 禁止新增 innerHTML／bypassSecurityTrustHtml／Url 使用點（XSS，見 CLAUDE.md Secure Coding Rules）。
    // 用 no-restricted-properties（與上面 no-restricted-syntax 不同規則）以免互相覆蓋。
    // 確有必要的既有點以 eslint-disable-next-line 加註原因。
    files: ["src/app/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { property: "innerHTML", message: "禁用 innerHTML（XSS）；改用 Angular 綁定，確有必要請 eslint-disable-next-line 並註明原因。" },
        { property: "bypassSecurityTrustHtml", message: "禁用 bypassSecurityTrustHtml（XSS）；確有必要請 eslint-disable-next-line 並註明原因。" },
        { property: "bypassSecurityTrustUrl", message: "禁用 bypassSecurityTrustUrl（XSS）；確有必要請 eslint-disable-next-line 並註明原因。" },
      ],
    },
  },
  {
    files: ["**/*.html"],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility,
    ],
    rules: {},
  },
);
