import { createServer } from "node:http";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const frontendDir = resolve(rootDir, "frontend");
const dataDir = resolve(__dirname, "data");
const storeFile = join(dataDir, "store.json");
const port = Number(process.env.PORT || 4317);

const quarantineStatus = new Set(["quarantine", "released", "treatment", "dead"]);
const livestockTypes = ["tropical_fish", "marine_fish", "shrimp", "snail", "plant", "coral"];

const seedStore = {
  batches: [
    {
      id: "BAT-20260614-001",
      name: "红绿灯",
      type: "tropical_fish",
      supplier: "城南批发水族",
      arrivalDate: "2026-06-14",
      quarantineDays: 7,
      quantityIn: 120,
      deadCount: 3,
      soldCount: 0,
      unitCost: 1.2,
      salePrice: 4,
      tankNo: "A-03",
      status: "quarantine",
      notes: "入缸后先停食观察。",
      createdAt: "2026-06-14T12:00:00.000Z",
      updatedAt: "2026-06-14T12:00:00.000Z",
      earlyReleased: null,
      earlyReleasedAt: null,
      earlyReleaseNote: null
    },
    {
      id: "BAT-20260612-001",
      name: "黄金米虾",
      type: "shrimp",
      supplier: "本地玩家寄售",
      arrivalDate: "2026-06-12",
      quarantineDays: 2,
      quantityIn: 80,
      deadCount: 2,
      soldCount: 12,
      unitCost: 2.5,
      salePrice: 8,
      tankNo: "B-01",
      status: "released",
      notes: "",
      createdAt: "2026-06-12T09:30:00.000Z",
      updatedAt: "2026-06-14T10:20:00.000Z",
      earlyReleased: null,
      earlyReleasedAt: null,
      earlyReleaseNote: null
    }
  ],
  checks: [
    {
      id: "CHK-20260614-001",
      batchId: "BAT-20260614-001",
      checkDate: "2026-06-14",
      status: "quarantine",
      temperature: 25.5,
      ph: 6.8,
      ammonia: 0,
      deaths: 3,
      action: "换水三分之一，继续观察",
      note: "运输应激，有少量死亡。",
      createdAt: "2026-06-14T12:10:00.000Z"
    }
  ],
  sales: [
    {
      id: "SAL-20260614-001",
      customerName: "散客",
      soldAt: "2026-06-14T10:20:00.000Z",
      items: [
        {
          batchId: "BAT-20260612-001",
          batchName: "黄金米虾",
          quantity: 12,
          unitPrice: 8,
          subtotal: 96
        }
      ],
      total: 96,
      note: "门店自提",
      createdAt: "2026-06-14T10:20:00.000Z"
    }
  ]
};

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

async function ensureStore() {
  await mkdir(dataDir, { recursive: true });
  try {
    await stat(storeFile);
  } catch {
    await writeStore(seedStore);
  }
}

async function readStore() {
  await ensureStore();
  return JSON.parse(await readFile(storeFile, "utf8"));
}

async function writeStore(store) {
  await mkdir(dataDir, { recursive: true });
  await writeFile(storeFile, JSON.stringify(store, null, 2), "utf8");
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}

function sendError(res, status, message, details = undefined) {
  sendJson(res, status, { error: message, details });
}

async function parseBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("请求体不是有效 JSON");
  }
}

function nextId(prefix) {
  const now = new Date();
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${date}-${suffix}`;
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function availableOf(batch) {
  return Math.max(0, batch.quantityIn - batch.deadCount - batch.soldCount);
}

function canSell(batch) {
  return batch.status === "released" && availableOf(batch) > 0;
}

function normalizeBatch(input, existing = {}) {
  const now = new Date().toISOString();
  const arrivalDate = input.arrivalDate || existing.arrivalDate || now.slice(0, 10);
  const batch = {
    ...existing,
    id: existing.id || nextId("BAT"),
    name: String(input.name ?? existing.name ?? "").trim(),
    type: input.type || existing.type || "tropical_fish",
    supplier: String(input.supplier ?? existing.supplier ?? "").trim(),
    arrivalDate,
    quarantineDays: Math.max(0, Math.trunc(toNumber(input.quarantineDays ?? existing.quarantineDays, 7))),
    quantityIn: Math.max(0, Math.trunc(toNumber(input.quantityIn ?? existing.quantityIn, 0))),
    deadCount: Math.max(0, Math.trunc(toNumber(input.deadCount ?? existing.deadCount, 0))),
    soldCount: Math.max(0, Math.trunc(toNumber(existing.soldCount, 0))),
    unitCost: Math.max(0, toNumber(input.unitCost ?? existing.unitCost, 0)),
    salePrice: Math.max(0, toNumber(input.salePrice ?? existing.salePrice, 0)),
    tankNo: String(input.tankNo ?? existing.tankNo ?? "").trim(),
    status: input.status || existing.status || "quarantine",
    notes: String(input.notes ?? existing.notes ?? "").trim(),
    createdAt: existing.createdAt || now,
    updatedAt: now,
    earlyReleased: existing.earlyReleased,
    earlyReleasedAt: existing.earlyReleasedAt,
    earlyReleaseNote: existing.earlyReleaseNote
  };

  if (!batch.name) throw new Error("请填写活体名称");
  if (!livestockTypes.includes(batch.type)) throw new Error("活体类型不正确");
  if (!quarantineStatus.has(batch.status)) throw new Error("状态不正确");
  if (batch.deadCount + batch.soldCount > batch.quantityIn) {
    throw new Error("死亡和售出数量不能超过入库数量");
  }
  return batch;
}

function dashboard(store) {
  const totalStock = store.batches.reduce((sum, item) => sum + availableOf(item), 0);
  const releasedStock = store.batches.filter(canSell).reduce((sum, item) => sum + availableOf(item), 0);
  const quarantineStock = store.batches
    .filter((item) => item.status === "quarantine" || item.status === "treatment")
    .reduce((sum, item) => sum + availableOf(item), 0);
  const totalSales = store.sales.reduce((sum, sale) => sum + sale.total, 0);
  const deadCount = store.batches.reduce((sum, item) => sum + item.deadCount, 0);

  return {
    totalStock,
    releasedStock,
    quarantineStock,
    totalSales,
    deadCount,
    batchCount: store.batches.length,
    recentChecks: store.checks.slice(-5).reverse(),
    recentSales: store.sales.slice(-5).reverse()
  };
}

function addDays(dateText, days) {
  const date = new Date(`${dateText}T00:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysDiff(dateText1, dateText2) {
  const d1 = new Date(`${dateText1}T00:00:00`);
  const d2 = new Date(`${dateText2}T00:00:00`);
  return Math.ceil((d2 - d1) / (1000 * 60 * 60 * 24));
}

function getRemainingQuarantineDays(batch) {
  const today = new Date().toISOString().slice(0, 10);
  const quarantineEndDate = addDays(batch.arrivalDate, batch.quarantineDays);
  const remaining = daysDiff(today, quarantineEndDate);
  return remaining;
}

function enrichBatch(batch) {
  const remainingDays = getRemainingQuarantineDays(batch);
  return {
    ...batch,
    available: availableOf(batch),
    canSell: canSell(batch),
    quarantineEndDate: addDays(batch.arrivalDate, batch.quarantineDays),
    remainingQuarantineDays: remainingDays,
    isEarlyReleased: !!batch.earlyReleased,
    earlyReleaseNote: batch.earlyReleased ? (batch.earlyReleaseNote || "") : "",
    earlyReleasedAt: batch.earlyReleased ? (batch.earlyReleasedAt || "") : ""
  };
}

async function handleApi(req, res, url) {
  const store = await readStore();

  if (req.method === "GET" && url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "rw-aquastore", time: new Date().toISOString() });
  }

  if (req.method === "GET" && url.pathname === "/api/dashboard") {
    return sendJson(res, 200, dashboard(store));
  }

  if (req.method === "GET" && url.pathname === "/api/batches") {
    const status = url.searchParams.get("status");
    const items = store.batches
      .filter((batch) => !status || batch.status === status)
      .map(enrichBatch)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200, items);
  }

  if (req.method === "POST" && url.pathname === "/api/batches") {
    try {
      const input = await parseBody(req);
      const batch = normalizeBatch(input);
      store.batches.push(batch);
      await writeStore(store);
      return sendJson(res, 201, enrichBatch(batch));
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  const batchStatusMatch = url.pathname.match(/^\/api\/batches\/([^/]+)\/status$/);
  if (req.method === "PATCH" && batchStatusMatch) {
    const batch = store.batches.find((item) => item.id === decodeURIComponent(batchStatusMatch[1]));
    if (!batch) return sendError(res, 404, "批次不存在");
    try {
      const input = await parseBody(req);
      if (!quarantineStatus.has(input.status)) throw new Error("状态不正确");

      if (input.status === "released") {
        const remainingDays = getRemainingQuarantineDays(batch);
        if (remainingDays > 0 && !input.forceRelease) {
          return sendError(res, 400, "检疫期未满，不能放行", {
            remainingDays,
            quarantineEndDate: addDays(batch.arrivalDate, batch.quarantineDays),
            requiresConfirmation: true
          });
        }

        if (remainingDays > 0 && input.forceRelease) {
          batch.earlyReleased = true;
          batch.earlyReleasedAt = new Date().toISOString();
          batch.earlyReleaseNote = String(input.earlyReleaseNote || "").trim();

          const earlyReleaseCheck = {
            id: nextId("CHK"),
            batchId: batch.id,
            checkDate: new Date().toISOString().slice(0, 10),
            status: "released",
            temperature: 0,
            ph: 0,
            ammonia: 0,
            deaths: 0,
            action: "提前放行",
            note: `提前${remainingDays}天放行。${String(input.earlyReleaseNote || "").trim()}`,
            earlyRelease: true,
            earlyReleaseDays: remainingDays,
            createdAt: new Date().toISOString()
          };
          store.checks.push(earlyReleaseCheck);
        }
      }

      batch.status = input.status;
      batch.updatedAt = new Date().toISOString();
      await writeStore(store);
      return sendJson(res, 200, enrichBatch(batch));
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  if (req.method === "GET" && url.pathname === "/api/checks") {
    const batchId = url.searchParams.get("batchId");
    const checks = store.checks
      .filter((check) => !batchId || check.batchId === batchId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200, checks);
  }

  if (req.method === "POST" && url.pathname === "/api/checks") {
    try {
      const input = await parseBody(req);
      const batch = store.batches.find((item) => item.id === input.batchId);
      if (!batch) throw new Error("批次不存在");
      if (!quarantineStatus.has(input.status)) throw new Error("检疫状态不正确");
      const deaths = Math.max(0, Math.trunc(toNumber(input.deaths, 0)));
      if (batch.deadCount + batch.soldCount + deaths > batch.quantityIn) {
        throw new Error("新增死亡数超过批次剩余数量");
      }

      if (input.status === "released") {
        const remainingDays = getRemainingQuarantineDays(batch);
        if (remainingDays > 0 && !input.forceRelease) {
          return sendError(res, 400, "检疫期未满，不能放行", {
            remainingDays,
            quarantineEndDate: addDays(batch.arrivalDate, batch.quarantineDays),
            requiresConfirmation: true
          });
        }

        if (remainingDays > 0 && input.forceRelease) {
          batch.earlyReleased = true;
          batch.earlyReleasedAt = new Date().toISOString();
          batch.earlyReleaseNote = String(input.earlyReleaseNote || "").trim();
        }
      }

      const isEarlyRelease = input.status === "released"
        && getRemainingQuarantineDays(batch) > 0
        && input.forceRelease;

      const earlyReleaseDays = isEarlyRelease ? getRemainingQuarantineDays(batch) : null;

      const check = {
        id: nextId("CHK"),
        batchId: batch.id,
        checkDate: input.checkDate || new Date().toISOString().slice(0, 10),
        status: input.status,
        temperature: toNumber(input.temperature, 0),
        ph: toNumber(input.ph, 0),
        ammonia: toNumber(input.ammonia, 0),
        deaths,
        action: isEarlyRelease
          ? `提前放行。${String(input.action || "").trim()}`.trim()
          : String(input.action || "").trim(),
        note: isEarlyRelease
          ? `提前${earlyReleaseDays}天放行。${String(input.earlyReleaseNote || "").trim()} ${String(input.note || "").trim()}`.trim()
          : String(input.note || "").trim(),
        earlyRelease: isEarlyRelease,
        earlyReleaseDays,
        createdAt: new Date().toISOString()
      };
      batch.deadCount += deaths;
      batch.status = input.status;
      batch.updatedAt = new Date().toISOString();
      store.checks.push(check);
      await writeStore(store);
      return sendJson(res, 201, { check, batch: enrichBatch(batch) });
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  if (req.method === "GET" && url.pathname === "/api/sales") {
    const sales = store.sales.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sendJson(res, 200, sales);
  }

  if (req.method === "POST" && url.pathname === "/api/sales") {
    try {
      const input = await parseBody(req);
      if (!Array.isArray(input.items) || input.items.length === 0) {
        throw new Error("请至少选择一个售卖批次");
      }

      const saleItems = input.items.map((item) => {
        const batch = store.batches.find((entry) => entry.id === item.batchId);
        if (!batch) throw new Error("售卖批次不存在");
        if (!canSell(batch)) throw new Error(`${batch.name} 还不能售卖`);
        const quantity = Math.max(1, Math.trunc(toNumber(item.quantity, 1)));
        if (quantity > availableOf(batch)) throw new Error(`${batch.name} 可售库存不足`);
        const unitPrice = Math.max(0, toNumber(item.unitPrice, batch.salePrice));
        return {
          batch,
          line: {
            batchId: batch.id,
            batchName: batch.name,
            quantity,
            unitPrice,
            subtotal: Number((quantity * unitPrice).toFixed(2))
          }
        };
      });

      for (const item of saleItems) {
        item.batch.soldCount += item.line.quantity;
        item.batch.updatedAt = new Date().toISOString();
      }

      const sale = {
        id: nextId("SAL"),
        customerName: String(input.customerName || "散客").trim(),
        soldAt: input.soldAt || new Date().toISOString(),
        items: saleItems.map((item) => item.line),
        total: Number(saleItems.reduce((sum, item) => sum + item.line.subtotal, 0).toFixed(2)),
        note: String(input.note || "").trim(),
        createdAt: new Date().toISOString()
      };
      store.sales.push(sale);
      await writeStore(store);
      return sendJson(res, 201, sale);
    } catch (error) {
      return sendError(res, 400, error.message);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/reset-demo") {
    await writeStore(seedStore);
    return sendJson(res, 200, { ok: true });
  }

  return sendError(res, 404, "接口不存在");
}

async function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const filePath = resolve(frontendDir, `.${pathname}`);
  if (!filePath.startsWith(frontendDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream" });
    res.end(content);
  } catch {
    const fallback = await readFile(join(frontendDir, "index.html"));
    res.writeHead(200, { "Content-Type": mimeTypes[".html"] });
    res.end(fallback);
  }
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    sendError(res, 500, "服务内部错误", error.message);
  }
});

await ensureStore();
server.listen(port, () => {
  console.log(`Aquastore running at http://localhost:${port}`);
});
