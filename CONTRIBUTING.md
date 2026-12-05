# Contributing to Floorplanning

Thanks for your interest in helping out! The project is at an early stage, so
the codebase, tooling, and conventions are still taking shape. This guide will
grow as they settle.

## Ways to contribute

- **Report a bug.** Open an issue using the bug report template. Include steps
  to reproduce, what you expected, and what happened.
- **Suggest a feature.** Open an issue using the feature request template.
  Describe the problem you're trying to solve, not just the solution.
- **Send a pull request.** For anything beyond a small fix, please open an issue
  first so we can agree on the approach before you put time into it.

## Pull request workflow

1. Fork the repository and create a branch from `main`
   (for example `fix/door-snapping` or `feat/pdf-import`).
2. Make your change. Keep each pull request focused on one thing.
3. Add or update tests and documentation where it makes sense.
4. Make sure everything passes: `npm run format`, `npm run lint`,
   `npm run typecheck`, `npm test`, and `npm run test:e2e`.
5. Open a pull request against `main` and fill in the template.

## Commit messages

Write commit messages in the imperative mood ("Add wall snapping", not
"Added wall snapping"), with a short summary line of about 72 characters or
fewer. Add a body if the change needs explanation.

## Sample blueprints

Please don't commit real floor plans of private homes. Use synthetic or
publicly licensed plans for test fixtures and examples. The `/local/` folder is
git-ignored for keeping personal blueprints on your machine.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). By
participating, you agree to uphold it.

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](LICENSE).
