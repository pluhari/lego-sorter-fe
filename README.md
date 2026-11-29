# LEGO Sorter frontend

A React, TypeScript, and Vite interface for managing a local LEGO parts inventory.

## Development

Install dependencies with `npm ci`, then start the frontend with `npm run dev`.
Start the backend using its HTTP launch profile:

```sh
dotnet run --project LegoSorter/LegoSorter.API --launch-profile https
```

Run that command from the backend repository. Vite proxies `/api` requests to
`https://localhost:7166`. The development proxy accepts the local ASP.NET Core
development certificate. Restart Vite after changing its configuration. For a production deployment, configure the web server to
route `/api` to the backend; the development proxy does not apply to the build.

The API currently accepts manually entered part numbers and Rebrickable color IDs.
Each addition creates a separate inventory entry, even for the same part and color.
Editing sets the total quantity and location; it does not increment the quantity.
Part numbers and colors cannot be edited through the current API.

Run `npm run lint` and `npm run build` to check changes.
