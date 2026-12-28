// Finds mistakes that the tests can miss, such as names that don't exist and values nobody uses.
// The rules are Cloudflare's. Prettier looks after layout, so this doesn't.
import cloudflare from '@cloudflare/oxlint-config'
import { defineConfig } from 'oxlint'

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, 'dist', 'data', 'campuses', '.claude'],
  options: { typeCheck: false }, // plain JavaScript, so there are no types to check
  rules: {
    // Against how this code is written, on purpose.
    curly: 'off',
    'prefer-const': 'off', // variables are declared in groups
    'no-unused-expressions': 'off',
    'no-promise-executor-return': 'off',
    'no-empty': 'off', // saving and audio may fail quietly
    'import/no-namespace': 'off', // three.js
    'react-hooks/rules-of-hooks': 'off', // there is no React here
    '@nkzw/no-instanceof': 'off',
    'quality/no-array-filter-map': 'off',
    'quality/no-conditional-empty-object-spread': 'off',
    'typescript/no-misused-spread': 'off',
    'typescript/no-unsafe-unary-minus': 'off',
    'typescript/require-array-sort-compare': 'off',
    'typescript/unbound-method': 'off',
    'typescript/use-unknown-in-catch-callback-variable': 'off',
    'unicorn/catch-error-name': 'off',
    'unicorn/consistent-function-scoping': 'off',
    'unicorn/no-magic-array-flat-depth': 'off',
    'unicorn/no-useless-promise-resolve-reject': 'off',
    'unicorn/no-useless-spread': 'off',
    'unicorn/numeric-separators-style': 'off',
    'unicorn/prefer-at': 'off',
    'unicorn/prefer-number-properties': 'off',
    'unicorn/prefer-set-has': 'off',
    'unicorn/prefer-single-call': 'off',
    'unicorn/prefer-string-raw': 'off',
    'unicorn/prefer-string-replace-all': 'off',
    'unicorn/prefer-structured-clone': 'off',
    // Worth another look one day: a few places start something and don't wait for it, or throw plain text.
    'no-throw-literal': 'off',
    'typescript/await-thenable': 'off',
    'typescript/no-floating-promises': 'off',
  },
  overrides: [{ files: ['meet/**'], globals: { WebSocketPair: 'readonly', WebSocketRequestResponsePair: 'readonly' } }],
})
