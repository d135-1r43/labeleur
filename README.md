# Labeleur

A label designer for Brother QL printers that knows what it is printing. You don't draw text boxes. You choose what the label is (an address, an asset tag, a shelf location, a road case's contents, a food date or a sign), point it at a record, and Labeleur sets it.

```
./mvnw quarkus:dev    # http://localhost:8080 — app, API, database, Keycloak and mail
./mvnw test           # backend tests (PostgreSQL via Dev Services)
cd frontend && npm test   # engine and address tests
```

Dev mode needs Docker running. Quarkus starts PostgreSQL itself, and `compose-devservices.yml` adds Keycloak and Mailpit:

| | |
|---|---|
| App | http://localhost:8080, `dev@labeleur.test` / `labeleur-dev`, or register a new account on the sign-in page |
| Mail (verification, password reset) | http://localhost:8025 |
| Keycloak admin | http://localhost:8180, `admin` / `admin` |

To try the registration allowlist in dev, start with `LABELEUR_REGISTRATION_ALLOWLIST=@example.com ./mvnw quarkus:dev`.

## Layout

```
pom.xml                    Quarkus (REST, Hibernate ORM with Panache, Flyway, Quinoa)
src/main/java/…            backend: account, brand, records, settings, printing, seed
src/main/resources/
  application.properties
  db/migration/            Flyway schema
  seed/                    sample organisation: contacts, inventory, printers …
keycloak/                  Keycloak image: realm, login theme, email allowlist provider
deploy/                    production compose file and .env.example
frontend/                  React app (Vite, TypeScript)
  src/engine/              typography, barcodes, rendering
  src/kinds/               the label types
```

## What each label knows

| Label | Records | Semantics |
|---|---|---|
| **Address** | Contacts | Line order, postcode format and casing for 20 countries (DIN 5008, Royal Mail, USPS, La Poste, PostNL, Canada Post …). Adds the destination country line in the sender's language; writes the return-address country in English. Parses pasted address blocks. Splits long company names over two lines when that lets the address be set larger. |
| **Asset tag** | Inventory | Your logo and the ownership line. QR code that opens the record in the inventory system (its link) or in Labeleur, chosen per label; or a Data Matrix with the tag. Tag prefix set one weight lighter. Text aligned to the code's top and bottom edges; mid-size labels (62 × 45 mm) keep the name and details beside a smaller code; on 12 and 24 mm tape the code, name over details, and the tag stand side by side at full height. Free attributes per asset (size, colour …): keys are suggested from those already in use, and each key can be put on the label. |
| **Storage location** | Locations | Aisle, rack and shelf as large figures with captions, a knocked-out direction arrow, and Code 128 only where it will scan. |
| **Case contents** | Cases | For road cases and boxes that travel: the case's name in condensed capitals, then what is in it, set in as many columns as gives the largest type. Your logo (reduced to printer dots), your name and address as the owner, and a QR code that opens the case in Labeleur. A side panel on landscape labels, a band on portrait ones; suggests a cut length on continuous tape. |
| **Food date** | Recipes | Computes use-by from shelf life and preparation time (follows the clock), shows the weekday as the main signal, declares EU allergens, and prints the use-by block in red on DK-22251. |
| **Sign** | Signs | Free text with optimal line breaks and hyphenation; suggests a cut length on continuous tape. |

## Typography

The engine in `src/engine` works in printer dots, not CSS pixels.

- **Fitting** (`text.ts`): size is found by binary search in quarter points. Candidates with fewer lines and no hyphens are scored against larger ones, so "Vorsicht, zerbrechlich" goes on two clean lines instead of three with a hyphen.
- **Line breaking**: a compact Knuth–Plass: minimum squared slack, penalties for hyphens, stacked hyphens and stranded last words. Balanced mode for headings. German and English hyphenation patterns, with three letters kept on each side of a break.
- **Ink alignment**: side bearings are removed at the aligned edge, and opening quotes hang into the margin.
- **Optical tracking**: small sizes are opened up and display sizes tightened. All-caps settings get per-system tracking.
- **Vertical metrics**: blocks are measured from cap height to baseline, not from the em box. Baselines snap to the dot grid.
- **Typesetting** (`typeset.ts`): „German“ and “English” quotes, apostrophes, primes for inches (14″), en dashes for ranges (2–7 °C), × for dimensions, and non-breaking spaces between figures and units and inside abbreviations (z. B.). Identifiers are never touched.
- **Type systems** (`fonts.ts`): three curated pairings (Plex, Atkinson Hyperlegible, Source Serif/Sans), each with a tested minimum size for thermal paper.

## Print fidelity

- **Media** (`media.ts`): DK rolls and 12 and 24 mm P-touch tape with Brother's printable dot counts, each on its printer's dot grid (300 or 180 dpi). The stage shows the physical label on its liner, with the unprintable margin hatched.
- **Barcodes** (`barcode.ts`): modules are always a whole number of dots. Quiet zones and module size are checked against the symbology.
- **Print dots view and loupe** (`render.ts`, `Stage.tsx`): the 1-bit 300 dpi raster the head will burn, including red on two-colour tape. The loupe shows the dots under the pointer and the font, size, cap height and tracking of the text there.
- **Preflight**: undersized type, cut lines, unreadable codes, the wrong roll in the selected printer, postcode formats, expired dates. Most findings come with a one-click fix.

## Command line (PT-E560BT)

`cli/label` prints a Labeleur record, text, an image or a PDF page straight to a Brother PT-E560BT over Bluetooth. It needs macOS, the printer paired in System Settings, Pillow for `/usr/bin/python3`, and Node 24 for records.

```sh
(cd cli && swiftc -O -o label-bt label-bt.swift)    # once: the Bluetooth and PDF helper
(cd frontend && npm ci && npm run build:cli)        # once, and after engine changes: the label engine for Node
cli/label --login https://labeleur.example          # once: keep an API key in the macOS keychain

cli/label --preview out.png --width 24 https://labeleur.example/r/inventory/i1   # look first, without the printer
cli/label https://labeleur.example/r/inventory/i1                                # print on the loaded tape
cli/label "Text"
cli/label --status
```

Records are set by the same engine as in the browser (`frontend/src/cli`), at the head's own 180 dpi, on 12 mm (TZe-231) and 24 mm (TZe-251) tape. The CLI uses each label type's default settings, not the ones chosen in the browser; `--length MM` and `--option symbology=datamatrix` change them. A label with errors, such as a code too fine to scan, is not printed unless you add `--force`. The key goes only to the address it was stored for, over https (or to localhost).

The tape's blank lead is only half cut, so it stays on as a peeling aid; `--full-cut` cuts it off. A failed connection is tried once more, but never after print data was sent.

## Accounts

Signed out, `/` is a one-page introduction with sample labels set by the real engine, and links to `/login` and `/register`. Those two paths, the API and record links (`/r/…`) need a session, so opening them signed out goes to Keycloak; `/register` opens its registration form directly (`prompt=create`, added by `RegistrationRedirect`). Back from Keycloak, the app replaces the path with `/`.

Keycloak signs people in (OIDC code flow with PKCE; the app holds the session). Every user has their own records, settings, brand identities and print jobs, keyed by their OIDC subject. A new user starts with the sample organisation's data, with a sample band as a second brand identity on the road cases, and can restore it per entity later.

**Organisations.** Records, settings, brand identities, presets and print jobs are keyed by an account, not a person. Someone who registers works alone on their own account (keyed by their OIDC subject). Inviting someone (Preferences → People) turns that account into an organisation: everyone in it works on the same data and, for now, may do everything, including inviting and removing others. The founder (whose account it was) stays in. A `membership` row maps a member to the founder's subject; `CurrentUser.ownerId()` resolves it, so the rest of the backend is unaware.

- **Invitations** go out by email (`quarkus-mailer`, the same SMTP settings as Keycloak; Mailpit in dev) and can also be copied as a link. They last 14 days; inviting the same address again sends a fresh link.
- **Joining**: signed out, `/invite/{token}` opens Keycloak's registration form. Only the invited address can accept, and only from an account that has no data of its own yet. The invite page never sets one up, so the invitee doesn't get one just by looking. Existing accounts can't join for now.
- **Allowlist**: the link carries `k`, an HMAC of the invited address keyed with the `labeleur` client secret. The app passes it on to Keycloak as `labeleur_invite`, and the allowlist step lets exactly that address register.

- **Self-registration** asks for email and name. Keycloak sends a verification link, and the password is chosen after the address is confirmed.
- **Forgotten passwords** are reset by email.
- **Allowlist**: `LABELEUR_REGISTRATION_ALLOWLIST` on Keycloak limits who may register, as full addresses or whole domains (`anna@example.com, @example.org`). Empty or unset lets everyone with a verified email register. A small Keycloak provider (`keycloak/extension`) checks it in the registration form, so changing it needs only a Keycloak restart.
- **Theme**: `keycloak/themes/labeleur` restyles Keycloak's base templates with the app's type and colours, in English and German.

## Legal pages

`/impressum` and `/datenschutz` show the legal notice and privacy policy of labeleur.com, in German and English, signed in or not. The texts are in `frontend/src/legal.ts`. They name its operator, so they and the links to them only appear on labeleur.com and localhost. **If you run your own public Labeleur, you need your own:** change the texts and the host names there and in the login theme's `footer.ftl`. Keep the privacy policy in step with what the app stores.

## Records and leading systems

Labeleur keeps its own database of the records it prints: contacts, inventory, locations, cases, recipes and signs, one PostgreSQL table each. Everything is edited in Labeleur, but the organisation's CRM, inventory or ERP stays the source of truth: every record carries a `uri` to its original there. The record panel shows the link, opens it, and offers to link by asset tag or bin code when the leading system addresses records that way. Asset QR codes encode that link, or a link back to Labeleur: `/r/{collection}/{id}` opens that record after sign-in.

In **Preferences** (cog, top right) the brand identities card holds who your labels print as. Each label type is a card with a live preview. It can be switched off, which removes it from the sidebar, and given a leading system: a name and the base URL its records live under.

**Brand identities.** An account has any number of them, for example yourself, your company and your band, each with a name, return address and logo. Every record is assigned one (`brandId`), chosen in the label panel under **Brand identity**, for one label or the whole batch; a batch can mix them. Address labels print it as the return address, asset tags as the ownership line and logo, case labels as the owner and logo; the other types keep the assignment but print none of it. The list on the left can be filtered by identity; a record added while it is gets that identity. One identity is the default: other new records get it, and so do the records of an identity you remove. It also names the organisation in invitations.

On continuous tape, the **Label** panel keeps presets: a cut length and the direction the text runs, set again in one click. They are saved with your account and offered on every label type.

On a fresh database the sample organisation is seeded from `src/main/resources/seed` (`labeleur.seed-on-start`).

## Backend

Quarkus with Hibernate ORM and Panache in the repository pattern: one `PanacheRepositoryBase` per entity, services own the transactions, resources stay thin. The schema is managed by Flyway.

| Endpoint | |
|---|---|
| `GET /api/records/{collection}` | `contacts`, `inventory`, `locations`, `recipes`, `signs`, `boxes` |
| `PUT /api/records/{collection}/{id}` | create or replace; ids are chosen by the client |
| `DELETE /api/records/{collection}/{id}` | removes Labeleur's copy only |
| `POST /api/records/{collection}/reset` | restore the samples |
| `GET`, `PUT /api/settings/entities[/{id}]` | on/off and leading system per entity |
| `GET`, `POST /api/settings/tape-presets`, `DELETE …/{id}` | cut length (25–300 mm) and direction presets for continuous tape; keeping one twice returns the first |
| `GET`, `POST /api/settings/api-keys`, `DELETE …/{id}` | the signed-in person's API keys; a new key is shown once, in the answer that makes it. Only a browser session manages keys |
| `GET /api/me` | the signed-in user; sets up their sample data on first call. Signed out: 499 to `fetch()`, which shows the landing page |
| `GET /api/brands`, `PUT`, `DELETE /api/brands/{id}` | brand identities: name and address; ids are chosen by the client. Deleting one hands its records to the default, which can't be deleted |
| `PUT /api/brands/{id}/default` | the brand identity new records get |
| `GET`, `PUT`, `DELETE /api/brands/{id}/logo` | its logo on case labels and asset tags: PNG, JPEG, GIF, WebP or SVG, up to 2 MB |
| `GET /api/printers` | printers and their loaded roll (simulated) |
| `POST /api/print-jobs` | multipart: `job` (JSON) and one `page` PNG per label |
| `GET /api/print-jobs`, `GET /api/print-jobs/{id}/pdf` | recent jobs and their PDFs |

OpenAPI at `/q/openapi`, Swagger UI at `/q/swagger-ui` in dev mode.

## MCP server

`/mcp` is an [MCP](https://modelcontextprotocol.io) server (Streamable HTTP), so an assistant like Claude Code can work with your records: “make a sign: Kitchen, staff only”. Its tools act as the signed-in user, on the same records as the app:

| Tool | |
|---|---|
| `list_collections` | the label types and the fields their records take |
| `list_records` | a collection's records, optionally only those containing some text |
| `get_record` | one record and its `/r/…` link |
| `save_record` | create a record, or change some of its fields; returns the record and the link that opens it on its label, ready to print |
| `delete_record` | remove Labeleur's copy |
| `list_brands` | the brand identities; a record's `brandId` assigns one |

Labels are set and rasterized in the browser, so printing stays in the app: open the link.

**Sign-in.** `/mcp` has its own OIDC tenant that takes bearer access tokens, not the session cookie. A request without one gets a `401` whose `WWW-Authenticate` header points at `/.well-known/oauth-protected-resource/mcp` (RFC 9728), which names the Keycloak realm. The client then signs the user in through the browser with the public client `labeleur-mcp` (code flow with PKCE, redirect `http://localhost:33418/callback`). Only tokens issued for that client (audience `labeleur-mcp`) are accepted.

```sh
claude mcp add --transport http --client-id labeleur-mcp --callback-port 33418 labeleur http://localhost:8080/mcp
```

Then `/mcp` in Claude Code → `labeleur` → Authenticate. For a deployment, use its URL. The realm export creates `labeleur-mcp` only when Keycloak imports the realm for the first time; on an existing realm, add the client by hand as in `keycloak/realm/labeleur-realm.json` (public, standard flow, PKCE S256, those redirect URIs, and an audience mapper adding `labeleur-mcp` to the access token).

**API keys.** Services and scripts sign in with a personal key instead: **Preferences → API keys → Make key**, then send it as `Authorization: Bearer lbl_…` to `/api` or `/mcp`. A request with a key acts as the person who made it, on their (or their organisation's) records. Only the key's SHA-256 is stored; revoking it takes effect on the next request. `ApiKeyAuthentication` handles `lbl_` bearer tokens ahead of OIDC and leaves everything else to it, so a wrong key gets a plain `401`, never a redirect to Keycloak. The oc2 example module `tools/labeleur-bridge` uses one.

Guides: [Quarkus MCP Server](https://docs.quarkiverse.io/quarkus-mcp-server/dev/), [OIDC bearer tokens](https://quarkus.io/guides/security-oidc-bearer-token-authentication), [OIDC multi-tenancy](https://quarkus.io/guides/security-openid-connect-multitenancy).

## Printing

Until printers are driven directly, a print job becomes a PDF with one page per label at the label's physical size. Print it through the Brother driver at 100 %; the PDF switches print scaling off. The print bar offers two ways to make it, so the two can be compared on a real printer:

- **Exact dots** (default): the server places the 1-bit 300 dpi raster over the printable area, the dots exactly as the preview shows them. Two-colour labels keep their red.
- **Vector**: the browser writes the PDF (`frontend/src/engine/pdf.ts`, pdf-lib). Text becomes glyph outlines from the bundled fonts, with kerning and tracking as on screen; rules and boxes keep their dot-grid positions. Barcodes stay images with one pixel per printer dot, because a module that lands between dots prints at the wrong width. The driver rasterizes, which on QL-8xx models can mean 300 × 600 dpi. Set the driver's halftone to binary, not dither.

Java formatting follows [pruefstein](https://github.com/explore-de/pruefstein): the Eclipse profile in `formatter/java.xml` and import order are checked at `validate`; `./mvnw formatter:format impsort:sort` fixes them.

Guides: [Quinoa](https://docs.quarkiverse.io/quarkus-quinoa/dev/), [Hibernate ORM with Panache](https://quarkus.io/guides/hibernate-orm-panache), [Flyway](https://quarkus.io/guides/flyway), [Dev Services for databases](https://quarkus.io/guides/databases-dev-services), [REST](https://quarkus.io/guides/rest).

## Build and release

GitHub Actions (`.github/workflows/ci.yml`) tests the frontend and the backend, builds the JVM image, and starts it against PostgreSQL to check that it serves records, the UI and a print job's PDF.

- A push to `main` publishes `ghcr.io/<owner>/labeleur:latest`. Nothing is deployed.
- `./mvnw release:prepare -B` sets the release version, tags `vX.Y.Z`, moves on to the next snapshot and pushes. The tag publishes the images as `X.Y.Z`, `X.Y` and `X`, creates the GitHub release with the commits since the previous one as notes, and tells Coolify to deploy it (secrets `COOLIFY_WEBHOOK_URL` and `COOLIFY_TOKEN`). `release:perform` only verifies the tag; nothing goes to a Maven repository.
- Production runs in Coolify with the `latest` images, which a release also updates. A push to `main` publishes `latest` as well, so a manual redeploy in Coolify picks up unreleased changes.

Each build publishes two images, `labeleur` and `labeleur-keycloak`, and the smoke test starts both with `deploy/docker-compose.yml` and signs in. To run Labeleur yourself, copy `deploy/.env.example` to `deploy/.env`, set the public URLs, secrets and SMTP server, and run `docker compose up -d` in `deploy/`.

The stack in `deploy/` runs PostgreSQL 18, which keeps its data in `/var/lib/postgresql/18/docker` inside the `db` volume. A database from an older stack (PostgreSQL 17, volume mounted at `/var/lib/postgresql/data`) is not upgraded in place: dump it before switching, then restore it into the new stack.

```sh
docker compose exec db pg_dumpall -U labeleur --clean --if-exists > labeleur.sql   # old stack
docker compose down -v && docker compose up -d db                                  # new stack, empty volume
docker compose exec -T db psql -U labeleur -d postgres < labeleur.sql
docker compose up -d
```

Dependabot opens one pull request per ecosystem and week (Maven, npm, GitHub Actions, Docker, Compose), with every update in it.

## Licence

MIT, see [LICENSE](LICENSE). Bundled fonts are under the SIL Open Font License via Fontsource.
