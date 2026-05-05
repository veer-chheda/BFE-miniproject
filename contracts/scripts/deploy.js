import hre from "hardhat";

async function main() {
  const PharmaSupplyChain = await hre.ethers.getContractFactory(
    "PharmaSupplyChain",
  );
  const contract = await PharmaSupplyChain.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(address);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

