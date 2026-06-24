const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

// ── CHANGE THESE TO YOUR OWN DETAILS ──────────────────────────────────────────
const USER_ID = "johndoe_17091999";          // fullname_ddmmyyyy
const EMAIL_ID = "john.doe@chitkara.edu.in"; // your college email
const ROLL_NUMBER = "2310992001";             // your roll number
// ──────────────────────────────────────────────────────────────────────────────

/** Validate a single entry. Returns { valid: true, parent, child } or { valid: false }. */
function parseEdge(raw) {
  const entry = raw.trim();

  // Must match X->Y  where X and Y are exactly one uppercase letter
  const match = entry.match(/^([A-Z])->([A-Z])$/);
  if (!match) return { valid: false };

  const [, parent, child] = match;
  if (parent === child) return { valid: false }; // self-loop
  return { valid: true, parent, child };
}

/** Detect cycle in the adjacency list using DFS. Returns true if cycle found. */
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

/** Build nested tree object from root using adjacency list. */
function buildTree(node, adj) {
  const children = adj[node] || [];
  const obj = {};
  for (const child of children) {
    obj[child] = buildTree(child, adj);
  }
  return obj;
}

/** Compute depth (longest root-to-leaf node count). */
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

  // Seen edges for duplicate detection
  const seenEdges = new Set();
  // Valid unique edges
  const validEdges = [];
  // Track first-parent-wins for multi-parent
  const firstParent = {}; // child -> parent

  for (const raw of data) {
    const result = parseEdge(typeof raw === "string" ? raw : String(raw));

    if (!result.valid) {
      invalid_entries.push(typeof raw === "string" ? raw.trim() : String(raw));
      continue;
    }

    const { parent, child } = result;
    const key = `${parent}->${child}`;

    if (seenEdges.has(key)) {
      // Only add to duplicate_edges once (first duplicate occurrence)
      if (!duplicate_edges.includes(key)) {
        duplicate_edges.push(key);
      }
      continue;
    }

    seenEdges.add(key);

    // Multi-parent rule: first-encountered parent wins
    if (firstParent[child] !== undefined && firstParent[child] !== parent) {
      // Silently discard — child already has a parent
      continue;
    }

    firstParent[child] = parent;
    validEdges.push({ parent, child });
  }

  // Build adjacency list and collect all nodes
  const adj = {};   // parent -> [children]
  const allNodes = new Set();

  for (const { parent, child } of validEdges) {
    if (!adj[parent]) adj[parent] = [];
    adj[parent].push(child);
    allNodes.add(parent);
    allNodes.add(child);
  }

  // Find roots: nodes that never appear as a child
  const childNodes = new Set(validEdges.map((e) => e.child));
  const roots = [...allNodes].filter((n) => !childNodes.has(n));

  // BFS/DFS to group connected components (undirected view for grouping)
  const undirected = {}; // for connectivity only
  for (const { parent, child } of validEdges) {
    if (!undirected[parent]) undirected[parent] = [];
    if (!undirected[child]) undirected[child] = [];
    undirected[parent].push(child);
    undirected[child].push(parent);
  }

  const visited = new Set();
  const components = [];

  function bfsComponent(start) {
    const queue = [start];
    const group = new Set();
    visited.add(start);
    while (queue.length) {
      const node = queue.shift();
      group.add(node);
      for (const neighbour of (undirected[node] || [])) {
        if (!visited.has(neighbour)) {
          visited.add(neighbour);
          queue.push(neighbour);
        }
      }
    }
    return group;
  }

  for (const node of allNodes) {
    if (!visited.has(node)) {
      components.push(bfsComponent(node));
    }
  }

  // Build hierarchies
  const hierarchies = [];

  for (const group of components) {
    const groupNodes = [...group];

    // Find root(s) of this component (nodes not a child)
    const groupRoots = groupNodes.filter((n) => !childNodes.has(n) || !group.has(n) || roots.includes(n));
    // More precise: a root of this group = in group AND not a child in any edge within the group
    const groupChildNodes = new Set(
      validEdges.filter((e) => group.has(e.parent) && group.has(e.child)).map((e) => e.child)
    );
    const groupActualRoots = groupNodes.filter((n) => !groupChildNodes.has(n));

    // Build sub-adj for this group only
    const groupAdj = {};
    for (const { parent, child } of validEdges) {
      if (group.has(parent) && group.has(child)) {
        if (!groupAdj[parent]) groupAdj[parent] = [];
        groupAdj[parent].push(child);
      }
    }

    const cyclic = hasCycle(groupNodes, groupAdj);

    if (cyclic) {
      // Pure cycle: use lex-smallest node as root
      const cycleRoot = groupNodes.sort()[0];
      hierarchies.push({ root: cycleRoot, tree: {}, has_cycle: true });
    } else {
      // Sort roots lexicographically so output is deterministic
      const sortedRoots = groupActualRoots.sort();
      for (const root of sortedRoots) {
        const tree = {};
        tree[root] = buildTree(root, groupAdj);
        const depth = computeDepth(root, groupAdj);
        hierarchies.push({ root, tree, depth });
      }
    }
  }

  // Summary
  const nonCyclicTrees = hierarchies.filter((h) => !h.has_cycle);
  const totalTrees = nonCyclicTrees.length;
  const totalCycles = hierarchies.filter((h) => h.has_cycle).length;

  let largestTreeRoot = "";
  if (nonCyclicTrees.length > 0) {
    // Sort by depth desc, then lex asc for tie-breaking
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
      total_trees: totalTrees,
      total_cycles: totalCycles,
      largest_tree_root: largestTreeRoot,
    },
  });
});

// Health check
app.get("/", (req, res) => res.json({ status: "BFHL API running", endpoint: "POST /bfhl" }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`BFHL API listening on port ${PORT}`));
