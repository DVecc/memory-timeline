# Memory timeline (MERN)

Private learning project: curated memory timeline API first, React client later.

## API (`server/`)

```bash
cd server
npm install
npm run dev
```

Then open [http://localhost:4000/health](http://localhost:4000/health) — you should see `{"ok":true}`.

## GitHub (private)

If the repo was not created automatically from your machine, create an empty **private** repo on GitHub, then:

```bash
cd memory-timeline
git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
git branch -M main
git push -u origin main
```

Or with [GitHub CLI](https://cli.github.com/) after `gh auth login`:

```bash
gh repo create memory-timeline --private --source=. --remote=origin --push
```

Use a different repo name if `memory-timeline` is already taken on your account.
