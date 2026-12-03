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

## Camera entry

Open **Camera entry**, then choose **Start camera** and allow camera access.
Use **Capture**, or focus the camera panel and press Space. Review the ranked
results, correct the part and color if necessary, select an inventory destination,
and approve the quantity to add. An optional second view sends both images in one
recognition request. The camera requires localhost or HTTPS.

For automatic capture, clear the mat and choose **Calibrate empty mat**. Place one
part in view and keep it still. After completing or discarding a result, remove the
part so the empty mat can be detected before the next capture. Lighting or camera
motion can affect this simple visual detection; every inventory update still requires
approval. If a save result is uncertain, use **Retry same operation** to retain its
operation ID and avoid a duplicate receipt.

Camera entry requires backend support for `POST /api/recognitions` and
`POST /api/inventory/receipts`. The frontend tests mock these endpoints and camera
access; test camera permissions and capture separately with a physical camera.

Run `npm run test`, `npm run lint`, and `npm run build` to check changes.
The frontend tests use mocked API responses and do not require a running backend.
