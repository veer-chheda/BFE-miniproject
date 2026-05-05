// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * Minimal custody + provenance registry for pharmaceutical batches.
 *
 * - Each batch is identified by a bytes32 batchId (e.g. keccak256(manufacturer + lot + timestamp)).
 * - Rich metadata (product details, documents, IoT logs) should live off-chain;
 *   this contract anchors an immutable metadata hash per batch for integrity.
 */
contract PharmaSupplyChain {
    enum Role {
        None,
        Manufacturer,
        Distributor,
        Retailer,
        Regulator
    }

    struct Batch {
        address manufacturer;
        address currentOwner;
        uint64 createdAt;
        bool recalled;
        bytes32 metadataHash; // hash of off-chain metadata JSON
    }

    mapping(bytes32 => Batch) private batches;
    mapping(address => Role) public roles;

    event RoleGranted(address indexed account, Role role);
    event BatchCreated(
        bytes32 indexed batchId,
        address indexed manufacturer,
        address indexed owner,
        bytes32 metadataHash
    );
    event BatchTransferred(
        bytes32 indexed batchId,
        address indexed from,
        address indexed to
    );
    event MetadataHashUpdated(bytes32 indexed batchId, bytes32 metadataHash);
    event Recalled(bytes32 indexed batchId, bool recalled);

    error NotAuthorized();
    error BatchAlreadyExists();
    error BatchNotFound();
    error NotCurrentOwner();

    modifier onlyRegulator() {
        if (roles[msg.sender] != Role.Regulator) revert NotAuthorized();
        _;
    }

    modifier batchExists(bytes32 batchId) {
        if (batches[batchId].createdAt == 0) revert BatchNotFound();
        _;
    }

    constructor() {
        // For local dev: deployer starts as regulator/admin.
        roles[msg.sender] = Role.Regulator;
        emit RoleGranted(msg.sender, Role.Regulator);
    }

    function grantRole(address account, Role role) external onlyRegulator {
        roles[account] = role;
        emit RoleGranted(account, role);
    }

    function createBatch(bytes32 batchId, bytes32 metadataHash) external {
        if (roles[msg.sender] != Role.Manufacturer) revert NotAuthorized();
        if (batches[batchId].createdAt != 0) revert BatchAlreadyExists();

        batches[batchId] = Batch({
            manufacturer: msg.sender,
            currentOwner: msg.sender,
            createdAt: uint64(block.timestamp),
            recalled: false,
            metadataHash: metadataHash
        });

        emit BatchCreated(batchId, msg.sender, msg.sender, metadataHash);
    }

    function transferBatch(bytes32 batchId, address to) external batchExists(batchId) {
        Batch storage b = batches[batchId];
        if (b.currentOwner != msg.sender) revert NotCurrentOwner();
        if (to == address(0)) revert NotAuthorized();

        b.currentOwner = to;
        emit BatchTransferred(batchId, msg.sender, to);
    }

    function setMetadataHash(bytes32 batchId, bytes32 metadataHash)
        external
        batchExists(batchId)
    {
        Batch storage b = batches[batchId];

        // Manufacturer can update (e.g. append documents) until batch is recalled.
        // Regulator can always update in case of enforcement.
        if (msg.sender != b.manufacturer && roles[msg.sender] != Role.Regulator) {
            revert NotAuthorized();
        }
        if (b.recalled && roles[msg.sender] != Role.Regulator) revert NotAuthorized();

        b.metadataHash = metadataHash;
        emit MetadataHashUpdated(batchId, metadataHash);
    }

    function setRecalled(bytes32 batchId, bool recalled) external onlyRegulator batchExists(batchId) {
        batches[batchId].recalled = recalled;
        emit Recalled(batchId, recalled);
    }

    function getBatch(bytes32 batchId)
        external
        view
        batchExists(batchId)
        returns (
            address manufacturer,
            address currentOwner,
            uint64 createdAt,
            bool recalled,
            bytes32 metadataHash
        )
    {
        Batch storage b = batches[batchId];
        return (b.manufacturer, b.currentOwner, b.createdAt, b.recalled, b.metadataHash);
    }
}

