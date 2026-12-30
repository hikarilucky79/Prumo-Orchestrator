import ts from "typescript-eslint";
export default [
  {
    ignores: [
      "dist/**",
      "apps/dashboard/dist/**",
      "**/.prumo/**",
      ".prumo-backups/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "release/**",
    ],
  },
  ...ts.configs.recommended,
];
