# Labeleur: project instructions

Quarkus backend, React frontend in `frontend/` (served through Quinoa). README.md covers the layout, features and release process.

## Quarkus

- Before hand-coding a backend capability, check whether a Quarkus extension provides it (`quarkus_searchDocs`). If several fit, recommend one and let the user choose before adding it.
- Before working with an extension, load its patterns with `quarkus_skills`.
- Use `quarkus_searchDocs` for Quarkus documentation rather than Context7 or web search: it matches the project's version.
- After changing dependencies in `pom.xml`, fully stop and start the app. A hot reload doesn't pick them up.
- NEVER run `mvn clean` while dev mode is running: it deletes `target/test-classes` and breaks the test runner.

## Checks

- Backend: `./mvnw test` (needs Docker). Frontend, in `frontend/`: `npm test` and `npm run typecheck`.
- The build fails on unformatted Java. Fix it with `./mvnw formatter:format impsort:sort`.
- The Dev MCP tools (`quarkus_callTool`, `quarkus_searchTools`) got HTTP 302 here, probably because `/q/*` requires sign-in. Use the commands above, and `quarkus_logs` for errors.

## Always

- Write tests for every feature.
- Keep README.md updated: features, endpoints and Quarkus guide links.
