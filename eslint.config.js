import js from '@eslint/js'
import ts from 'typescript-eslint'

export default ts.config(
  {
    ignores: [
      'dist',
      'dist-bench',
      'test-results',
      'playwright-report',
      'shop/.work',
      'shop/typescript',
    ],
  },
  js.configs.recommended,
  ts.configs.recommended,
  { languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } } },
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
)
