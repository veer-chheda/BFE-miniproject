import "@nomicfoundation/hardhat-ethers";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import("hardhat/config").HardhatUserConfig} */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const solcJsPath = path.resolve(__dirname, "..", "node_modules", "solc", "soljson.js");

const config = {
  solidity: {
    version: "0.8.24",
    // Use solc-js from npm instead of downloading compiler binaries.
    path: solcJsPath,
  },
  networks: {
    localhost: {
      url: "http://127.0.0.1:8545",
    },
  },
};

export default config;

