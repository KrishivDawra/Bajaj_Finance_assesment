# BFHL — Chitkara Full Stack Engineering Challenge

## Project Structure

```
bfhl-project/
├── backend/
│   ├── index.js        ← Express API (POST /bfhl)
│   └── package.json
└── frontend/
    └── public/
        └── index.html  ← Single-page frontend (no build step)
```

---

## ⚡ Quick Setup

### 1. Update your personal details

Open `backend/index.js` and replace the three constants at the top:

```js
const USER_ID       = "yourname_ddmmyyyy";
const EMAIL_ID      = "you@chitkara.edu.in";
const ROLL_NUMBER   = "2310XXXXXX";
```

### 2. Run the backend

```bash
cd backend
npm install
npm start          # runs on http://localhost:3001
```

### 3. Open the frontend

Just open `frontend/public/index.html` in your browser.
Point the API URL field to your deployed backend URL before submitting.

---

## 🚀 Deployment

### Backend → Render / Railway / Fly.io

1. Push the `backend/` folder (or whole repo) to a public GitHub repo.
2. On **Render**: New Web Service → select repo → set root dir to `backend` → Build: `npm install` → Start: `node index.js`.
3. Copy the deployed URL (e.g. `https://bfhl-api.onrender.com`).

### Frontend → Netlify / Vercel / GitHub Pages

Since the frontend is a plain HTML file:

- **Netlify**: drag-and-drop `frontend/public/` folder onto netlify.com/drop.
- **Vercel**: `vercel --cwd frontend/public`.
- **GitHub Pages**: put `index.html` in `/docs` and enable Pages in repo settings.

Update the API URL field in the frontend (or hard-code it) to your deployed backend URL.

---

## API Reference

### `POST /bfhl`

**Request**
```json
{
  "data": ["A->B", "A->C", "B->D", "X->Y", "Y->Z", "Z->X", "hello"]
}
```

**Response**
```json
{
  "user_id": "johndoe_17091999",
  "email_id": "john.doe@chitkara.edu.in",
  "college_roll_number": "2310992001",
  "hierarchies": [
    { "root": "A", "tree": { "A": { "B": { "D": {} }, "C": {} } }, "depth": 3 },
    { "root": "X", "tree": {}, "has_cycle": true }
  ],
  "invalid_entries": ["hello"],
  "duplicate_edges": [],
  "summary": {
    "total_trees": 1,
    "total_cycles": 1,
    "largest_tree_root": "A"
  }
}
```

---

## Processing Rules Summary

| Rule | Behaviour |
|------|-----------|
| Valid edge | `X->Y`, both single uppercase A–Z, not self-loop |
| Self-loop `A->A` | → `invalid_entries` |
| Duplicate edge | First kept; rest → `duplicate_edges` (once each) |
| Multi-parent | First-encountered parent wins; others silently dropped |
| Cycle | `has_cycle: true`, `tree: {}`, no `depth` field |
| Pure cycle root | Lexicographically smallest node in group |
| Depth | Node count on longest root-to-leaf path |
| Largest tree tie | Lexicographically smaller root wins |

---

## CORS

CORS is enabled for all origins (`cors()` middleware). The evaluator can call your API from any domain.
