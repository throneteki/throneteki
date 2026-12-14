import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';

export default [
    js.configs.recommended,
    {
        files: [
            'client/**/*.jsx',
            'client/**/*.js',
            'server/**/*.js',
            'test/**/*.js',
            'vitest*.js'
        ],
        ignores: ['coverage'],
        languageOptions: {
            globals: {
                ...globals.browser,
                ...globals.node,
                ...globals.vitest,
                integration: 'readable'
            },
            ecmaVersion: 'latest',
            sourceType: 'module',
            parserOptions: {
                ecmaFeatures: {
                    jsx: true
                }
            }
        },
        rules: {
            'no-unused-vars': [
                'warn',
                {
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^(_|React$)',
                    caughtErrors: 'none'
                }
            ],
            // TODO: rules new since ESLint 8, off until the codebase is fixed
            'no-useless-assignment': 'off',
            'preserve-caught-error': 'off'
        }
    },
    {
        ...eslintReact.configs.recommended,
        files: ['client/**/*.{js,jsx}'],
        rules: {
            ...eslintReact.configs.recommended.rules,
            // TODO: rules new with @eslint-react, off until the codebase is fixed
            '@eslint-react/set-state-in-effect': 'off',
            '@eslint-react/no-array-index-key': 'off',
            '@eslint-react/naming-convention-ref-name': 'off',
            '@eslint-react/use-state': 'off',
            '@eslint-react/purity': 'off',
            '@eslint-react/no-forward-ref': 'off',
            '@eslint-react/no-unsafe-component-will-receive-props': 'off'
        }
    },
    prettierRecommended,
    {
        rules: {
            'prettier/prettier': [
                'error',
                {
                    endOfLine: 'auto'
                }
            ]
        }
    }
];
