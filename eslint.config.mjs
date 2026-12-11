// ESLint setup for the plain <script> files in js/.
// They are classic scripts that share one global scope, so every top-level name
// declared in one file is a global for the others. Those names are collected here
// by parsing the files, so the list never goes stale.
import fs from 'node:fs';
import path from 'node:path';
import js from '@eslint/js';
import globals from 'globals';
import * as espree from 'espree';

const files = fs.readdirSync('js', { recursive: true }).filter((f) => f.endsWith('.js'));
const shared = {};
const declaredIn = {};
const declare = (n, kind, f) => {
  // two classic scripts declaring the same top-level name is a SyntaxError that stops the second file loading
  // names the browser (or a CDN library) already owns at the global level can't be redeclared there either
  if (
    [
      'window',
      'document',
      'location',
      'top',
      'self',
      'parent',
      'frames',
      'undefined',
      'NaN',
      'Infinity',
      'supabase',
      'Tesseract',
    ].includes(n)
  )
    throw new Error(`Top-level name "${n}" in js/${f} clashes with a browser/library global`);
  if (declaredIn[n]) throw new Error(`Top-level name "${n}" is declared in both js/${declaredIn[n]} and js/${f}`);
  declaredIn[n] = f;
  shared[n] = kind;
};
const names = (p) =>
  !p
    ? []
    : p.type === 'Identifier'
      ? [p.name]
      : p.type === 'ObjectPattern'
        ? p.properties.flatMap((q) => names(q.type === 'RestElement' ? q.argument : q.value))
        : p.type === 'ArrayPattern'
          ? p.elements.flatMap(names)
          : p.type === 'RestElement'
            ? names(p.argument)
            : p.type === 'AssignmentPattern'
              ? names(p.left)
              : [];
for (const f of files) {
  const ast = espree.parse(fs.readFileSync(path.join('js', f), 'utf8'), {
    ecmaVersion: 'latest',
    sourceType: 'script',
  });
  for (const st of ast.body) {
    if (st.type === 'FunctionDeclaration' || st.type === 'ClassDeclaration') declare(st.id.name, 'readonly', f);
    if (st.type === 'VariableDeclaration')
      for (const d of st.declarations)
        for (const n of names(d.id)) declare(n, st.kind === 'const' ? 'readonly' : 'writable', f);
  }
}

export default [
  js.configs.recommended,
  {
    files: ['js/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser, ...shared, supabase: 'readonly', Tesseract: 'readonly' },
    },
    rules: {
      // names are shared between files, so "unused" top-level declarations are expected
      'no-unused-vars': ['warn', { vars: 'local', args: 'none', caughtErrors: 'none' }],
      'no-redeclare': ['error', { builtinGlobals: false }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
    },
  },
  {
    // dev/fake-supabase.js: a plain browser script for the smoke test page; scripts/: Node tools
    files: ['dev/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: globals.browser },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
  },
  {
    files: ['sw.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: globals.serviceworker },
    rules: { 'no-empty': ['warn', { allowEmptyCatch: true }] },
  },
];
