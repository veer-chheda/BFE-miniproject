import "dotenv/config";
import cors from "cors";
import express from "express";
import { z } from "zod";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { ethers } from "ethers";

const PORT = Number(process.env.PORT ?? 4000);
const DATABASE_PATH = process.env.DATABASE_PATH ?? "./data/app.db";
const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8545";
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS ?? "";
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

function ensureDirForFile(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

function canonicalize(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
  return out;
}

function metadataHash(metadata) {
  const canonical = canonicalize(metadata);
  const json = JSON.stringify(canonical);
  return ethers.keccak256(ethers.toUtf8Bytes(json));
}

function loadContractArtifact() {
  // Workspace-relative path to Hardhat artifact.
  const artifactPath = path.resolve(
    process.cwd(),
    "..",
    "contracts",
    "artifacts",
    "contracts",
    "PharmaSupplyChain.sol",
    "PharmaSupplyChain.json",
  );
  const raw = fs.readFileSync(artifactPath, "utf-8");
  const parsed = JSON.parse(raw);
  return { abi: parsed.abi };
}

function getWallet(role, provider) {
  const envKey =
    role === "regulator"
      ? "REGULATOR_PRIVATE_KEY"
      : role === "manufacturer"
        ? "MANUFACTURER_PRIVATE_KEY"
        : role === "distributor"
          ? "DISTRIBUTOR_PRIVATE_KEY"
          : role === "retailer"
            ? "RETAILER_PRIVATE_KEY"
            : null;
  if (!envKey) throw new Error(`Unknown role: ${role}`);
  const pk = process.env[envKey];
  invariant(pk && pk.startsWith("0x"), `Missing ${envKey} (must start with 0x)`);
  return new ethers.Wallet(pk, provider);
}

function getContract(providerOrSigner) {
  invariant(
    CONTRACT_ADDRESS && ethers.isAddress(CONTRACT_ADDRESS),
    "Set CONTRACT_ADDRESS to a deployed PharmaSupplyChain address",
  );
  const { abi } = loadContractArtifact();
  return new ethers.Contract(CONTRACT_ADDRESS, abi, providerOrSigner);
}

// ---- DB ----
ensureDirForFile(DATABASE_PATH);
const db = new Database(DATABASE_PATH);
db.pragma("journal_mode = WAL");
db.exec(`
  create table if not exists batches (
    batch_id text primary key,
    metadata_json text not null,
    metadata_hash text not null,
    created_at_ms integer not null,
    updated_at_ms integer not null
  );
`);

const upsertBatchStmt = db.prepare(`
  insert into batches (batch_id, metadata_json, metadata_hash, created_at_ms, updated_at_ms)
  values (@batch_id, @metadata_json, @metadata_hash, @now_ms, @now_ms)
  on conflict(batch_id) do update set
    metadata_json=excluded.metadata_json,
    metadata_hash=excluded.metadata_hash,
    updated_at_ms=excluded.updated_at_ms
`);
const getBatchStmt = db.prepare(`select * from batches where batch_id = ?`);

// ---- Chain ----
const provider = new ethers.JsonRpcProvider(RPC_URL);

// ---- API ----
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin: FRONTEND_ORIGIN,
    credentials: false,
  }),
);

app.get("/health", (_req, res) => res.json({ ok: true }));

app.post("/api/admin/grant-role", async (req, res) => {
  try {
    const body = z
      .object({
        account: z.string().refine(ethers.isAddress, "Invalid address"),
        role: z.enum(["Manufacturer", "Distributor", "Retailer", "Regulator"]),
      })
      .parse(req.body);

    const wallet = getWallet("regulator", provider);
    const contract = getContract(wallet);

    // Enum mapping mirrors contract: None(0), Manufacturer(1), Distributor(2), Retailer(3), Regulator(4)
    const roleEnum =
      body.role === "Manufacturer"
        ? 1
        : body.role === "Distributor"
          ? 2
          : body.role === "Retailer"
            ? 3
            : 4;

    const tx = await contract.grantRole(body.account, roleEnum);
    const receipt = await tx.wait();
    res.json({ txHash: receipt.hash });
  } catch (err) {
    res.status(400).json({ error: String(err?.message ?? err) });
  }
});

app.post("/api/batches", async (req, res) => {
  try {
    const body = z
      .object({
        batchId: z
          .string()
          .regex(/^0x[0-9a-fA-F]{64}$/, "batchId must be 32-byte hex (0x...)")
          .optional(),
        metadata: z.record(z.any()),
      })
      .parse(req.body);

    const batchId =
      body.batchId ??
      ethers.keccak256(
        ethers.toUtf8Bytes(`demo:${Date.now()}:${Math.random()}`),
      );
    const hash = metadataHash(body.metadata);

    upsertBatchStmt.run({
      batch_id: batchId,
      metadata_json: JSON.stringify(canonicalize(body.metadata)),
      metadata_hash: hash,
      now_ms: Date.now(),
    });

    const wallet = getWallet("manufacturer", provider);
    const contract = getContract(wallet);
    const tx = await contract.createBatch(batchId, hash);
    const receipt = await tx.wait();

    res.json({ batchId, metadataHash: hash, txHash: receipt.hash });
  } catch (err) {
    res.status(400).json({ error: String(err?.message ?? err) });
  }
});

app.post("/api/batches/:batchId/transfer", async (req, res) => {
  try {
    const params = z
      .object({
        batchId: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
      })
      .parse(req.params);
    const body = z
      .object({
        actor: z.enum(["manufacturer", "distributor", "retailer"]),
        to: z.string().refine(ethers.isAddress, "Invalid address"),
      })
      .parse(req.body);

    const wallet = getWallet(body.actor, provider);
    const contract = getContract(wallet);
    const tx = await contract.transferBatch(params.batchId, body.to);
    const receipt = await tx.wait();
    res.json({ txHash: receipt.hash });
  } catch (err) {
    res.status(400).json({ error: String(err?.message ?? err) });
  }
});

app.get("/api/batches/:batchId", async (req, res) => {
  try {
    const params = z
      .object({
        batchId: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
      })
      .parse(req.params);

    const contract = getContract(provider);
    const [manufacturer, currentOwner, createdAt, recalled, onChainHash] =
      await contract.getBatch(params.batchId);

    const row = getBatchStmt.get(params.batchId) ?? null;
    const offChainHash = row?.metadata_hash ?? null;

    res.json({
      batchId: params.batchId,
      onChain: {
        manufacturer,
        currentOwner,
        createdAt: Number(createdAt),
        recalled,
        metadataHash: onChainHash,
      },
      offChain: row
        ? {
            metadataHash: offChainHash,
            metadata: JSON.parse(row.metadata_json),
            updatedAtMs: row.updated_at_ms,
          }
        : null,
      integrity: row ? onChainHash === offChainHash : null,
    });
  } catch (err) {
    res.status(404).json({ error: String(err?.message ?? err) });
  }
});

app.post("/api/batches/:batchId/metadata", async (req, res) => {
  try {
    const params = z
      .object({
        batchId: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
      })
      .parse(req.params);
    const body = z
      .object({
        actor: z.enum(["manufacturer", "regulator"]),
        metadata: z.record(z.any()),
      })
      .parse(req.body);

    const hash = metadataHash(body.metadata);
    upsertBatchStmt.run({
      batch_id: params.batchId,
      metadata_json: JSON.stringify(canonicalize(body.metadata)),
      metadata_hash: hash,
      now_ms: Date.now(),
    });

    const wallet = getWallet(body.actor, provider);
    const contract = getContract(wallet);
    const tx = await contract.setMetadataHash(params.batchId, hash);
    const receipt = await tx.wait();

    res.json({ metadataHash: hash, txHash: receipt.hash });
  } catch (err) {
    res.status(400).json({ error: String(err?.message ?? err) });
  }
});

app.listen(PORT, () => {
  console.log(`backend listening on http://localhost:${PORT}`);
});

