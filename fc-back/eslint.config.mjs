import oracles from '@tanstack/eslint-plugin-oracles'
import tsParser from '@typescript-eslint/parser'

const production = [
  '*.ts',
  'action/**/*.{ts,tsx}',
  'db/**/*.ts',
  'lib/**/*.ts',
  'routes/**/*.ts',
]

export default [
  { ignores: ['dist/**', 'webpage/**'] },
  { files: ['**/*.{ts,tsx}'], languageOptions: { parser: tsParser } },
  {
    ...oracles.configs.recommended,
    rules: {
      ...oracles.configs.recommended.rules,
      'oracle/law-block': 'off',
    },
  },
  oracles.configs.production,
  {
    files: production,
    ignores: oracles.configs.production.ignores,
    plugins: { oracle: oracles },
    rules: {
      'oracle/no-oracle-disable': 'error',
      'oracle/probe-form': 'error',
    },
  },
]
