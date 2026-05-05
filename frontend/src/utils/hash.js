import { ethers } from "ethers";

export function canonicalize(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = canonicalize(value[key]);
  return out;
}

export function metadataHash(metadata) {
  const canonical = canonicalize(metadata);
  const json = JSON.stringify(canonical);
  return ethers.keccak256(ethers.toUtf8Bytes(json));
}

export function makeBatchId({ manufacturerAddress, lot, nowMs }) {
  const seed = `pharma:${manufacturerAddress.toLowerCase()}:${lot ?? ""}:${nowMs}`;
  return ethers.keccak256(ethers.toUtf8Bytes(seed));
}

