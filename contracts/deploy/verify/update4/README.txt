Update 4, clay blocks (in use 2026-12-11 to 2026-12-17, kept as the fallback of update 5)
Contracts: KLabArt3D (src/KLabArt3D.sol:KLabArt3D), KLabRenderer3 (src/KLabRenderer3.sol:KLabRenderer3) and the KLabViewer2 it creates (src/KLabViewer2.sol:KLabViewer2)
Compiler: v0.8.28+commit.7893614a
Optimizer: on, 200 runs, viaIR, EVM cancun
Constructor argument of KLabArt3D: the background contract of the first art, 0xc5faded9412903ddd65b22737ab44c938c7ae599.
Constructor argument of KLabRenderer3: the new KLabArt3D. KLabViewer2: none.
standard-input.json holds the update 4 sources (KLabRenderer3 and KLabViewer2 as in commit 6d800a3).
All three verified on Sourcify (exact_match, 2026-12-17); not submitted to Etherscan. Addresses in ../MAINNET.txt.
