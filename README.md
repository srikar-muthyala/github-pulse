# GitHub Pulse

**Live Demo:** [github-pulse.muthyala-srikar20.workers.dev](https://github-pulse.muthyala-srikar20.workers.dev/)

A free React + Vite web app that showcases **Trending Today**, **This Week**, **This Month**, and **All-Time Top Starred** GitHub repositories with instant language filters, topic filtering, dark/light themes, and live GitHub Search API fallback.

## How It Stays 100% Free
- **Frontend:** Static React + Vite app (`npm run build` outputs to `dist/`).
- **Daily Updates:** `.github/workflows/daily-update.yml` runs once per day on GitHub Actions (free for public repos), executes `npm run fetch-data`, and commits fresh data to `public/data/repos.json`.
- **Zero Backend Cost:** Visitors read the cached static JSON instantaneously without hitting GitHub API rate limits, with an optional **Search GitHub Live** button for querying all of GitHub on demand.

## Local Development

```bash
npm install
npm run fetch-data   # refreshes public/data/repos.json
npm run dev          # starts local dev server
```

## Deploy for Free with a Clean URL

1. Push this folder to a **public GitHub repository** (so GitHub Actions runs daily for free).
2. Connect that repository to any of these free hosts:
   - **Cloudflare Pages** (`https://<your-app>.pages.dev`):
     - Build command: `npm run build`
     - Output directory: `dist`
   - **Vercel (Hobby)** (`https://<your-app>.vercel.app`):
     - Framework preset: Vite (`npm run build`, output `dist`)
   - **GitHub Pages** (`https://<username>.github.io/<repo-name>`):
     - Works out of the box (`vite.config.js` already uses `base: './'`).

Whenever the daily GitHub Action commits updated repo data, Cloudflare Pages / Vercel automatically redeploys in seconds.
