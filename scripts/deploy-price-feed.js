const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function waitForTransaction(tx, confirmations = 1, timeoutMs = 120000) {
  console.log(`等待交易确认 (最多等待 ${timeoutMs / 1000} 秒)...`);
  const startTime = Date.now();

  return Promise.race([
    tx.wait(confirmations),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`交易确认超时 (${timeoutMs / 1000}秒)`)),
        timeoutMs
      )
    ),
  ]).catch(async (error) => {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    if (error.message.includes("超时")) {
      console.log(`等待了 ${elapsed} 秒仍未确认`);
      console.log(`交易 hash: ${tx.hash}`);
      
      try {
        const receipt = await hre.ethers.provider.getTransactionReceipt(tx.hash);
        if (receipt) {
          console.log(`交易已确认！区块: ${receipt.blockNumber}`);
          return receipt;
        } else {
          console.log(`交易仍在 pending 状态`);
        }
      } catch (checkError) {
        console.error(`检查交易状态失败:`, checkError.message);
      }

      throw new Error(`交易 ${tx.hash} 确认超时，请手动检查 Etherscan`);
    }

    throw error;
  });
}

async function main() {
  console.log("开始部署 MultiCryptoPriceFeed 合约...");

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  const net = await hre.ethers.provider.getNetwork();

  console.log("部署账户:", deployer.address);
  console.log("当前网络:", net.name, "chainId =", net.chainId.toString());
  console.log("账户余额:", hre.ethers.formatEther(balance), "ETH");

  if (balance === 0n) {
    throw new Error("账户余额为 0，请先获取测试币");
  }

  const feeData = await hre.ethers.provider.getFeeData();
  console.log(`Gas Price: ${hre.ethers.formatUnits(
    feeData.gasPrice || 0n,
    "gwei"
  )} Gwei`);

  const TX_TIMEOUT = 180000;

  console.log(`部署 MultiCryptoPriceFeed 合约...`);
  
  const ContractFactory = await hre.ethers.getContractFactory("MultiCryptoPriceFeed");
  const contract = await ContractFactory.deploy();
  const tx = contract.deploymentTransaction();

  console.log(`交易已发送: ${tx.hash}`);
  
  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId === 11155111n) {
    console.log(`Etherscan: https://sepolia.etherscan.io/tx/${tx.hash}`);
  }

  const receipt = await waitForTransaction(tx, 1, TX_TIMEOUT);

  if (!receipt || (receipt.status !== 1 && receipt.status !== 1n)) {
    console.error(`MultiCryptoPriceFeed 部署失败，receipt:`, receipt);
    throw new Error(`MultiCryptoPriceFeed 部署未成功`);
  }

  const address = await contract.getAddress();
  console.log(`MultiCryptoPriceFeed 部署成功`);
  console.log(`地址: ${address}`);
  console.log(`区块: ${receipt.blockNumber.toString()}`);
  console.log(`Gas: ${receipt.gasUsed.toString()}`);

  console.log("验证合约功能...");
  
  try {
    const owner = await contract.owner();
    console.log(`合约所有者: ${owner}`);
    
    if (owner.toLowerCase() === deployer.address.toLowerCase()) {
      console.log("所有者验证成功");
    }

    console.log("测试价格获取功能...");
    try {
      const [symbols, prices, decimals] = await contract.getAllPrices();
      console.log(`成功获取 ${symbols.length} 种加密货币价格:`);
      
      for (let i = 0; i < symbols.length; i++) {
        console.log(`   ${symbols[i]}: ${prices[i].toString()} (小数位: ${decimals[i]})`);
      }
    } catch (priceError) {
      console.log("获取价格数据失败（可能在测试网）:", priceError.message);
    }

  } catch (verifyError) {
    console.log("合约验证过程中出现错误:", verifyError.message);
  }

  console.log("MultiCryptoPriceFeed 合约部署完成");
  console.log("合约地址:");
  console.log(`${address}`);
  
  if (net.chainId === 11155111n) {
    console.log("Etherscan 链接:");
    console.log(`https://sepolia.etherscan.io/address/${address}`);
    
    console.log("验证合约命令:");
    console.log(`npx hardhat verify --network sepolia ${address}`);
  }
  
  console.log("请记下合约地址，用于前端集成:");
  console.log(`${address}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("部署失败:", error.message);
    if (error.stack) {
      console.error("错误堆栈:", error.stack);
    }
    process.exit(1);
  });