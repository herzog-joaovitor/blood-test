import js from '@eslint/js'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['dist', 'dist-bench', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ts.configs.recommended,
  { rules: { '@typescript-eslint/no-non-null-assertion': 'off' } },
)
