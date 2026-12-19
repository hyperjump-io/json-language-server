# Contributing

Contributions are welcome and encouraged! If you have a feature/bug/improvement
you want to work on, it's usually best to open an issue to discuss the issue
before starting work.

Contributors are expected to wait for approval on the issue before
submitting a PR. To keep reviews manageable, it's best to work on one PR at a
time.

## Setup

Run `npm install` at the root of the repo and in the `language-server` folder.
If you're working on the VSCode extension, run it in the `vscode` folder too.

## Automated Tests

PRs are expected to include automated tests whenever possible. Run these from
the `language-server` folder.

* `npm run test` - Run all the tests once
* `npm run test -- --watch` - Run all the tests with a continuous test runner
* `npm run test -- path/to/something.test.ts` - Run a specific test suite
* `npm run type-check` - Check the types
* `npm run lint` - Check the code style

## Manual Testing

Make sure to check that any changes work in both VSCode and Neovim before
submitting PRs.
