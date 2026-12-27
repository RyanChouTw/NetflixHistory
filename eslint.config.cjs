const globals = (names) => Object.fromEntries(names.split(' ').map((name) => [name, 'readonly']));
module.exports = [
  {
    files: ['**/*.js', '**/*.cjs'],
    rules: {
      'no-undef': 'error',
      'no-unused-vars': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-constant-condition': 'error',
      'no-fallthrough': 'error',
      eqeqeq: 'error',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['src/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: globals(
        'chrome window document location setTimeout clearTimeout URL importScripts fetch AbortSignal crypto Option',
      ),
    },
  },
  {
    files: ['tests/*.cjs'],
    languageOptions: {
      globals: globals(
        'chrome document history URL console process setTimeout structuredClone Buffer Event',
      ),
    },
  },
];
