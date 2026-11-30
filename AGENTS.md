# Frontend development guide

This file applies to developers and agents working in the frontend repository. The user's current request and higher-priority instructions take precedence. More specific AGENTS.md files within the repository may supplement this guide.

## Project and workflow

- Write all project artifacts in English, including code, identifiers, comments, documentation, README files, and user-facing text, unless the user explicitly requests otherwise. Conversation with the user can be in Hungarian.
- The goal is a locally run LEGO inventory and set search application: image-based part search, color, quantity, and storage location management, followed by buildability, missing parts lists, and reservations.
- The frontend uses React, TypeScript, and Vite; the planned backend uses ASP.NET Core and SQLite. The backend API is authoritative for persistent inventory and calculations. Do not invent a final API contract: check the available implementation or contract and disclose assumptions.
- Read the relevant code, configuration, and additional instructions before making changes. Follow existing conventions and limit changes to the task at hand.
- Fast, repetitive manual entry is a primary use case: consider keyboard operation, focus, clear feedback, and error correction.
- Do not add dependencies or architecture out of habit. Choose them to address a concrete need and keep package.json and package-lock.json in sync.

## React

- Use function components and Hooks. Keep rendering pure: do not mutate props or state or perform side effects during render. Follow the Rules of Hooks and call Hooks at the top level of components or custom Hooks; React's `use` is a documented exception.
- Keep state as close as practical to where it is used. Do not store values that can be derived from existing state or props; model loading and other states explicitly.
- Handle user actions in event handlers; use Effects to synchronize with external systems. Handle dependencies and, where necessary, cleanup, cancellation, and stale responses. Do not disable development Strict Mode checks to hide bugs.
- Use stable keys associated with the data for lists. Extract components and Hooks when they separate a meaningful responsibility or reusable logic. Memoize for a justified performance issue or necessary reference stability, not by default.

## TypeScript

- Preserve strong type checking and existing compiler checks; do not weaken them to bypass errors. The behavior of `strict` depends on the installed TypeScript version and configuration.
- Use descriptive domain and API types, and rely on type inference where clear. Discriminated unions are useful for state variants. Files containing JSX must use `.tsx`.
- Avoid `any`, unnecessary type assertions, and unjustified error suppression. TypeScript types do not validate external data at runtime: validate required data at trust boundaries.
- Follow the project's ESM and `verbatimModuleSyntax` settings; use `import type` where needed.

## API, data, and security

- Keep HTTP access and API types separate from presentation, with an approach suited to the project's current size. Handle network and HTTP errors, loading, empty results, and retry where relevant.
- Identify inventory using part and color together; follow the actual backend contract for storage locations and reservations. Adding, removing, and setting stock are distinct operations; do not imply a save succeeded until it is confirmed. Client validation does not replace backend validation.
- Never put secrets, Rebrickable API keys, or credentials in the frontend, Git, or `VITE_` variables: the client bundle is public. External service secrets belong on the backend. Use client-side environment variables only for public configuration.
- Do not render untrusted HTML without validation and appropriate safeguards. Provide a usable fallback for missing or broken images.

## UI and accessibility

- Use semantic HTML and native controls. Associate every form control with a label; make button names and errors understandable. Controls must be keyboard accessible and have a visible focus indicator.
- Make image `alt` text reflect the image's purpose; use empty alt text for decorative images. Do not convey information by color alone. Consider readable contrast and different screen sizes.
- Make it clear whether an inventory operation adds, removes, or sets a quantity. Invalid input must be correctable, and save and error feedback must be accessible.

## Verification and handoff

- Use `npm ci` for reproducible installation from the lockfile and `npm run dev` for development; package.json is the source of available commands.
- After code changes run `npm run test`, `npm run lint`, and `npm run build`; the build also runs `tsc -b` for type checking. Vite's development transformation alone does not replace type checking.
- Use Vitest unit tests for nontrivial frontend logic and React Testing Library component tests for important user workflows and error states. Test observable behavior; mock API responses so these tests need neither a running backend nor real inventory data.
- Backend integration tests cover backend persistence and API behavior; they do not replace frontend component tests. Add full-stack browser tests only when a specific risk warrants them. For UI changes, also verify in a browser where possible, including keyboard and error states.
- Report the checks performed and any limitations. Do not commit, push, or modify user data without authorization.

## References

- [Rules of React](https://react.dev/reference/rules), [managing state](https://react.dev/learn/managing-state), [Effects](https://react.dev/learn/you-might-not-need-an-effect), [React with TypeScript](https://react.dev/learn/typescript)
- [TypeScript strict](https://www.typescriptlang.org/tsconfig/strict.html)
- [Vite environment variables](https://vite.dev/guide/env-and-mode), [Vite features](https://vite.dev/guide/features)
- [W3C: labeling form controls](https://www.w3.org/WAI/tutorials/forms/labels/)
