const js = require('@eslint/js');
const fs = require('fs');
const path = require('path');

// The renderer is split into several classic <script> files, and classic
// scripts share one global lexical scope: a top-level const or function
// declared in one file is visible in all the others. ESLint analyses one file
// at a time, so the shared names are collected here and handed to it as
// globals - otherwise every cross-file reference would look undefined.
//
// The names are read from the sources, so a name that is used but never
// declared still fails with no-undef.
function collectRendererGlobals() {
  const dir = path.join(__dirname, 'src');
  const globals = {};
  for (const entry of fs.readdirSync(dir)) {
    if (!/^renderer.*\.js$/.test(entry)) continue;
    const text = fs.readFileSync(path.join(dir, entry), 'utf8');
    const declarations = /^(const|let|var|function|async function|class)\s+([A-Za-z_$][\w$]*)/gm;
    let match = declarations.exec(text);
    while (match) {
      const kind = match[1];
      const name = match[2];
      // A const or a function is never reassigned; let and var are.
      globals[name] = kind === 'let' || kind === 'var' ? 'writable' : 'readonly';
      match = declarations.exec(text);
    }
  }
  return globals;
}

const rendererGlobals = collectRendererGlobals();

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'output/**',
      'Up/**',
      'src/vendor/**',
      'legacy/**',
      '.ref/**',
      'package-lock.json'
    ]
  },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...require('globals').node,
        ...require('globals').browser
      }
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // CLAUDE.md forbids silently swallowed errors, so an empty catch block
      // is an error here: every handler has to log or re-throw.
      'no-empty': ['error', { allowEmptyCatch: false }],
      'no-constant-condition': ['error', { checkLoops: false }]
    }
  },
  {
    files: ['src/renderer*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...require('globals').browser,
        ...rendererGlobals
      }
    },
    rules: {
      // The shared scope makes a per-file unused check meaningless: a name
      // declared here is usually used in another renderer file.
      'no-unused-vars': 'off'
    }
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: require('globals').node
    }
  },
  {
    files: ['scripts/**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: require('globals').node
    }
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: require('globals').node
    }
  }
];