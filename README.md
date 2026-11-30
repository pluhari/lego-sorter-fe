# LEGO Sorter frontend

A React, TypeScript, and Vite interface for managing a local LEGO parts inventory.

## Development

Install dependencies with `npm ci`, then start the frontend with `npm run dev`.
Start the backend using its HTTPS launch profile:

```sh
dotnet run --project LegoSorter/LegoSorter.API --launch-profile https
```

Run that command from the backend repository. Vite proxies `/api` requests to
`https://localhost:7166`. The development proxy accepts the local ASP.NET Core
development certificate. Restart Vite after changing its configuration. For a production deployment, configure the web server to
route `/api` to the backend; the development proxy does not apply to the build.

The color picker loads the backend color catalog. Use **Refresh catalog** before
adding parts for the first time and to update it later. The displayed timestamp is
the last successful refresh. The picker includes all catalog colors, not just
those known for a particular part. Color swatches are approximations.
Each addition creates a separate inventory entry, even for the same part and color.
Editing sets the total quantity and location; it does not increment the quantity.
Part numbers and colors cannot be edited through the current API.

The frontend loads all inventory pages and filters locally by part number, color
ID, or location. Search terms can be combined, and exact part number matches
appear first. Results remain paginated. Refresh reloads changes made elsewhere.
Part names, part catalog search, and atomic quantity increments are not
available in the current backend API. Images require a backend image catalog import.

Run `npm run test`, `npm run lint`, and `npm run build` to check changes.
The frontend tests use mocked API responses and do not require a running backend.
