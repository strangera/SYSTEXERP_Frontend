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
    files: ["**/*.html"],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility,
    ],
    rules: {},
  },
);
