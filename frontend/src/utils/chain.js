import { ethers } from "ethers";
import { pharmaSupplyChainAbi } from "../pharmaAbi";

export function getContractAddress() {
  const addr = import.meta.env.VITE_CONTRACT_ADDRESS;
  if (!addr || !ethers.isAddress(addr)) {
    throw new Error("Set VITE_CONTRACT_ADDRESS in frontend/.env");
  }
  return addr;
}

export async function getBrowserSigner() {
  if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  return provider.getSigner();
}

export async function getPharmaContractWithSigner() {
  const signer = await getBrowserSigner();
  return new ethers.Contract(getContractAddress(), pharmaSupplyChainAbi, signer);
}

export async function getPharmaContractReadOnly() {
  // Reads still go through the wallet provider (works on same network).
  if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
  const provider = new ethers.BrowserProvider(window.ethereum);
  return new ethers.Contract(getContractAddress(), pharmaSupplyChainAbi, provider);
}

