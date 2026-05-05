import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";

const ROOT = path.resolve(process.cwd());
const FRONTEND_ENV_PATH = path.join(ROOT, "frontend", ".env");

const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8545";

const HARDHAT_DEFAULT_MNEMONIC =
  process.env.HARDHAT_MNEMONIC ??
  "test test test test test test test test test test test junk";

function ensureDirForFile(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function loadArtifact() {
  const artifactPath = path.join(
    ROOT,
    "contracts",
    "artifacts",
    "contracts",
    "PharmaSupplyChain.sol",
    "PharmaSupplyChain.json",
  );
  const raw = fs.readFileSync(artifactPath, "utf-8");
  const parsed = JSON.parse(raw);
  return { abi: parsed.abi, bytecode: parsed.bytecode };
}

function deriveWallet(index, provider) {
  const node = ethers.HDNodeWallet.fromPhrase(HARDHAT_DEFAULT_MNEMONIC, undefined, `m/44'/60'/0'/0/${index}`);
  return node.connect(provider);
}

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC_URL);

  // Accounts:
  // 0 regulator/deployer
  // 1 manufacturer
  // 2 distributor
  // 3 retailer
  const regulator = deriveWallet(0, provider);
  const manufacturer = deriveWallet(1, provider);
  const distributor = deriveWallet(2, provider);
  const retailer = deriveWallet(3, provider);

  const { abi, bytecode } = loadArtifact();
  // Hardhat auto-mines. NonceManager prevents "nonce too low" races.
  const regulatorTx = new ethers.NonceManager(regulator);
  const factory = new ethers.ContractFactory(abi, bytecode, regulatorTx);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  // Role enum: None(0), Manufacturer(1), Distributor(2), Retailer(3), Regulator(4)
  await (await contract.grantRole(await manufacturer.getAddress(), 1)).wait();
  await (await contract.grantRole(await distributor.getAddress(), 2)).wait();
  await (await contract.grantRole(await retailer.getAddress(), 3)).wait();

  // Only writes the contract address (Firebase config is provided by you).
  const frontendEnv = [
    `# Local Hardhat chain`,
    `VITE_CONTRACT_ADDRESS=${contractAddress}`,
    ``,
  ].join("\n");

  ensureDirForFile(FRONTEND_ENV_PATH);
  fs.writeFileSync(FRONTEND_ENV_PATH, frontendEnv, "utf-8");

  console.log(JSON.stringify({
    contractAddress,
    regulator: await regulator.getAddress(),
    manufacturer: await manufacturer.getAddress(),
    distributor: await distributor.getAddress(),
    retailer: await retailer.getAddress(),
    rpcUrl: RPC_URL,
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

