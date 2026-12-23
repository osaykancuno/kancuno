require('@nomicfoundation/hardhat-ethers')
require('@nomicfoundation/hardhat-chai-matchers')
const { extendProvider } = require('hardhat/config')
const { ProviderWrapper } = require('hardhat/plugins')

// The simulated network keeps every step of a call until Node cleans up, and Node does not see how much that is:
// drawing K1N0s again and again reached 16 GB, all a CI machine has. After each heavy call: clean up.
require('v8').setFlagsFromString('--expose-gc')
const clean = require('vm').runInNewContext('gc')
class Tidy extends ProviderWrapper {
  async request(args) {
    const t = performance.now()
    try { return await this._wrappedProvider.request(args) } finally { if (performance.now() - t > 60) setImmediate(clean) }
  }
}
extendProvider((provider, _config, network) => (network === 'hardhat' ? new Tidy(provider) : provider))

/** THE K.LAB contracts. `npm test` runs the suite on Hardhat's in-process network. */
module.exports = {
  solidity: {
    version: '0.8.28',
    settings: { viaIR: true, optimizer: { enabled: true, runs: 200 }, evmVersion: 'cancun' },
  },
  paths: { sources: './src', tests: './test', cache: './cache', artifacts: './artifacts' },
  networks: {
    // FORK_URL: rehearse on a local copy of mainnet (scripts/renderer2-fork-check.cjs); nothing is sent to mainnet
    hardhat: { blockGasLimit: 60_000_000, chainId: process.env.HH_CHAIN_ID ? Number(process.env.HH_CHAIN_ID) : 31337, ...(process.env.FORK_URL ? { forking: { url: process.env.FORK_URL } } : {}) },
    // test runs only: a throwaway key in KLAB_TEST_KEY (never a real wallet, never mainnet)
    sepolia: { url: 'https://ethereum-sepolia-rpc.publicnode.com', chainId: 11155111, gas: 15_000_000, gasPrice: 20_000_000 /* 0.02 gwei: Sepolia's base fee is near zero */, accounts: process.env.KLAB_TEST_KEY ? [process.env.KLAB_TEST_KEY] : [] },
  },
}
