# Algorithmic Trader Simulation

**FINA 4983 — Market Microstructure**

A web-based replacement for Craig Holden's Excel-based Algorithmic Trader Simulation. Students create algorithmic trading strategies, generate problem sets, run batch simulations, analyze results, and compete in live classroom competitions.

## Quick Deploy to Vercel

### Option A: GitHub + Vercel (Recommended)

1. **Push to GitHub:**
   ```bash
   cd algo-trader
   git init
   git add .
   git commit -m "Initial commit"
   gh repo create algorithmic-trader --public --push
   ```

2. **Deploy on Vercel:**
   - Go to [vercel.com/new](https://vercel.com/new)
   - Import your GitHub repo
   - Vercel auto-detects Vite — click Deploy
   - Your app is live at `https://algorithmic-trader-xxx.vercel.app`

### Option B: Vercel CLI

```bash
cd algo-trader
npm install
npx vercel
```

Follow the prompts. Done.

## Local Development

```bash
cd algo-trader
npm install
npm run dev
```

Opens at `http://localhost:5173`

## Features

### Strategy Editor
- 10 core parameters (Base Weight, Limit Buy %, LB Bump, Time Tilt, AIM/PIM, Liquidity, No Overfill, No Underfill)
- Limit price rules (Bid+offset, Midpoint±offset, Ask−offset)
- Cancellation rules (After N rounds, drift threshold, replace every period, never)
- 15 preloaded strategies from the original simulation
- Duplicate strategies for quick iteration

### Problem Set Generator
- Vary up to 6 parameters simultaneously (full cartesian product)
- 7 quick templates (Deadline Sweep, Risk×Deadline, Full Sweep, etc.)
- Full parameter names: Requested Buy %, Deadline, Underfill Penalty, PM Information, Risk Aversion, Performance Metric

### Batch Simulation
- Select multiple strategies × one problem set
- 100 iterations per strategy-problem pair (fixed)
- Runs entirely client-side — instant results

### Results Analysis
- **Matrix View** — Strategy × Problem grid with heatmap coloring (green=best, red=worst), optimal strategy row, click-to-expand detail
- **Table View** — Filterable/sortable flat list. Filter by strategy, by any problem parameter value. Sort by Present Disutility, Avg, or Std Dev
- **Strategy Compare** — Ranked bar chart with avg disutility, win count, best/worst/range
- **CSV Export** — Export all results or individual matrices

### Competition Mode
- 10 pre-programmed rounds × 5 player roles (from Craig Holden's competition spreadsheet)
- **PIN-protected** — students see a lock screen until instructor provides the PIN on competition day
- Default PIN: `4983` (to change, re-encrypt the competition data with a new key — see source comments)
- 2:30 timer per round
- Auto-advances through roles and rounds
- Full submission history with export

## Architecture Notes

### Current (v1 — Client-Side)
Everything runs in the browser. The matching engine is a simplified simulation that captures the core dynamics (price impact, execution probability, U-shaped volume, information-driven drift). Good for classroom use and prototyping.

### Future (v2 — Server-Side)
To add:
- **Firebase Auth** — Students sign in with Northeastern email
- **Firestore** — Persist strategies, problems, results across sessions
- **Cloud Functions** — Server-side matching engine (students can't inspect simulation logic)
- **Live Competition** — Real-time leaderboard across all 40 students via Firestore listeners
- **Team Scoring** — Automatic rank averaging across team members and rounds

The current client-side app is the complete UI and student experience. The Firebase migration adds persistence, security, and multi-user features without changing the interface.

## Credits

Based on the Algorithmic Trader Simulation by Craig W. Holden (© 2015).
Modernized for web by Brian Wolfe, Northeastern University.
