# Change workflow

How every change reaches `dev` and then `main`, for people and for AI coding agents alike. og-lab-be follows the same flow, with its own [`docs/workflow.md`](https://github.com/GiovanySantos/og-lab-be/blob/dev/docs/workflow.md); only the local gate and the repository-specific notes differ.

```
your branch  --pull request-->  dev  --«Deploy main» job-->  main
```

- `dev` is the default branch and the only branch that takes pull requests.
- `main` takes no pull request and no push. It moves only through the «Deploy main» job, which fast-forwards it to `dev`, so `main` is always a copy of a `dev` commit that passed CI.

## 1. Start from `dev`

```sh
git fetch origin dev
git switch -c feature/<topic> origin/dev
```

- Branch from `origin/dev`, never from `main` or from another feature branch.
- Name the branch after its purpose: `feature/<topic>`, `fix/<topic>` or `chore/<topic>`. An agent whose environment assigns a branch name (for example `claude/<name>`) uses that name.
- Keep one concern per branch and per pull request. Split unrelated work into separate branches.
- If the branch name was used before and its pull request already merged, recreate it from `origin/dev` instead of reusing the old history.

## 2. Make the change

- Follow [AGENTS.md](../AGENTS.md) and the documents it points to.
- Change the tests with the code. Do not lower a coverage floor, skip or delete a test, or add a lint or type suppression to get a green run.
- Record a dated decision as a new file in [decisions/](decisions/README.md), `YYYY-MM-DD-<topic>.md`, when the change sets or reverses a product or engineering decision. [decisions.md](decisions.md) keeps the entries up to 2026-12-22 and takes no new ones, so parallel branches no longer meet at its end.

## 3. Run the local gate

```sh
npm run check
```

- It runs everything CI runs: the lint, types, tests with coverage and build of the app and of the live class room, then `test:dist`. It needs network to install the room's dependencies.
- Run it before every push and before opening or updating a pull request. If it fails, fix it and run the whole gate again; do not push a red branch for CI to discover.
- If it cannot run (no network, a missing prerequisite), stop and report it. Never claim a check passed without having seen it pass.

## 4. Commit and push your branch

- Write commit messages in English, in the imperative, saying what changed (`Add the profile page`, not `fixes`).
- Never commit secrets, `.env` files or credentials. Push protection and secret scanning are on, but they are the last line, not the first.
- Push only your own branch:

  ```sh
  git push -u origin feature/<topic>
  ```

- Never push to `dev` or `main`: the rulesets refuse it. Never force-push a branch someone else also works on.

## 5. Open the pull request against `dev`

- Base `dev`, head your branch. A pull request against `main` is wrong: close it and open it again against `dev`.
- Fill in the [pull request template](../.github/PULL_REQUEST_TEMPLATE.md) in English: title, type, description, context and motivation, personal data, AI usage. Disclose the AI models and how they were used; write "unknown" rather than guess a model name.
- The checks that run on the pull request:

  | Check | Required to merge | Notes |
  |---|---|---|
  | «CI passed» | Yes | Passes only when every `ci.yml` job passed: lint, types, tests and coverage of the app and the room, build and dist audit, dependency audit and dependency review |
  | CodeQL | No, but never ignore it | Static security analysis of the TypeScript and of the workflows |

- If a check fails, push a new commit that fixes the cause. Never re-run blindly hoping for green, never push an empty commit and never close and reopen the pull request to restart CI.

## 6. Review and merge

- Merging into `dev` needs a green «CI passed», every conversation resolved and one approval.
- Giovany and Otavio may merge without the approval, never without the pull request or the CI.
- Merging is by squash only; GitHub signs the squash commit and deletes the branch.
- A merge into `dev` deploys beta: once CI passes on that push, `deploy-cloudflare.yml` publishes https://beta.oglab.app.br ([infra.md](infra.md)).
- A person merges. An AI agent never approves or merges a pull request, even when it is able to.
- If `dev` moved and the branch conflicts, merge `origin/dev` into the branch, resolve, run the gate again and push. Do not rebase a branch that is already pushed and shared.

## 7. Release `dev` to `main`

- A person with write access runs **Actions › Deploy main › Run workflow** with the branch `dev` selected.
- The job checks that `dev`'s last commit passed «CI passed» and that `main` is its ancestor, then fast-forwards `main` to it with the deploy key, the only actor `main`'s ruleset lets through.
- An AI agent runs it only when explicitly asked to.
- Moving `main` deploys production: once CI passes on that push, `deploy-cloudflare.yml` publishes https://oglab.app.br ([infra.md](infra.md)).

## 8. Dependabot

- Dependabot opens its pull requests against `dev`, every week, only for releases at least 7 days old, grouped into minor and patch updates.
- They run the same CI and need the same review as any other pull request. Close one when another pull request already includes its update, saying which one.
- The Zoom Meeting SDK and the room's React, Redux and lodash majors are excluded on purpose (see [`.github/dependabot.yml`](../.github/dependabot.yml)).

## 9. Changes that span og-lab-fe and og-lab-be

- **This repository owns the API contracts** (`contracts/`). og-lab-be keeps byte-identical copies, which its tests read.
- A contract change starts here: change `contracts/`, its runtime validator and the mocks (`src/mocks/`) in one pull request.
- og-lab-be then copies the changed files in its own pull request, naming the og-lab-fe commit it copied from. `cmp` between the two copies must stay clean.
- The frontend can build a screen against the mocks (`npm run dev`) while the backend implements the route, so the two pull requests can run in parallel. Merge them close together, and before the next «Deploy main», so `dev` and `main` never pair a frontend with a backend that answers another contract.

## 10. Never, whoever asks

- Push or open a pull request to `main`, or push to `dev`.
- Merge or approve a pull request as an AI agent.
- Skip, disable or weaken a test, a coverage floor, a lint rule or a CI job to get green.
- Use `pull_request_target`, add a secret to `ci.yml`, or unpin an action from its commit SHA.
- Rewrite the history of a branch someone else works on.
- Commit a secret, a key or a `.env` file.

## The protections behind this flow

The rulesets enforce the flow, so a refused push or a blocked merge is the flow working, not an error to route around.

| Ruleset | Branch | What it enforces | Who bypasses it |
|---|---|---|---|
| `dev` | `dev` | Pull request, «CI passed», squash only, linear history, signed commits, resolved conversations, no deletion or force push | Nobody |
| `dev-revisao` | `dev` | One approval | Giovany and Otavio, on pull requests only |
| `main` | `main` | No update, deletion or force push | Only the deploy key of «Deploy main» |
