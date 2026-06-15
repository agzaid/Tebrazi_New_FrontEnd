/** @type {import('jest').Config} */
module.exports = {
    testEnvironment: 'node',
    testMatch: ['**/tests/**/*.test.js'],
    collectCoverageFrom: [
        'src/**/*.js',
        '!src/index.js',
        '!src/lib/sentry.js',
    ],
    coverageDirectory: 'coverage',
    setupFiles: ['./tests/setup.js'],
    testTimeout: 10000,
    verbose: true,
};
