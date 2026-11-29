# pw-flaky-lab

A small practice lab for finding and fixing unreliable Playwright tests.

It contains a demo store (`pw-flaky-lab-app/`) and a test suite (`tests/`). The tests come
in three kinds:

- **Flaky:** pass most of the time, but fail now and then.
- **Broken:** fail every time.
- **Unfinished:** describe the goal and steps in comments, but the code is missing.

Your job is to find out why each one fails and fix it properly.

## Requirements

- Node.js 20.12 or newer

## Setup

```sh
npm install
npx playwright install chromium
```

On Linux or a fresh CI machine, use `npx playwright install --with-deps chromium` to also
install the system libraries the browser needs.

Then copy `.env.example` to `.env` and fill in the demo store login:

```sh
TEST_USER=Shopper
TEST_PASS=test123
```

These credentials only work on the local demo store.

## Running

| Command                       | What it does                                                           |
| ----------------------------- | ---------------------------------------------------------------------- |
| `npm test`                    | Run all tests once. The demo store starts automatically on port 3000.  |
| `npm run stress`              | Run each test 100 times without retries and stop at the first failure. |
| `npm run stress -- -g "cart"` | Stress only the tests whose title matches `cart`.                      |
| `npm run check`               | Check formatting (Prettier), lint (ESLint) and types (TypeScript).     |
| `npm run fix`                 | Fix formatting and auto-fixable lint problems.                         |

## How to fix a test

1. Pick a test and add `.only` to it (or use `-g` as above).
2. Reproduce the failure. A broken test fails on the first run; for a flaky one, run
   `npm run stress` until it fails.
3. The trace of a failing run can help, compare what the page showed with what the test
   expected, and when.
4. To test a theory about timing, a temporary `await page.waitForTimeout(1_000)` can help
   show where the problem is. It is not a fix: ESLint rejects it, so remove it again.
5. Fix the cause, then run `npm run stress` again. It should pass all 100 runs.
6. Remove `.only` and run `npm run check`.
