# PagerLab

**Should you roll back a release just because an alert followed it?** PagerLab is a MERN application for practising on-call decisions. Two simulated checkout incidents both start with an 18.6% server error rate after a release. The right response depends on the evidence.

[Watch the 48-second walkthrough](docs/PagerLab-Demo.mp4) · [View the paired debrief](docs/comparison.png) · [See the mobile layout](docs/mobile.png)

![PagerLab simulator with a deployment marker, error rate, timeline and response controls](docs/simulator.png)

## The problem

An incident report tells a new engineer how an outage ended. It rarely gives them the experience of choosing the next check when the cause is still unknown. A team can use PagerLab to reconstruct that decision using fictionalised observations, then work through it together without touching production.

This independent project was inspired by the on-call and post-incident workflows described in the [Shankh guides](https://www.frigga.cloud/docs/shankh). It uses synthetic data. It has no Frigga integration or access to any production service.

## Quick start

Use **Node.js 24** and npm. From the project root, run these commands.

```sh
npm ci
npm run demo
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The demo builds React and starts Express plus a temporary, real MongoDB process on the loopback interface. The first run downloads a MongoDB binary and needs internet access. Allow time for the download. Stopping the command with Ctrl+C removes the demo database. No cloud account or API key is needed.

### Keep data across restarts

Start MongoDB locally, or provide a MongoDB connection string with a database name in a local `.env` file. The default is `mongodb://127.0.0.1:27017/pagerlab`. For a local container, an example command is below.

```sh
docker run --name pagerlab-db -p 127.0.0.1:27017:27017 -v pagerlab-data:/data/db -d mongo:7
```

Use `npm run dev` for Vite and Express on one port. For the compiled client, run `npm run build` followed by `npm start`. Both modes read `.env` if present. The development server reloads client changes. Restart it after editing server code. See [.env.example](.env.example) for configuration. Never commit a real connection string or credentials.

If binary downloads are blocked, the persistent mode works with an existing MongoDB server. For tests using a preinstalled compatible MongoDB executable, set the shell variable `MONGOMS_SYSTEM_BINARY` to its absolute path. If port 4173 is occupied, set `PORT` in the shell.

## Try it

1. **Investigate.** Start with **Compare release versions**. Inspect another signal if it helps. Each action adds simulated time. You can stop and think without penalty.
2. **Respond.** Select a fix, review it, optionally cite a completed check and explain why. A failed fix costs time and leaves the investigation open.
3. **Review.** After recovery, see the cause, a prevention step, the time target, whether the first fix worked and whether the successful fix cited the designated check. Download the timeline as Markdown.
4. **Compare.** Choose **Try the paired case**. After both runs are resolved, **Compare both cases** shows the error rates by version and the two decisions.
5. **Author.** Use **New drill** to build a two-check, two-fix scenario or load the editable example. The library also includes an image upload outage and Product Search Outage. Refresh to resume a saved run or use **Run history**.

<details>
<summary>Reveal the two checkout solutions and the arithmetic</summary>

Both versions serve half of the requests. Both pairs average to 18.6%.

| Case | Old version | New version | Additional evidence | Effective response |
| --- | ---: | ---: | --- | --- |
| A | 18.4% | 18.8% | Reporting holds 92 of 100 database connections | Pause reporting |
| B | 0.2% | 37.0% | The new release rejects guest checkouts | Roll back the release |

The equal traffic split makes the simple mean correct here. With different traffic shares, compare failures against requests per version and use a weighted aggregate.

![Side-by-side comparison after both incidents are resolved](docs/comparison.png)

</details>

## Architecture

| Layer | Responsibility |
| --- | --- |
| React 19 and Vite | [Simulator](client/src/Simulator.jsx), [authoring](client/src/Author.jsx), [case comparison](client/src/CompareCases.jsx) and [HTTP client](client/src/api.js). The charts use SVG and CSS. |
| Node.js and Express 5 | [Routes](server/app.js) identify a browser workspace, validate JSON with [Zod](server/validation.js) and return structured errors. |
| Simulation engine | [Pure transitions](server/engine.js) validate an action against the saved run, add its cost and reveal only permitted evidence. The server owns timing and outcomes. |
| MongoDB | The [native driver](server/store.js) stores custom drills and runs. Each run embeds the drill at the time it started and a bounded array of actions. The four built-in scenarios live in [drills.js](server/drills.js). |

**Why embed the scenario?** A run stays reproducible when the source drill changes. Actions are bounded to four checks and four fixes, each usable once. Embedding the steps makes one atomic document update enough. The cost is duplicating a small scenario per run.

**What happens in two tabs?** Each step carries the revision last seen by the browser. The server validates it and includes the workspace, run ID and previous revision in the MongoDB write filter. If another tab wins, the stale request receives HTTP 409. Refresh before trying again. The database predicate handles the race even if both reads succeeded.

**What remains hidden?** The opening payload contains labels and costs. A check reveals its own result. Only a completed run receives a debrief. The built-in solutions are visible in this public source repository, so the app is meant for learning.

## API

Use the same browser cookie for an entire run. Send JSON for POST requests. Option indexes start at zero.

| Method and path | Result |
| --- | --- |
| GET `/api/health` | MongoDB ping, with 503 if unavailable |
| GET `/api/workspace` | Safe drill previews and the last 50 run summaries |
| POST `/api/drills` | Create a validated drill, returning 201 |
| POST `/api/runs` | Save the first action and return the run, including its ID and revision |
| GET `/api/runs/:id` | Resume a run or review its completed debrief |
| POST `/api/runs/:id/steps` | Apply one check or fix against the supplied revision |

The following request starts Case A and inspects the database.

```json
{"drillId":"checkout-a","step":{"kind":"check","index":1}}
```

Use the returned ID in the steps URL. This next request cites that check and advances the clock from 45 to 90 seconds.

```json
{"revision":1,"step":{"kind":"fix","index":1,"citation":1,"note":"Reporting holds most connections."}}
```

Errors include malformed JSON (400), unknown or inaccessible resources (404), duplicate or stale actions (409), oversized requests (413), unsupported content types (415) and invalid fields or citations (422).

## Tests and debugging

| Command | Coverage |
| --- | --- |
| `npm test` | Node test runner. Covers the decision engine, paired-case arithmetic, hidden data, invalid inputs, API errors and target boundaries. No database required. |
| `npm run test:mongo` | Starts a temporary MongoDB process. Checks real writes and reads, duplicate titles, isolation, concurrent updates and completed-run locking. |
| `npm run build` | Produces the client bundle in `client/dist`. |
| `npx playwright install chromium` then `npm run test:ui` | Drives the compiled app in Chromium with a separate disposable database. Covers failed recovery, refresh, export, paired comparison and mobile authoring. |

The browser test also accepts `CHROMIUM_PATH` for an installed Chromium executable. The [CI workflow](.github/workflows/ci.yml) runs checks on pushes and pull requests. It needs access to npm, MongoDB binary downloads and Playwright downloads.

## Limits and trade-offs

- All incidents, costs and outcomes are simulated. The chart shows a snapshot ending at the alert. Each drill has one authored recovery and one designated key check. Free-text reasoning is recorded without automatic grading.
- A random HTTP-only cookie separates browser workspaces. The cookie expires after 30 days. Clearing it loses access to that history. MongoDB records remain until the database is removed or an administrator deletes them.
- Use anonymised scenarios only. This version is intended for local evaluation. A public multi-user service would need account authentication, retention controls, request throttling and operational monitoring.
- A new run is saved on its first action. If that first response is lost, check history before repeating the action. Later actions have revision checks. The current editor creates new drills and does not edit past snapshots.

## AI development experience

OpenAI Codex assisted with the initial design, implementation, automated checks and documentation. The project runs without a model or AI provider at runtime.

### Code0 activity log

I used [Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0) in VS Code with Codex as the provider.

1. **Trace a checkout investigation.** Code0 traced a check from React through Express to MongoDB. In my Case A timeline, the database check advanced the clock from 00:30 to 01:15, matching its 45-second cost. The reporting job holding 92 connections is simulated. MongoDB stores the run.
2. **Validate evidence.** Code0 added an [API test](tests/http.test.js) for citing a check the player skipped. I ran npm test and all 11 tests passed. The API returned HTTP 422 and never called the save method.
3. **Add Product Search Outage.** Code0 added the [drill](server/drills.js) and two [engine tests](tests/engine.test.js). I found it in the drill library and reran npm test. All 13 tests passed. Only bypassing recommendations restored search.
4. **Test concurrent updates.** Code0 added a [test](tests/mongo.test.js) for two different actions at the same revision. I ran npm run test:mongo and found that a shared workspace broke the history test. With help from Codex, I isolated the new test in a separate workspace. All five subtests then passed. One action succeeded, the other returned HTTP 409, and only the winning action consumed time.
