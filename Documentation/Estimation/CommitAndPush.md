# Commit & Push

**Commit & Push** is the Source Control action in Cursor. It saves the current changes as one commit on `master`, then sends that commit to GitHub. It does not open a pull request.

This project’s `master` tracks `origin/master` at `https://github.com/Softchariot/Estimate_Project.git`.

## What the button does

1. It takes the message in the Source Control box as the commit message.
2. It commits the staged files. If nothing is staged and smart commit is on, Cursor stages every change in the repo and commits those.
3. It runs a push of `master` to `origin`. GitHub then has the same commit as this machine.

**Commit & Sync** does the same commit, then pulls remote commits before pushing, so a push is less likely to be rejected when GitHub is ahead.

A push is rejected when GitHub has commits that are not on this machine yet. Pull or Sync first, then push again. The button does not force-push.

## What would go up right now

These files are still only on this machine:

- `backend/logicDocumentation.js`
- `frontend/pages/home.js`
- `frontend/pages/index.js`
- `frontend/pages/signup.js`
- `Documentation/Estimation/Architecture.md` (new)

A Commit & Push with smart commit on would include all of them. Stage only the files you want if the commit should be smaller.
