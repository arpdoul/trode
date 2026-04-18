const express = require("express");
const { ethers } = require("ethers");
const path = require("path");

const app = express();

const ARC = {
  rpcUrl:   "https://rpc.testnet.arc.network",
  chainId:  5042002,
  explorer: "https://testnet.arcscan.app",
  USDC:     "0x3600000000000000000000000000000000000000",
  EURC:     "0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a",
};

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "function totalSupply() view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

const provider = new ethers.JsonRpcProvider(ARC.rpcUrl, {
  chainId: ARC.chainId,
  name: "Arc Testnet",
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  next();
});

// Network stats
app.get("/api/network", async (req, res) => {
  try {
    const [block, fee] = await Promise.all([
      provider.getBlockNumber(),
      provider.getFeeData(),
    ]);
    res.json({
      block,
      gasPrice: fee.gasPrice
        ? parseFloat(ethers.formatUnits(fee.gasPrice, "gwei")).toFixed(6)
        : "0.000100",
      chainId: ARC.chainId,
      network: "Arc Testnet",
    });
  } catch (e) {
    res.json({ error: e.message });
  }
});

// Wallet balances
app.get("/api/balance/:address", async (req, res) => {
  try {
    const addr = req.params.address;
    if (!ethers.isAddress(addr)) return res.json({ error: "Invalid address" });
    const usdc = new ethers.Contract(ARC.USDC, ERC20_ABI, provider);
    const eurc = new ethers.Contract(ARC.EURC, ERC20_ABI, provider);
    const [native, usdcBal, eurcBal] = await Promise.all([
      provider.getBalance(addr),
      usdc.balanceOf(addr),
      eurc.balanceOf(addr),
    ]);
    res.json({
      address: addr,
      native: parseFloat(ethers.formatUnits(native, 18)).toFixed(6),
      usdc:   parseFloat(ethers.formatUnits(usdcBal, 6)).toFixed(6),
      eurc:   parseFloat(ethers.formatUnits(eurcBal, 6)).toFixed(6),
    });
  } catch (e) {
    res.json({ error: e.message });
  }
});

// Token info
app.get("/api/token/:address", async (req, res) => {
  try {
    const addr = req.params.address;
    if (!ethers.isAddress(addr)) return res.json({ error: "Invalid address" });
    const token = new ethers.Contract(addr, ERC20_ABI, provider);
    const [name, symbol, supply] = await Promise.all([
      token.name(),
      token.symbol(),
      token.totalSupply(),
    ]);
    res.json({
      address: addr,
      name,
      symbol,
      totalSupply: ethers.formatUnits(supply, 18),
      explorer: ARC.explorer + "/address/" + addr,
    });
  } catch (e) {
    res.json({ error: e.message });
  }
});

// FX rates
app.get("/api/fx", (req, res) => {
  const base = {
    "USDC/EURC": 0.9182,
    "EURC/USDC": 1.0890,
    "USDC/GBPC": 0.7891,
    "USDC/JPYC": 154.23,
    "USDC/CADC": 1.3601,
  };
  const rates = {};
  for (const [pair, rate] of Object.entries(base)) {
    rates[pair] = (rate + (Math.random() - 0.5) * 0.002).toFixed(4);
  }
  res.json({ rates, timestamp: new Date().toISOString(), network: "Arc Testnet" });
});

// Send tokens
app.post("/api/send", async (req, res) => {
  const { to, amount, privateKey, token } = req.body;
  if (!to || !amount || !privateKey)
    return res.json({ error: "Missing required fields" });
  if (!ethers.isAddress(to))
    return res.json({ error: "Invalid recipient address" });
  try {
    const w          = new ethers.Wallet(privateKey, provider);
    const tokenAddr  = token === "EURC" ? ARC.EURC : ARC.USDC;
    const contract   = new ethers.Contract(tokenAddr, ERC20_ABI, w);
    const amtWei     = ethers.parseUnits(amount.toString(), 6);
    const tx         = await contract.transfer(to, amtWei);
    const receipt    = await tx.wait();
    res.json({ hash: tx.hash, block: receipt.blockNumber });
  } catch (e) {
    res.json({ error: e.message });
  }
});

// Catch-all: serve frontend
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log("-------------------------------------------");
  console.log("  TRODE  |  Arc Testnet  |  Chain 5042002");
  console.log("  Server running on port " + PORT);
  console.log("-------------------------------------------");
});
