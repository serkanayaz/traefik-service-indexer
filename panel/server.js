const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;
const TRAEFIK_API = process.env.TRAEFIK_API || "http://traefik:8080";
const DOCKER_SOCKET = "/var/run/docker.sock";
const HEALTH_INTERVAL = 30_000;
const HEALTH_TIMEOUT = 4_000;

const healthCache = new Map();

const SERVICES_FILE = path.join(__dirname, "services.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// --- Bookmark CRUD ---
app.get("/api/bookmarks", (_req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(SERVICES_FILE, "utf8"));
    res.json(data.bookmarks || []);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/bookmarks", (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(SERVICES_FILE, "utf8"));
    if (!data.bookmarks) data.bookmarks = [];
    const url = (req.body.url || "").trim();
    const name = (req.body.name || "").trim();
    if (!url || !name) return res.status(400).json({ error: "url and name required" });
    const id = "bm-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36);
    const bm = { id, url, name, description: (req.body.description || "").trim(), device: (req.body.device || "").trim() };
    data.bookmarks.push(bm);
    if (req.body.groupId) {
      if (!data.groups) data.groups = [];
      const g = data.groups.find(g => g.id === req.body.groupId);
      if (g) { if (!g.members) g.members = []; g.members.push(id); }
    }
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(bm);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.put("/api/bookmarks/:id", (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(SERVICES_FILE, "utf8"));
    if (!data.bookmarks) data.bookmarks = [];
    const bm = data.bookmarks.find(b => b.id === req.params.id);
    if (!bm) return res.status(404).json({ error: "Bookmark not found" });
    if (req.body.url !== undefined) bm.url = req.body.url.trim();
    if (req.body.name !== undefined) bm.name = req.body.name.trim();
    if (req.body.description !== undefined) bm.description = req.body.description.trim();
    if (req.body.device !== undefined) bm.device = req.body.device.trim();
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(bm);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.delete("/api/bookmarks/:id", (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(SERVICES_FILE, "utf8"));
    if (!data.bookmarks) data.bookmarks = [];
    const idx = data.bookmarks.findIndex(b => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Bookmark not found" });
    data.bookmarks.splice(idx, 1);
    if (data.groups) {
      for (const g of data.groups) g.members = (g.members || []).filter(m => m !== req.params.id);
    }
    if (data.favorites) data.favorites = data.favorites.filter(f => f !== req.params.id);
    if (data.overrides) delete data.overrides[req.params.id];
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ deleted: req.params.id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post("/api/services/:name/favorite", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.favorites) data.favorites = [];
    const name = req.params.name;
    const idx = data.favorites.indexOf(name);
    if (idx === -1) {
      data.favorites.push(name);
    } else {
      data.favorites.splice(idx, 1);
    }
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ name, favorite: idx === -1 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/groups", (_req, res) => {
  try {
    const { groups } = loadStaticServices();
    res.json(groups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/groups", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const label = (req.body.label || "").trim();
    if (!label) return res.status(400).json({ error: "label gerekli" });
    const id = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `g${Date.now()}`;
    if (data.groups.some((g) => g.id === id)) return res.status(409).json({ error: "Bu isimde grup var" });
    const order = data.groups.length ? Math.max(...data.groups.map((g) => g.order ?? 0)) + 1 : 0;
    const group = { id, label, order, members: [] };
    data.groups.push(group);
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(group);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/groups/order", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const order = req.body.order;
    if (!Array.isArray(order)) return res.status(400).json({ error: "order dizisi gerekli" });
    const groupMap = new Map(data.groups.map((g) => [g.id, g]));
    const reordered = [];
    for (let i = 0; i < order.length; i++) {
      const g = groupMap.get(order[i]);
      if (g) { g.order = i; reordered.push(g); groupMap.delete(order[i]); }
    }
    for (const [, g] of groupMap) { g.order = reordered.length; reordered.push(g); }
    data.groups = reordered;
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(data.groups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/groups/:id", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const group = data.groups.find((g) => g.id === req.params.id);
    if (!group) return res.status(404).json({ error: "Grup bulunamadi" });
    if (req.body.label !== undefined) group.label = req.body.label.trim();
    if (req.body.order !== undefined) group.order = req.body.order;
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(group);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/groups/:id", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const idx = data.groups.findIndex((g) => g.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Grup bulunamadi" });
    data.groups.splice(idx, 1);
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/services/:name/group", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const name = req.params.name;
    const groupId = req.body.groupId || null;
    for (const g of data.groups) {
      g.members = (g.members || []).filter((m) => m !== name);
    }
    if (groupId) {
      const target = data.groups.find((g) => g.id === groupId);
      if (!target) return res.status(404).json({ error: "Grup bulunamadi" });
      target.members.push(name);
    }
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ name, groupId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/sort-mode", (_req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    res.json({ sortMode: data.sortMode || "custom" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/sort-mode", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    const valid = ["custom", "az", "status"];
    const mode = valid.includes(req.body.sortMode) ? req.body.sortMode : "custom";
    data.sortMode = mode;
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ sortMode: mode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/view-settings", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.viewSettings) data.viewSettings = {};
    const boolKeys = ["showDisabled", "showLocalhost", "showGroups"];
    for (const key of boolKeys) {
      if (req.body[key] !== undefined) data.viewSettings[key] = !!req.body[key];
    }
    if (req.body.language !== undefined) {
      const lang = String(req.body.language).toLowerCase();
      data.viewSettings.language = ["en", "tr"].includes(lang) ? lang : "en";
    }
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json(data.viewSettings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/groups/:id/reorder", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.groups) data.groups = [];
    const group = data.groups.find((g) => g.id === req.params.id);
    if (!group) return res.status(404).json({ error: "Grup bulunamadi" });
    const members = req.body.members;
    if (!Array.isArray(members)) return res.status(400).json({ error: "members dizisi gerekli" });
    group.members = members;
    data.sortMode = "custom";
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ id: group.id, members: group.members, sortMode: "custom" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/services/:name", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    if (!data.overrides) data.overrides = {};
    const name = req.params.name;
    const allowed = ["displayName", "description", "device"];
    const current = data.overrides[name] || {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        const val = String(req.body[key]).trim();
        if (val) {
          current[key] = val;
        } else {
          delete current[key];
        }
      }
    }
    if (Object.keys(current).length > 0) {
      data.overrides[name] = current;
    } else {
      delete data.overrides[name];
    }
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ name, overrides: data.overrides[name] || {} });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/services/:name/toggle", (req, res) => {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    const entry = (data.expected || []).find((e) => e.name === req.params.name);
    if (!entry) return res.status(404).json({ error: "Servis bulunamadi" });
    entry.enabled = entry.enabled === false ? true : false;
    fs.writeFileSync(SERVICES_FILE, JSON.stringify(data, null, 2) + "\n", "utf8");
    res.json({ name: entry.name, enabled: entry.enabled });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/services", async (_req, res) => {
  try {
    const [routers, containerLabels] = await Promise.all([
      fetchTraefikRouters(),
      fetchDockerLabels(),
    ]);

    const { expected, localhost, favorites } = loadStaticServices();
    const expectedMap = new Map(expected.map((e) => [e.name, e]));

    for (const r of routers) {
      const labels = containerLabels[r.containerName] || {};
      const exp = expectedMap.get(r.name);
      r.device = labels["panel.device"] || (exp && exp.device) || "Ubuntu";
      r.desc = labels["panel.desc"] || (exp && exp.desc) || "";
      const svcKey = (r.service || "").replace(/@.*$/, "");
      const h = healthCache.get(svcKey);
      r.health = h ? { ok: h.ok, code: h.code, checkedAt: h.checkedAt } : null;
    }
    const enabledMap = new Map(expected.map((e) => [e.name, e.enabled !== false]));
    const liveNames = new Set(routers.map((r) => r.name));

    const activeRouters = routers.filter((r) => enabledMap.get(r.name) !== false);

    const missing = expected
      .filter((e) => e.enabled !== false && !liveNames.has(e.name))
      .map((e) => ({
        name: e.name,
        host: e.host,
        status: "missing",
        entryPoints: ["web"],
        service: e.name,
        device: e.device || "Ubuntu",
        desc: e.desc || "",
        health: { ok: false, code: 0, checkedAt: new Date().toISOString() },
        missing: true,
      }));

    const disabled = expected
      .filter((e) => e.enabled === false)
      .map((e) => {
        const live = routers.find((r) => r.name === e.name);
        return {
          name: e.name,
          host: e.host || (live ? live.host : e.name + ".lan"),
          status: "disabled",
          entryPoints: live ? live.entryPoints : ["web"],
          service: e.name,
          device: e.device || "Ubuntu",
          desc: e.desc || "",
          health: null,
          disabled: true,
        };
      });

    const { groups, sortMode, overrides, viewSettings, bookmarks } = loadStaticServices();
    res.json({ routers: [...activeRouters, ...missing], disabled, localhost, favorites, groups, sortMode, overrides, viewSettings, bookmarks });
  } catch (err) {
    res.status(502).json({ error: "Traefik API erişilemedi", detail: err.message });
  }
});

async function fetchTraefikRouters() {
  const resp = await fetch(`${TRAEFIK_API}/api/http/routers`);
  if (!resp.ok) throw new Error(`Traefik ${resp.status}`);
  const data = await resp.json();

  return data
    .filter((r) => r.rule && r.rule.includes("Host("))
    .map((r) => {
      const hostMatch = r.rule.match(/Host\(`([^`]+)`\)/);
      const svcName = r.service ? r.service.replace(/@.*$/, "") : r.name.replace(/@.*$/, "");
      return {
        name: r.name.replace(/@.*$/, ""),
        host: hostMatch ? hostMatch[1] : null,
        status: r.status,
        entryPoints: r.entryPoints || [],
        service: r.service,
        containerName: svcName,
      };
    })
    .filter((r) => r.host)
    .sort((a, b) => a.host.localeCompare(b.host));
}

async function fetchTraefikServices() {
  try {
    const resp = await fetch(`${TRAEFIK_API}/api/http/services`);
    if (!resp.ok) return {};
    const data = await resp.json();
    const map = {};
    for (const s of data) {
      if (s.loadBalancer?.servers?.length) {
        const key = s.name.replace(/@.*$/, "");
        map[key] = s.loadBalancer.servers[0].url;
      }
    }
    return map;
  } catch {
    return {};
  }
}

function pingUrl(url) {
  return new Promise((resolve) => {
    const proto = url.startsWith("https") ? require("https") : http;
    const req = proto.get(url, { timeout: HEALTH_TIMEOUT, rejectUnauthorized: false }, (res) => {
      res.resume();
      resolve({ ok: res.statusCode < 500, code: res.statusCode });
    });
    req.on("error", () => resolve({ ok: false, code: 0 }));
    req.on("timeout", () => { req.destroy(); resolve({ ok: false, code: 0 }); });
  });
}

async function runHealthChecks() {
  const svcUrls = await fetchTraefikServices();
  svcUrls["api"] = `${TRAEFIK_API}/api/overview`;
  const checks = Object.entries(svcUrls).map(async ([svcName, url]) => {
    const result = await pingUrl(url);
    healthCache.set(svcName, { ...result, checkedAt: new Date().toISOString() });
  });
  await Promise.all(checks);
}

runHealthChecks();
setInterval(runHealthChecks, HEALTH_INTERVAL);

function fetchDockerLabels() {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { socketPath: DOCKER_SOCKET, path: "/containers/json", method: "GET" },
      (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => {
          try {
            const containers = JSON.parse(body);
            const map = {};
            for (const c of containers) {
              const name = (c.Names?.[0] || "").replace(/^\//, "");
              if (name) map[name] = c.Labels || {};
            }
            resolve(map);
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on("error", () => resolve({}));
    req.setTimeout(3000, () => { req.destroy(); resolve({}); });
    req.end();
  });
}

function loadStaticServices() {
  try {
    const raw = fs.readFileSync(SERVICES_FILE, "utf8");
    const data = JSON.parse(raw);
    return { expected: data.expected || [], localhost: data.localhost || [], favorites: data.favorites || [], groups: data.groups || [], sortMode: data.sortMode || "custom", overrides: data.overrides || {}, viewSettings: data.viewSettings || {}, bookmarks: data.bookmarks || [] };
  } catch {
    return { expected: [], localhost: [], favorites: [] };
  }
}

app.listen(PORT, () => console.log(`index-panel :${PORT}`));
