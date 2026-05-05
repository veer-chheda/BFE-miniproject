export const pharmaSupplyChainAbi = [
  {
    inputs: [],
    stateMutability: "nonpayable",
    type: "constructor",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "bytes32", name: "batchId", type: "bytes32" },
      { indexed: true, internalType: "address", name: "manufacturer", type: "address" },
      { indexed: true, internalType: "address", name: "owner", type: "address" },
      { indexed: false, internalType: "bytes32", name: "metadataHash", type: "bytes32" },
    ],
    name: "BatchCreated",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "bytes32", name: "batchId", type: "bytes32" },
      { indexed: true, internalType: "address", name: "from", type: "address" },
      { indexed: true, internalType: "address", name: "to", type: "address" },
    ],
    name: "BatchTransferred",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "bytes32", name: "batchId", type: "bytes32" },
      { indexed: false, internalType: "bytes32", name: "metadataHash", type: "bytes32" },
    ],
    name: "MetadataHashUpdated",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "address", name: "account", type: "address" },
      { indexed: false, internalType: "enum PharmaSupplyChain.Role", name: "role", type: "uint8" },
    ],
    name: "RoleGranted",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: "bytes32", name: "batchId", type: "bytes32" },
      { indexed: false, internalType: "bool", name: "recalled", type: "bool" },
    ],
    name: "Recalled",
    type: "event",
  },
  {
    inputs: [{ internalType: "bytes32", name: "batchId", type: "bytes32" }, { internalType: "bytes32", name: "metadataHash", type: "bytes32" }],
    name: "createBatch",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "bytes32", name: "batchId", type: "bytes32" }],
    name: "getBatch",
    outputs: [
      { internalType: "address", name: "manufacturer", type: "address" },
      { internalType: "address", name: "currentOwner", type: "address" },
      { internalType: "uint64", name: "createdAt", type: "uint64" },
      { internalType: "bool", name: "recalled", type: "bool" },
      { internalType: "bytes32", name: "metadataHash", type: "bytes32" },
    ],
    stateMutability: "view",
    type: "function",
  },
  {
    inputs: [{ internalType: "address", name: "account", type: "address" }, { internalType: "enum PharmaSupplyChain.Role", name: "role", type: "uint8" }],
    name: "grantRole",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "bytes32", name: "batchId", type: "bytes32" }, { internalType: "bytes32", name: "metadataHash", type: "bytes32" }],
    name: "setMetadataHash",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "bytes32", name: "batchId", type: "bytes32" }, { internalType: "bool", name: "recalled", type: "bool" }],
    name: "setRecalled",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [{ internalType: "bytes32", name: "batchId", type: "bytes32" }, { internalType: "address", name: "to", type: "address" }],
    name: "transferBatch",
    outputs: [],
    stateMutability: "nonpayable",
    type: "function",
  },
];

