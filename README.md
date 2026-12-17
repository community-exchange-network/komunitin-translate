# Komunitin Translate

The [translation desk](https://translate.komunitin.org) edits the interface of [Komunitin](https://github.com/community-exchange-network/komunitin). The left pane contains the translation queue. The right pane runs a separate build of the actual Quasar app with an in-memory router and sample data. It has no connection to real community accounts.

## Translating

1. Choose a target language next to English. Add a language by code if needed. The US English catalog is the source. The desk controls are in English.
2. Sign in with GitHub to load the shared language files. You can try the editor and save drafts locally without signing in. The signed-out view starts from the last local snapshot or the bundled translations.
3. Choose **All files** or focus on Index, Admin, Contributions, CES · Index or CES · Admin. Use **Filter** to work through untranslated, flagged, AI-generated or unreviewed items.
4. Type to update the live preview. Missing or syntactically invalid translations fall back to the English source. Pick a different screen below the preview, interact with the app, switch device sizes or Alt-click recognized text to edit it. The source link shows matching files and lines on GitHub.
5. **AI suggestions** requests three alternatives. Duplicates and invalid suggestions are removed. **AI translate** fills empty strings in the selected file or all files, regardless of search or review filters. Each batch of up to 20 is saved locally. Stop at any time and run again to fill remaining blanks. Review AI drafts before publishing.
6. **Create PR** or **Update PR** opens a file-by-file comparison. Check the changes and confirm to share them. If a teammate changed a string you edited, compare both versions and decide which to keep. A maintainer still reviews and merges the PR.

Typed edits, review marks, flags, and AI draft labels are saved per language in this browser profile. These survive reloads and sign-out. Only published translations are shared between users or devices. The footer menu exports translated JSON files as a ZIP with paths relative to `app/src/i18n/`. Use it for backups, especially before clearing site data.

| Action | Shortcut |
| --- | --- |
| Focus search | Ctrl or Cmd + K, or / |
| Open first search result | Enter |
| Previous or next string | Alt + ↑ or ↓ |
| Review and advance | Ctrl or Cmd + Enter |
| Flag for review | Alt + F |
| Get AI suggestions | Alt + S |
| Previous or next screen | Alt + ← or → |
| Pick text | Alt + click inside preview |
| Show shortcuts | ? |

## How it works

- The English source, the bundled Catalan, Spanish, Italian and French snapshots, and the two terminology guides are generated from the pinned Komunitin revision in `scripts/preview.mjs`. Select an additional target using a lowercase language code such as `de`, `pt-br` or `zh-hant`.
- Screen discovery combines a route and component dependency graph, source references including selected dynamic keys, and Playwright observations in both flavors. The picker distinguishes observed screens from possible contexts. The preview automatically opens a selection of menus, dialogs, status variants and other conditional states. Some states require user interaction, data or device features. Unused keys and strings computed dynamically may have no route. Exact text matches can be ambiguous if several keys translate to the same words. Hardware access, checkout and outbound navigation are restricted.
- Checks cover Vue message syntax, repeated placeholders, plural forms and HTML tags. These errors block publishing. The project glossaries, terms used elsewhere, CES differences and duplicate English text drive advisory warnings. Grammatical inflection, context and terminology in newly added languages require human judgment.
- A signed-in session reads the open same-repository translation PR for the current locale, then falls back to the repository default branch (currently `master`) when there is no such PR. Missing translations start empty. The PR convention is `translate/<locale>/<first-commit-prefix>`. A separate PR created with an unrelated branch name is outside this convention. Visible, idle tabs check GitHub every two minutes. The account menu offers an immediate refresh.
- The Worker serializes writes in one Durable Object per language. It re-reads the branch, compares the original, local and shared values per key, preserves unrelated content, creates a single commit and either opens a draft or fast-forwards its branch. The app writes only the five recognized translation JSON paths. New locale loaders and any additional feature registration in Komunitin must be added by a maintainer before release.
- Any signed-in GitHub user can contribute to shared drafts. The GitHub App has contents and pull-request write access on the selected Komunitin repository. Contributors' GitHub logins are credited in commit messages. There is no merge action. User OAuth tokens are used to read the profile and discarded. A signed HttpOnly cookie lasts seven days.
- OpenAI requests run on the Worker. They send selected English strings, relevant target examples and the terminology guides with response storage disabled. Avoid adding sensitive information. Daily usage limits are enforced per user and globally in the Worker. Model selection and installation ID are set in `wrangler.jsonc`.

See the [screen coverage report](SCREEN-COVERAGE.md) for a breakdown by file and the list of unmatched keys.

## Development and verification

Use Node 24, npm, Git, pnpm (the upstream package pins pnpm 10.26.1), and Google Chrome.

```sh
npm ci
npm run build
npm test
```

The first build fetches the pinned public upstream into the disposable, ignored `.upstream/` folder, installs its dependencies and builds both previews. The generated editor catalog is checked in. Tests use Playwright and start a local Worker on port 8787 if one is not already running. Tests simulate GitHub writes and AI responses. To run the same checks against the deployed client, use `APP_URL=https://translate.komunitin.org npm test`.

Run `npm run worker` to serve the built app and API. For hot reload, run `npm run dev` in another terminal. Keep development servers on loopback. Local editing and automated tests work without credentials. A separate development GitHub App and registered callback are needed for interactive OAuth outside the live origin.

### Updating the upstream preview

1. Change the SHA in `scripts/preview.mjs` to a reviewed revision. Move the old disposable `.upstream/` out of the way. Check preview patches against the new source.
2. Run `npm run preview`, `npm run catalog` and `npm run build` in order.
3. Start `npm run worker`. From another terminal run `npm run scan` to regenerate the two observed screen indexes. Review the scan logs and unmatched keys.
4. Run `npm run coverage`, `npm run build` and `npm test` again. Check in the generated files under `src/` with the changes to the build scripts.

The keyboard help links to `/preview-source.zip`, which contains the modified Komunitin sources, build instructions, AGPL license and font licenses. Sample photos in `public/sample/` come from Unsplash. Their filenames contain the original image IDs.

## Deployment

The Cloudflare Worker serves `dist/`, routes `/api/*` to the server code, and uses the SQLite-backed `Room` Durable Object. Its custom domain is configured in `wrangler.jsonc`.

The [production GitHub App](https://github.com/apps/komunitin-translate) is public so translators outside the organization can sign in. Translators can use **Sign in with GitHub** directly on the translation desk without installing the app on their own accounts. The callback is `https://translate.komunitin.org/api/callback`. The one-time manifest helper in `scripts/register.mjs` is for initial provisioning only. Keep the organization's installation restricted to `community-exchange-network/komunitin`. The Worker uses that specific installation ID.

Required Worker secrets are `GH_CLIENT_ID`, `GH_SECRET`, `GH_KEY` (base64 PKCS#8 DER), `SESSION_KEY` (a random signing secret), and `OPENAI_API_KEY`. For initial setup or rotation use Wrangler's secret commands. Keep local secrets in the ignored `.dev.vars` file with owner-only permissions. Never put secrets in Vite environment variables, public assets or the preview clone.

With the correct Cloudflare account authorized and secrets provisioned, run `npm run deploy`. Verify the live site and run the deployed browser tests. Retain the previous Worker version for rollback.

## License and credits

Komunitin Translate is licensed under the [GNU Affero General Public License, version 3](LICENSE).

The translations, language guides and preview are based on [Komunitin](https://github.com/community-exchange-network/komunitin/tree/aac59817c9b0b13c816a0864660cf1953a51a60e), copyright the Komunitin contributors, under the same license. On 17 December 2026, the Komunitin Translate contributors reorganized the translation data and guides for the editor and adapted the preview to use sample data, in-memory navigation and live translation updates. See [the catalog generator](scripts/catalog.mjs) and [the preview build](scripts/preview.mjs) for the changes.

The sample photographs in `public/sample/` are covered separately by the [Unsplash License](https://unsplash.com/license).
