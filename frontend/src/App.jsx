import { useEffect, useMemo, useState } from "react";
import "./App.css";
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db, ensureSignedIn, signOutUser, subscribeAuth } from "./firebase";
import { ethers } from "ethers";
import { getPharmaContractReadOnly, getPharmaContractWithSigner } from "./utils/chain";
import { makeBatchId, metadataHash } from "./utils/hash";

function App() {
  const [user, setUser] = useState(null);
  const [walletAddress, setWalletAddress] = useState("");

  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const selectedBatch = useMemo(
    () => batches.find((b) => b.batchId === selectedBatchId) ?? null,
    [batches, selectedBatchId],
  );

  const [createMetadataText, setCreateMetadataText] = useState(
    JSON.stringify(
      {
        productName: "Amoxicillin 500mg",
        ndc: "00000-0000-00",
        lot: "LOT-ABC-001",
        expDate: "2028-01-31",
        manufacturerName: "Demo Pharma Inc.",
      },
      null,
      2,
    ),
  );
  const [createLot, setCreateLot] = useState("LOT-ABC-001");
  const [createResult, setCreateResult] = useState(null);

  const [transferBatchId, setTransferBatchId] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferResult, setTransferResult] = useState(null);

  const [verifyBatchId, setVerifyBatchId] = useState("");
  const [verifyResult, setVerifyResult] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const createMetadata = useMemo(() => {
    try {
      return JSON.parse(createMetadataText);
    } catch {
      return null;
    }
  }, [createMetadataText]);

  useEffect(() => {
    const unsub = subscribeAuth(setUser);
    ensureSignedIn().catch((e) => setError(String(e?.message ?? e)));
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, "batches"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = [];
        snap.forEach((d) => docs.push(d.data()));
        setBatches(docs);
        if (!selectedBatchId && docs[0]?.batchId) setSelectedBatchId(docs[0].batchId);
      },
      (e) => setError(String(e?.message ?? e)),
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function connectWallet() {
    setError("");
    setNotice("");
    try {
      if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
      const provider = new ethers.BrowserProvider(window.ethereum);
      const [addr] = await provider.send("eth_requestAccounts", []);
      setWalletAddress(ethers.getAddress(addr));
      setNotice("Wallet connected.");
    } catch (e) {
      setError(String(e?.message ?? e));
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logoMark" aria-hidden="true" />
          <div>
            <div className="kicker">Pharma supply chain</div>
            <div className="title">Management Console</div>
          </div>
        </div>
        <div className="topbarRight">
          <div className="pill">
            Auth{" "}
            <span className="mono">
              {user ? user.uid.slice(0, 8) : "…"}
            </span>
          </div>
          <button className="btn secondary" onClick={connectWallet}>
            {walletAddress ? `${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}` : "Connect wallet"}
          </button>
          <button
            className="btn ghost"
            onClick={async () => {
              await signOutUser();
              setWalletAddress("");
              setSelectedBatchId("");
              setNotice("Signed out.");
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      {error ? <div className="alert">{error}</div> : null}
      {notice ? <div className="notice">{notice}</div> : null}

      <div className="layout">
        <aside className="sidebar">
          <div className="sidebarSection">
            <div className="sidebarTitle">Batches</div>
            <div className="sidebarHint">
              Stored in Firestore. On-chain integrity verified via metadata hash.
            </div>
          </div>

          <div className="batchList">
            {batches.length === 0 ? (
              <div className="empty">No batches yet.</div>
            ) : (
              batches.map((b) => (
                <button
                  key={b.batchId}
                  className={`batchRow ${b.batchId === selectedBatchId ? "active" : ""}`}
                  onClick={() => {
                    setSelectedBatchId(b.batchId);
                    setTransferBatchId(b.batchId);
                    setVerifyBatchId(b.batchId);
                  }}
                >
                  <div className="batchRowTop">
                    <span className="mono">{b.batchId.slice(0, 10)}…</span>
                    <span className={`badge ${b.integrity === false ? "bad" : b.integrity === true ? "good" : ""}`}>
                      {b.integrity === true ? "Integrity OK" : b.integrity === false ? "Mismatch" : "Not verified"}
                    </span>
                  </div>
                  <div className="batchRowBottom">
                    <span className="muted">{b.metadata?.productName ?? "Unnamed product"}</span>
                    <span className="muted">Lot {b.metadata?.lot ?? "—"}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        <main className="content">
          <section className="card">
            <div className="cardHeader">
              <h2>Create batch</h2>
              <div className="cardHeaderHint">
                Requires a connected wallet (manufacturer role on-chain).
              </div>
            </div>

            <div className="formGrid">
              <label className="label">
                Lot
                <input
                  className="input"
                  value={createLot}
                  onChange={(e) => setCreateLot(e.target.value)}
                  placeholder="LOT-ABC-001"
                />
              </label>
              <div className="spacer" />
              <label className="label span2">
                Metadata JSON
                <textarea
                  value={createMetadataText}
                  onChange={(e) => setCreateMetadataText(e.target.value)}
                  rows={9}
                  spellCheck={false}
                  className="textarea"
                />
              </label>
            </div>

            <div className="row">
              <button
                className="btn"
                disabled={!createMetadata || !walletAddress}
                onClick={async () => {
                  setError("");
                  setNotice("");
                  setCreateResult(null);
                  try {
                    const signerContract = await getPharmaContractWithSigner();
                    const manufacturerAddress = await signerContract.runner.getAddress();
                    const batchId = makeBatchId({
                      manufacturerAddress,
                      lot: createLot || createMetadata?.lot,
                      nowMs: Date.now(),
                    });
                    const hash = metadataHash({
                      ...createMetadata,
                      lot: createLot || createMetadata?.lot,
                    });

                    const batchDoc = doc(db, "batches", batchId);
                    await setDoc(batchDoc, {
                      batchId,
                      metadata: { ...createMetadata, lot: createLot || createMetadata?.lot },
                      metadataHash: hash,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                      createdByUid: user?.uid ?? null,
                      createdByWallet: manufacturerAddress,
                      integrity: null,
                    });

                    const tx = await signerContract.createBatch(batchId, hash);
                    const receipt = await tx.wait();

                    await updateDoc(batchDoc, {
                      onChainCreateTx: receipt.hash,
                      updatedAt: serverTimestamp(),
                    });

                    setCreateResult({ batchId, metadataHash: hash, txHash: receipt.hash });
                    setSelectedBatchId(batchId);
                    setTransferBatchId(batchId);
                    setVerifyBatchId(batchId);
                    setNotice("Batch created on-chain and stored in Firebase.");
                  } catch (e) {
                    setError(String(e?.message ?? e));
                  }
                }}
              >
                Create batch
              </button>
              {!walletAddress ? <div className="muted">Connect wallet to create.</div> : null}
              {!createMetadata ? <div className="muted">Invalid JSON.</div> : null}
            </div>

            {createResult ? <pre className="pre">{JSON.stringify(createResult, null, 2)}</pre> : null}
          </section>

          <section className="card">
            <div className="cardHeader">
              <h2>Selected batch</h2>
              <div className="cardHeaderHint mono">{selectedBatch ? selectedBatch.batchId : "—"}</div>
            </div>
            {selectedBatch ? (
              <div className="detailsGrid">
                <div>
                  <div className="fieldLabel">Product</div>
                  <div className="fieldValue">{selectedBatch.metadata?.productName ?? "—"}</div>
                </div>
                <div>
                  <div className="fieldLabel">Lot</div>
                  <div className="fieldValue mono">{selectedBatch.metadata?.lot ?? "—"}</div>
                </div>
                <div className="span2">
                  <div className="fieldLabel">Metadata hash (off-chain)</div>
                  <div className="fieldValue mono">{selectedBatch.metadataHash}</div>
                </div>
              </div>
            ) : (
              <div className="empty">Pick a batch from the left.</div>
            )}
          </section>

          <section className="card">
            <div className="cardHeader">
              <h2>Transfer custody</h2>
              <div className="cardHeaderHint">Requires current owner wallet to sign.</div>
            </div>
            <div className="row">
              <label className="label grow">
                Batch ID
                <input
                  className="input"
                  value={transferBatchId}
                  onChange={(e) => setTransferBatchId(e.target.value)}
                  placeholder="0x… (32 bytes)"
                />
              </label>
              <label className="label grow">
                To address
                <input
                  className="input"
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  placeholder="0x…"
                />
              </label>
            </div>
            <div className="row">
              <button
                className="btn"
                disabled={!walletAddress || !transferBatchId || !transferTo}
                onClick={async () => {
                  setError("");
                  setNotice("");
                  setTransferResult(null);
                  try {
                    const signerContract = await getPharmaContractWithSigner();
                    const tx = await signerContract.transferBatch(transferBatchId, transferTo);
                    const receipt = await tx.wait();

                    await updateDoc(doc(db, "batches", transferBatchId), {
                      lastTransferTx: receipt.hash,
                      updatedAt: serverTimestamp(),
                    });

                    setTransferResult({ txHash: receipt.hash });
                    setNotice("Transfer submitted and confirmed.");
                  } catch (e) {
                    setError(String(e?.message ?? e));
                  }
                }}
              >
                Transfer
              </button>
            </div>
            {transferResult ? <pre className="pre">{JSON.stringify(transferResult, null, 2)}</pre> : null}
          </section>

          <section className="card">
            <div className="cardHeader">
              <h2>Verify integrity</h2>
              <div className="cardHeaderHint">Reads the contract and compares hashes.</div>
            </div>
            <div className="row">
              <label className="label grow">
                Batch ID
                <input
                  className="input"
                  value={verifyBatchId}
                  onChange={(e) => setVerifyBatchId(e.target.value)}
                  placeholder="0x… (32 bytes)"
                />
              </label>
              <button
                className="btn secondary"
                disabled={!verifyBatchId}
                onClick={async () => {
                  setError("");
                  setNotice("");
                  setVerifyResult(null);
                  try {
                    const contract = await getPharmaContractReadOnly();
                    const [manufacturer, currentOwner, createdAt, recalled, onChainHash] =
                      await contract.getBatch(verifyBatchId);

                    const batch = batches.find((b) => b.batchId === verifyBatchId) ?? null;
                    const offChainHash = batch?.metadataHash ?? null;
                    const ok = offChainHash ? onChainHash === offChainHash : null;

                    setVerifyResult({
                      batchId: verifyBatchId,
                      onChain: {
                        manufacturer,
                        currentOwner,
                        createdAt: Number(createdAt),
                        recalled,
                        metadataHash: onChainHash,
                      },
                      firebase: batch
                        ? {
                            metadataHash: offChainHash,
                            metadata: batch.metadata ?? null,
                          }
                        : null,
                      integrity: ok,
                    });

                    if (batch) {
                      await updateDoc(doc(db, "batches", verifyBatchId), {
                        integrity: ok,
                        lastVerifiedAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });
                    }
                    setNotice(ok === true ? "Integrity OK." : ok === false ? "Hash mismatch!" : "No Firebase record to compare.");
                  } catch (e) {
                    setError(String(e?.message ?? e));
                  }
                }}
              >
                Verify
              </button>
            </div>
            {verifyResult ? <pre className="pre">{JSON.stringify(verifyResult, null, 2)}</pre> : null}
          </section>
        </main>
      </div>
    </div>
  );
}

export default App;
