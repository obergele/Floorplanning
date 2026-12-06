# Floorplanning

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

A floor planning tool for mapping out room layouts, walls, doors, and furniture
from a blueprint.

> **Status:** milestone 3 of 3. You can upload a scan, set its scale, and trace
> walls, doors, and windows. On top of that you can lay out plans: mark walls and
> openings for demolition, draw rooms, group them into apartments with live floor
> areas, and furnish them from a library of real-size furniture. Plans can be
> compared side by side and exported as PNG images or PDFs with an apartment
> legend, scale bar, and north arrow. Floorplanning is a working title.

## Goals

- **Start from a blueprint.** Import a scanned or exported floor plan and use it
  as a backdrop to trace over.
- **Set the real-world scale.** Calibrate the drawing against a known
  measurement so everything is to scale.
- **Draw the structure.** Trace walls, doors, and windows as editable shapes.
- **Furnish rooms.** Place, move, and rotate furniture to try out layouts.
- **Measure and export.** Read off room sizes and export the plan.

## Privacy

Floorplanning runs entirely in your browser. Plans are saved in the browser's
own storage and in `.floorplan` files you save yourself. The app never uploads
your plans, uses no analytics, and its security policy blocks connections to
any other server.

## Development

Requirements: Node.js 22 and npm.

```bash
npm ci
npm run dev          # start the app at http://localhost:5173
npm test             # unit and component tests
npm run typecheck
npm run lint
npm run format       # format all files with Prettier
```

End-to-end tests run against the production build in Chromium, Firefox, and
WebKit:

```bash
npx playwright install
npm run test:e2e
```

Test fixtures are synthetic. Regenerate them with `npm run fixtures`; never
commit real floor plans.

The app is deployed on Vercel. `vercel.json` holds its security headers.

## Contributing

Contributions, ideas, and bug reports are welcome. See
[CONTRIBUTING.md](CONTRIBUTING.md) for how to get involved, and please follow
the [Code of Conduct](CODE_OF_CONDUCT.md).

To report a security issue, see [SECURITY.md](SECURITY.md). Please don't file
security issues publicly.

## License

Released under the [MIT License](LICENSE).
