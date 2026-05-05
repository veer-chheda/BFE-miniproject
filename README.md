# Blockchain Pharma Supply Chain Management (Firebase + Smart Contract)

This is a **management console** for pharmaceutical supply chain tracking:

- **On-chain**: provenance + custody + recall + immutable **metadata hash**
- **Off-chain (Google Firebase)**: rich batch metadata stored in **Firestore**
- **Integrity**: the UI recomputes `keccak256(canonicalJson(metadata))` and compares it to the on-chain `metadataHash`

## Repository layout

- **`contracts/`**: Hardhat + Solidity `PharmaSupplyChain`
- **`frontend/`**: Vite + React dashboard (Firebase Auth + Firestore + MetaMask)
- **`backend/`**: legacy/local API (no longer required for the Firebase version)

## Prerequisites

- Node.js + npm
- A browser wallet (MetaMask)
- A Firebase project (Firestore + Auth)

## Step-by-step setup (Firebase)

### 1) Create a Firebase project

1. Go to Firebase Console → create a new project
2. In **Build → Authentication**:
   - Enable **Anonymous** sign-in (easy for demos)
   - (Optional) also enable Email/Password or Google sign-in
3. In **Build → Firestore Database**:
   - Create a Firestore database (Start in **test mode** for quick demo, then lock it down)
   - Create a collection called **`batches`** (the app will auto-create documents)

### 2) Add a web app + copy config

1. In Firebase project settings → **Your apps** → add a **Web App**
2. Copy the config values into `frontend/.env` (see next step)

### 3) Configure frontend environment variables

Copy the example file and fill it:

```bash
cp frontend/.env.example frontend/.env
```

Edit `frontend/.env` and set:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_CONTRACT_ADDRESS` (you’ll set this after deploying the contract)

## Step-by-step setup (smart contract)

You can deploy to either:

- **Local Hardhat chain** (fastest for development)
- **A testnet** (recommended once you’re ready)

### Option A: Local chain (recommended for dev)

#### A1) Install dependencies

```bash
npm install
```

#### A2) Start the local blockchain

In terminal 1:

```bash
npm run chain
```

#### A3) Deploy + write `frontend/.env` contract address

In terminal 2:

```bash
npm run local:setup
```

This prints the deployed `contractAddress` and **overwrites** `frontend/.env` with:

- `VITE_CONTRACT_ADDRESS=<deployed-address>`

Important:

- You still need to add your Firebase variables to `frontend/.env` after this (or re-add them).

#### A4) Configure MetaMask to use Hardhat

1. Add a network:
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337` (Hardhat default)
2. Import one of Hardhat’s accounts in MetaMask using a private key printed by the Hardhat node.
3. Use the correct role account:
   - Manufacturer should call `createBatch`
   - Current owner should call `transferBatch`

### Option B: Testnet deploy (higher fidelity)

If you want this, tell me which chain you want (e.g. Sepolia / Polygon Amoy) and I’ll wire a deployment script + env variables for that network.

## Run the platform

From the repo root:

```bash
npm run dev
```

Open the dashboard:

- `http://localhost:5173` (or the next available port if 5173 is taken)

## How to use the platform (in-app flow)

### 1) Sign in

- The app signs in anonymously to Firebase automatically (you’ll see an Auth UID in the top bar).

### 2) Connect wallet

- Click **Connect wallet** in the top bar.
- Make sure your wallet is on the same network where `VITE_CONTRACT_ADDRESS` is deployed.

### 3) Create a batch

1. Enter a **Lot**
2. Paste/edit **Metadata JSON** (e.g. product name, NDC, exp date, manufacturer name)
3. Click **Create batch**

What happens:

- A Firestore document is written at `batches/{batchId}`
- The contract is called with `(batchId, metadataHash)`

### 4) Transfer custody

1. Select a batch in the left sidebar (auto-fills batch id)
2. Enter the recipient **wallet address**
3. Click **Transfer**

### 5) Verify integrity

1. Select a batch
2. Click **Verify**

You’ll see:

- on-chain owner/manufacturer/recall/hash
- Firebase metadata + hash
- `integrity: true/false/null`

## Firestore security rules (starter)

For demo you can use test mode. For anything real, use rules like:

- allow reads only to authenticated users
- allow writes only to authenticated users
- (optional) restrict by custom claims / org roles

Example skeleton (adjust for your needs):

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /batches/{batchId} {
      allow read: if request.auth != null;
      allow create, update: if request.auth != null;
    }
  }
}
```

## Notes / next steps

- Add org/role management in Firebase (custom claims) and enforce it in rules.
- Add QR-code labels for `batchId` and a scanning workflow.
- Store documents (CoA, invoices) in Firebase Storage and anchor their hashes on-chain.
- Add a “Recall” workflow (regulator-only) wired to `setRecalled`.

## Troubleshooting

### MetaMask is connected but transactions fail

- Ensure MetaMask is on the **same network** where `VITE_CONTRACT_ADDRESS` is deployed.
- For local Hardhat, confirm:
  - RPC: `http://127.0.0.1:8545`
  - Chain ID: `31337`
- If `createBatch` reverts with `NotAuthorized`, you’re not using a **Manufacturer** role address.

### Firebase errors on load

- Double-check `frontend/.env` values and restart `npm run dev`.
- If Firestore permissions errors appear, loosen rules temporarily for dev (then tighten later).

