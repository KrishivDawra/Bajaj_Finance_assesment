const express = require("express");
const cors = require("cors");

const app = express();

// ── CORS FIX (IMPORTANT FOR VERCEL + RENDER) ────────────────────────────────
const allowedOrigins = [
  "https://bajaj-finance-assesment.vercel.app",
  "http://localhost:3000"
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("Not allowed by CORS"));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"]
}));

// Handle preflight requests
app.options("*", cors());

// ────────────────────────────────────────────────────────────────────────────

app.use(express.json());

// ── CHANGE THESE TO YOUR OWN DETAILS ──────────────────────────────────────────
const USER_ID = "johndoe_17091999";
const EMAIL_ID = "john.doe@chitkara.edu.in";
const ROLL_NUMBER = "2310992001";
// ──────────────────────────────────────────────────────────────────────────────

function parseEdge(raw) {
  const entry = raw.trim();
  const match = entry.match(/^([A-Z])->([A-Z])$/);
  if (!match) return { valid: false };

  const [, parent, child] = match;
  if (parent === child) return { valid: false };
  return { valid: true, parent, child };
}

function hasCycle(nodes, adj) {
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = {};
  nodes.forEach((n) => (color[n] = WHITE));

  function dfs(u) {
    color[u] = GRAY;
    for (const v of (adj[u] || [])) {
      if (color[v] === GRAY) return true;
      if (color[v] === WHITE && dfs(v)) return true;
    }
    color[u] = BLACK;
    return false;
  }

  for (const n of nodes) {
    if (color[n] === WHITE && dfs(n)) return true;
  }
  return false;
}

function buildTree(node, adj) {
  const children = adj[node] || [];
  const obj = {};
  for (const child of children) {
    obj[child] = buildTree(child, adj);
  }
  return obj;
}

function computeDepth(node, adj) {
  const children = adj[node] || [];
  if (children.length === 0) return 1;
  return 1 + Math.max(...children.map((c) => computeDepth(c, adj)));
}

app.post("/bfhl", (req, res) => {
  const data = req.body?.data;

  if (!Array.isArray(data)) {
    return res.status(400).json({ error: "data must be an array of strings" });
  }

  const invalid_entries = [];
  const duplicate_edges = [];

  const seenEdges = new Set();
  const validEdges = [];
  const firstParent = {};

  for (const raw of data) {
    const result = parseEdge(typeof raw === "string" ? raw : String(raw));

    if (!result.valid) {
      invalid_entries.push(String(raw).trim());
      continue;
    }

    const { parent, child } = result;
    const key = `${parent}->${child}`;

    if (seenEdges.has(key)) {
      if (!duplicate_edges.includes(key)) {
        duplicate_edges.push(key);
      }
      continue;
    }

    seenEdges.add(key);

    if (firstParent[child] !== undefined && firstParent[child] !== parent) {
      continue;
    }

    firstParent[child] = parent;
    validEdges.push({ parent, child });
  }

  const adj = {};
  const allNodes = new Set();

  for (const { parent, child } of validEdges) {
    if (!adj[parent]) adj[parent] = [];
    adj[parent].push(child);
    allNodes.add(parent);
    allNodes.add(child);
  }

  const childNodes = new Set(validEdges.map((e) => e.child));
  const roots = [...allNodes].filter((n) => !childNodes.has(n));

  const undirected = {};
  for (const { parent, child } of validEdges) {
    if (!undirected[parent]) undirected[parent] = [];
    if (!undirected[child]) undirected[child] = [];
    undirected[parent].push(child);
    undirected[child].push(parent);
  }

  const visited = new Set();
  const components = [];

  function bfs(start) {
    const queue = [start];
    const group = new Set();
    visited.add(start);

    while (queue.length) {
      const node = queue.shift();
      group.add(node);

      for (const n of (undirected[node] || [])) {
        if (!visited.has(n)) {
          visited.add(n);
          queue.push(n);
        }
      }
    }

    return group;
  }

  for (const node of allNodes) {
    if (!visited.has(node)) {
      components.push(bfs(node));
    }
  }

  const hierarchies = [];

  for (const group of components) {
    const groupNodes = [...group];

    const groupChildNodes = new Set(
      validEdges
        .filter((e) => group.has(e.parent) && group.has(e.child))
        .map((e) => e.child)
    );

    const groupActualRoots = groupNodes.filter((n) => !groupChildNodes.has(n));

    const groupAdj = {};
    for (const { parent, child } of validEdges) {
      if (group.has(parent) && group.has(child)) {
        if (!groupAdj[parent]) groupAdj[parent] = [];
        groupAdj[parent].push(child);
      }
    }

    const cyclic = hasCycle(groupNodes, groupAdj);

    if (cyclic) {
      const cycleRoot = groupNodes.sort()[0];
      hierarchies.push({ root: cycleRoot, tree: {}, has_cycle: true });
    } else {
      const sortedRoots = groupActualRoots.sort();

      for (const root of sortedRoots) {
        const tree = {};
        tree[root] = buildTree(root, groupAdj);
        const depth = computeDepth(root, groupAdj);

        hierarchies.push({ root, tree, depth });
      }
    }
  }

  const nonCyclicTrees = hierarchies.filter(h => !h.has_cycle);

  let largestTreeRoot = "";
  if (nonCyclicTrees.length > 0) {
    const sorted = [...nonCyclicTrees].sort((a, b) => {
      if (b.depth !== a.depth) return b.depth - a.depth;
      return a.root.localeCompare(b.root);
    });

    largestTreeRoot = sorted[0].root;
  }

  return res.json({
    user_id: USER_ID,
    email_id: EMAIL_ID,
    college_roll_number: ROLL_NUMBER,
    hierarchies,
    invalid_entries,
    duplicate_edges,
    summary: {
      total_trees: nonCyclicTrees.length,
      total_cycles: hierarchies.filter(h => h.has_cycle).length,
      largest_tree_root: largestTreeRoot
    }
  });
});

app.get("/", (req, res) => {
  res.json({ status: "BFHL API running", endpoint: "POST /bfhl" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`BFHL API listening on port ${PORT}`));