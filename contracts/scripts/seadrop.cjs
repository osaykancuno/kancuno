// A drop exactly like those OpenSea Studio makes (2026-12): a small copy that points to OpenSea's own token
// contract, minted through SeaDrop. For rehearsals on a local copy of mainnet only.
const { ethers } = require('hardhat')
const SEADROP = '0x00005EA00Ac477B1030CE78506496e8C2dE24bf5', FEES = '0x0000a26b00c1F0DF003000390027140000fAa719'
const TOKEN = '0x09a26fc8fcef18192e267d7a6da9dfb4be81dd6a' // ERC721SeaDropCloneable
const VALIDATOR = '0x721C008fdff27BF06E7E123956E2Fe03B63342e3' // Limit Break's: a drop sets it to enforce creator earnings
const PRICE = ethers.parseEther('0.0024')
const PASS = ['function ownerOf(uint256) view returns (address)', 'function balanceOf(address) view returns (uint256)', 'function totalSupply() view returns (uint256)', 'function setTransferValidator(address)', 'function safeTransferFrom(address,address,uint256,bytes)', 'function transferFrom(address,address,uint256)',
  'function initialize(string,string,address[],address)',
  'function multiConfigure((uint256 maxSupply,string baseURI,string contractURI,address seaDropImpl,(uint80 mintPrice,uint48 startTime,uint48 endTime,uint16 maxTotalMintableByWallet,uint16 feeBps,bool restrictFeeRecipients) publicDrop,string dropURI,(bytes32 merkleRoot,string[] publicKeyURIs,string allowListURI) allowListData,address creatorPayoutAddress,bytes32 provenanceHash,address[] allowedFeeRecipients,address[] disallowedFeeRecipients,address[] allowedPayers,address[] disallowedPayers,address[] tokenGatedAllowedNftTokens,(uint80,uint16,uint48,uint48,uint8,uint32,uint16,bool)[] tokenGatedDropStages,address[] disallowedTokenGatedAllowedNftTokens,address[] signers,(uint80,uint24,uint40,uint40,uint40,uint16,uint16)[] signedMintValidationParams,address[] disallowedSigners) config)']

/** The K1N0 Pass as the user will set it up: 8,361 passes at 0.0024 ETH, ten for each wallet, open now */
async function makeDrop(owner) {
  const made = await (await owner.sendTransaction({ data: '0x3d602d80600a3d3981f3363d3d373d3d3d363d73' + TOKEN.slice(2) + '5af43d82803e903d91602b57fd5bf3' })).wait()
  const pass = await ethers.getContractAt(PASS, made.contractAddress), now = (await ethers.provider.getBlock('latest')).timestamp, none = []
  await (await pass.connect(owner).initialize('K1N0 Pass', 'K1N0PASS', [SEADROP], owner.address)).wait()
  await (await pass.connect(owner).multiConfigure({
    maxSupply: 8361, baseURI: 'ipfs://pass', contractURI: '', seaDropImpl: SEADROP, dropURI: '', provenanceHash: ethers.ZeroHash, creatorPayoutAddress: owner.address,
    publicDrop: { mintPrice: PRICE, startTime: now - 60, endTime: now + 90 * 86400, maxTotalMintableByWallet: 10, feeBps: 1000, restrictFeeRecipients: true },
    allowListData: { merkleRoot: ethers.ZeroHash, publicKeyURIs: none, allowListURI: '' }, allowedFeeRecipients: [FEES], disallowedFeeRecipients: none, allowedPayers: none, disallowedPayers: none,
    tokenGatedAllowedNftTokens: none, tokenGatedDropStages: none, disallowedTokenGatedAllowedNftTokens: none, signers: none, signedMintValidationParams: none, disallowedSigners: none,
  })).wait()
  return pass
}
/** `who` buys `n` passes, as on the drop's page */
const buy = async (pass, who, n) => (await (await ethers.getContractAt(['function mintPublic(address,address,address,uint256) payable'], SEADROP)).connect(who).mintPublic(await pass.getAddress(), FEES, ethers.ZeroAddress, n, { value: PRICE * BigInt(n) })).wait()
module.exports = { VALIDATOR, PASS, makeDrop, buy }
