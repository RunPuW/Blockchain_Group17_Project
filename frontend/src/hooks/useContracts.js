import { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';

const FUNDME_ABI = [
  "function fund() payable",
  "function getFund() external",
  "function refund() external",
  "function owner() view returns (address)",
  "function fundersToAmount(address) view returns (uint256)",
  "function getFundSuccess() view returns (bool)",
  "function transferOwnership(address newOwner)",
  "function setErc20Addr(address _erc20Addr)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

const FUNDTOKEN_ABI = [
  "function mint(uint256 amountToMint)",
  "function claim(uint256 amountToClaim)",
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)"
];

const AVATAR_NFT_ABI = [
  "function mint(address to, string memory tokenURI) returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function tokensOfOwner(address owner) view returns (uint256[])",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function approve(address to, uint256 tokenId)",
  "function getApproved(uint256 tokenId) view returns (address)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
];

const MARKETPLACE_ABI = [
  "function listItem(address nft, uint256 tokenId, address payToken, uint256 price)",
  "function buyItem(address nft, uint256 tokenId)",
  "function cancelListing(address nft, uint256 tokenId)",
  "function getListing(address nft, uint256 tokenId) view returns (tuple(address seller, address nft, uint256 tokenId, address payToken, uint256 price, bool active))",
  "function getListings(address nft, uint256[] tokenIds) view returns (tuple(address seller, address nft, uint256 tokenId, address payToken, uint256 price, bool active)[])",
  "event ItemListed(address indexed seller, address indexed nft, uint256 indexed tokenId, address payToken, uint256 price)",
  "event ItemSold(address indexed buyer, address indexed seller, address indexed nft, uint256 tokenId, address payToken, uint256 price)"
];

const CONTRACTS = {
  FUNDME_ADDRESS: '0xFDFFB1088b22135f900BF5D46A26870E88b23ACF',
  FUNDTOKEN_ADDRESS: '0xfC90b112F10A2D301D85fBE1e1c0d485e5Cd9c2C',
  AVATAR_NFT_ADDRESS: '0x9C77456d7FBF13a68563A5b01B3D580447D89F53',
  MARKETPLACE_ADDRESS: '0xd4C1FF022035CEf9c9DC7C78935E0f12387e1851',
};

export function useContracts(provider, signer, account) {
  const [contracts, setContracts] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!signer) {
      setContracts({});
      return;
    }

    try {
      const fundMe = new ethers.Contract(CONTRACTS.FUNDME_ADDRESS, FUNDME_ABI, signer);
      const fundToken = new ethers.Contract(CONTRACTS.FUNDTOKEN_ADDRESS, FUNDTOKEN_ABI, signer);
      const avatarNFT = new ethers.Contract(CONTRACTS.AVATAR_NFT_ADDRESS, AVATAR_NFT_ABI, signer);
      const marketplace = new ethers.Contract(CONTRACTS.MARKETPLACE_ADDRESS, MARKETPLACE_ABI, signer);

      setContracts({ fundMe, fundToken, avatarNFT, marketplace });
      console.log('合约实例创建成功');
    } catch (error) {
      console.error('创建合约实例失败:', error);
    }
  }, [signer]);

  return { contracts, isLoading };
}

export function useFundMe(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [balance, setBalance] = useState('0');
  const [myContribution, setMyContribution] = useState('0');
  const [isOwner, setIsOwner] = useState(false);
  const [getFundSuccess, setGetFundSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchBalance = async () => {
    if (!provider) return;
    try {
      const bal = await provider.getBalance(CONTRACTS.FUNDME_ADDRESS);
      setBalance(ethers.formatEther(bal));
    } catch (error) {
      console.error('获取余额失败:', error);
    }
  };

  const fetchMyContribution = async () => {
    if (!contracts.fundMe || !account) return;
    try {
      const amount = await contracts.fundMe.fundersToAmount(account);
      setMyContribution(ethers.formatEther(amount));
    } catch (error) {
      console.error('获取贡献失败:', error);
    }
  };

  const checkOwner = async () => {
    if (!contracts.fundMe || !account) return;
    try {
      const owner = await contracts.fundMe.owner();
      setIsOwner(owner.toLowerCase() === account.toLowerCase());
    } catch (error) {
      console.error('检查所有者失败:', error);
    }
  };

  const checkGetFundSuccess = async () => {
    if (!contracts.fundMe) return;
    try {
      const success = await contracts.fundMe.getFundSuccess();
      setGetFundSuccess(success);
    } catch (error) {
      console.error('检查提取状态失败:', error);
    }
  };

  const fund = async (amount) => {
    if (!contracts.fundMe) throw new Error('合约未初始化');
    if (!amount || parseFloat(amount) <= 0) throw new Error('请输入有效的金额');

    setIsLoading(true);
    try {
      console.log('准备资助:', amount, 'ETH');
      const tx = await contracts.fundMe.fund({
        value: ethers.parseEther(amount),
        gasLimit: 200000
      });
      
      console.log('交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchBalance();
      await fetchMyContribution();
      
      return receipt;
    } catch (error) {
      console.error('资助失败:', error);
      
      let errorMessage = '资助失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = '账户余额不足';
      } else if (error.message.includes('You need to spend more ETH')) {
        errorMessage = '投资金额不足，至少需要 1 USD 等值的 ETH';
      } else if (error.message.includes('window is close')) {
        errorMessage = '众筹窗口已关闭';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const withdraw = async () => {
    if (!contracts.fundMe) throw new Error('合约未初始化');
    if (!isOwner) throw new Error('只有合约所有者可以提取');

    setIsLoading(true);
    try {
      console.log('准备提取');
      const tx = await contracts.fundMe.getFund({ 
        gasLimit: 200000 
      });
      console.log('交易已提交:', tx.hash);
      
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchBalance();
      await checkGetFundSuccess();
      
      return receipt;
    } catch (error) {
      console.error('提取失败:', error);
      
      let errorMessage = '提取失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('window is not close')) {
        errorMessage = '众筹窗口尚未关闭，无法提取';
      } else if (error.message.includes('Target is not reached')) {
        errorMessage = '未达到目标金额，无法提取';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const refund = async () => {
    if (!contracts.fundMe) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      console.log('准备退款');
      const tx = await contracts.fundMe.refund({ 
        gasLimit: 200000 
      });
      console.log('交易已提交:', tx.hash);
      
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchBalance();
      await fetchMyContribution();
      
      return receipt;
    } catch (error) {
      console.error('退款失败:', error);
      
      let errorMessage = '退款失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('window is not close')) {
        errorMessage = '众筹窗口尚未关闭，无法退款';
      } else if (error.message.includes('Target is reached')) {
        errorMessage = '已达到目标金额，无法退款';
      } else if (error.message.includes('there is no fund for you')) {
        errorMessage = '您没有可退款的金额';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.fundMe) {
      fetchBalance();
      checkGetFundSuccess();
      if (account) {
        fetchMyContribution();
        checkOwner();
      }
    }
  }, [contracts.fundMe, account]);

  useEffect(() => {
    if (!contracts.fundMe) return;
    
    const interval = setInterval(() => {
      fetchBalance();
      if (account) {
        fetchMyContribution();
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [contracts.fundMe, account]);

  return {
    balance,
    myContribution,
    isOwner,
    getFundSuccess,
    fund,
    withdraw,
    refund,
    refresh: () => {
      fetchBalance();
      fetchMyContribution();
      checkGetFundSuccess();
    },
    isLoading
  };
}

export function useFundToken(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  
  const [balance, setBalance] = useState('0');
  const [availableToMint, setAvailableToMint] = useState('0');
  const [tokenInfo, setTokenInfo] = useState({ 
    name: 'FundTokenERC20', 
    symbol: 'FT', 
    decimals: 18 
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isFundSuccess, setIsFundSuccess] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);

  const fetchBalance = useCallback(async () => {
    if (!contracts.fundToken || !account) return;
    
    try {
      const bal = await contracts.fundToken.balanceOf(account);
      const formattedBalance = ethers.formatEther(bal);
      setBalance(formattedBalance);
      console.log('代币余额:', formattedBalance, 'FT');
    } catch (error) {
      console.error('获取代币余额失败:', error);
      setBalance('0');
    }
  }, [contracts.fundToken, account]);

  const fetchAvailableToMint = useCallback(async () => {
    if (!contracts.fundMe || !account) return;
    
    try {
      const amount = await contracts.fundMe.fundersToAmount(account);
      const formattedAmount = ethers.formatEther(amount);
      setAvailableToMint(formattedAmount);
      console.log('可铸造金额:', formattedAmount, 'ETH');
    } catch (error) {
      console.error('获取可铸造金额失败:', error);
      setAvailableToMint('0');
    }
  }, [contracts.fundMe, account]);

  const fetchTokenInfo = useCallback(async () => {
    if (!contracts.fundToken) return;
    
    try {
      const [name, symbol, decimals] = await Promise.all([
        contracts.fundToken.name(),
        contracts.fundToken.symbol(),
        contracts.fundToken.decimals()
      ]);
      
      const info = { 
        name, 
        symbol, 
        decimals: Number(decimals) 
      };
      
      setTokenInfo(info);
      console.log('代币信息:', info);
    } catch (error) {
      console.error('获取代币信息失败:', error);
    }
  }, [contracts.fundToken]);

  const checkFundSuccess = useCallback(async () => {
    if (!contracts.fundMe) return false;
    
    try {
      const success = await contracts.fundMe.getFundSuccess();
      setIsFundSuccess(success);
      console.log('众筹状态:', success ? '成功' : '未完成');
      return success;
    } catch (error) {
      console.error('检查众筹状态失败:', error);
      setIsFundSuccess(false);
      return false;
    }
  }, [contracts.fundMe]);

  const mint = async (amount) => {
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    const amountToMint = parseFloat(amount);
    const available = parseFloat(availableToMint);
    
    if (available === 0) {
      throw new Error('你还没有可铸造的金额，请先参与众筹');
    }
    
    if (amountToMint > available) {
      throw new Error(`铸造数量不能超过可用金额 ${availableToMint} ETH`);
    }

    const fundSuccess = await checkFundSuccess();
    if (!fundSuccess) {
      throw new Error('众筹尚未成功，无法铸造代币');
    }

    setIsLoading(true);
    
    try {
      console.log('准备铸造代币');
      console.log('铸造数量:', amount, 'FT');
      console.log('接收地址:', account);
      
      const tx = await contracts.fundToken.mint(
        ethers.parseEther(amount.toString()),
        { gasLimit: 250000 }
      );
      
      console.log('铸造交易已提交');
      console.log('交易哈希:', tx.hash);
      
      const receipt = await tx.wait();
      
      console.log('交易已确认');
      console.log('区块号:', receipt.blockNumber);
      
      await Promise.all([
        fetchBalance(), 
        fetchAvailableToMint()
      ]);
      
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('铸造失败:', error);
      
      let errorMessage = '操作失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('you cannot mint this much of token')) {
        errorMessage = '铸造数量超过你的众筹贡献金额';
      } else if (error.message.includes('The FundMe is not completed yet')) {
        errorMessage = '众筹尚未成功，无法铸造代币';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = '账户余额不足以支付 gas 费用';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const claim = async (amount) => {
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    const amountToClaim = parseFloat(amount);
    const currentBalance = parseFloat(balance);
    
    if (currentBalance === 0) {
      throw new Error('你还没有任何代币可以兑换');
    }
    
    if (amountToClaim > currentBalance) {
      throw new Error(`兑换数量不能超过当前余额 ${balance} FT`);
    }

    const fundSuccess = await checkFundSuccess();
    if (!fundSuccess) {
      throw new Error('众筹尚未成功，无法兑换代币');
    }

    setIsLoading(true);
    
    try {
      console.log('准备兑换代币');
      console.log('兑换数量:', amount, 'FT');
      
      const tx = await contracts.fundToken.claim(
        ethers.parseEther(amount.toString()),
        { gasLimit: 200000 }
      );
      
      console.log('兑换交易已提交');
      console.log('交易哈希:', tx.hash);
      
      const receipt = await tx.wait();
      
      console.log('交易已确认');
      console.log('区块号:', receipt.blockNumber);
      
      await fetchBalance();
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('兑换失败:', error);
      
      let errorMessage = '操作失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('You donnot have enought ERC20 tokens')) {
        errorMessage = '代币余额不足';
      } else if (error.message.includes('The FundMe is not completed yet')) {
        errorMessage = '众筹尚未成功，无法兑换';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = '账户余额不足以支付 gas 费用';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const transfer = async (toAddress, amount) => {
    if (!contracts.fundToken) {
      throw new Error('合约未初始化，请先连接钱包');
    }
    
    if (!account) {
      throw new Error('请先连接钱包');
    }
    
    if (!toAddress) {
      throw new Error('请输入接收地址');
    }
    
    if (!ethers.isAddress(toAddress)) {
      throw new Error('请输入有效的以太坊地址');
    }
    
    if (toAddress.toLowerCase() === account.toLowerCase()) {
      throw new Error('不能转账给自己');
    }
    
    if (!amount || parseFloat(amount) <= 0) {
      throw new Error('请输入有效的金额');
    }

    const amountToTransfer = parseFloat(amount);
    const currentBalance = parseFloat(balance);
    
    if (currentBalance === 0) {
      throw new Error('你还没有任何代币可以转账');
    }
    
    if (amountToTransfer > currentBalance) {
      throw new Error(`转账数量不能超过当前余额 ${balance} FT`);
    }

    setIsLoading(true);
    
    try {
      console.log('准备转账代币');
      console.log('转账数量:', amount, 'FT');
      console.log('接收地址:', toAddress);
      
      const tx = await contracts.fundToken.transfer(
        toAddress,
        ethers.parseEther(amount.toString()),
        { gasLimit: 100000 }
      );
      
      console.log('转账交易已提交');
      console.log('交易哈希:', tx.hash);
      
      const receipt = await tx.wait();
      
      console.log('交易已确认');
      console.log('区块号:', receipt.blockNumber);
      
      await fetchBalance();
      setLastUpdate(new Date());
      
      return receipt;
      
    } catch (error) {
      console.error('转账失败:', error);
      
      let errorMessage = '操作失败';
      if (error.code === 'ACTION_REJECTED') {
        errorMessage = '用户取消了交易';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = '余额不足';
      } else if (error.message.includes('ERC20: transfer amount exceeds balance')) {
        errorMessage = '转账金额超过余额';
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const refresh = useCallback(async () => {
    console.log('刷新代币数据');
    
    try {
      await Promise.all([
        fetchBalance(),
        fetchAvailableToMint(),
        fetchTokenInfo(),
        checkFundSuccess()
      ]);
      
      setLastUpdate(new Date());
      console.log('数据刷新完成');
      
    } catch (error) {
      console.error('刷新数据失败:', error);
    }
  }, [fetchBalance, fetchAvailableToMint, fetchTokenInfo, checkFundSuccess]);

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatAmount = (amount, decimals = 4) => {
    const num = parseFloat(amount);
    if (isNaN(num)) return '0';
    return num.toFixed(decimals);
  };

  useEffect(() => {
    if (!contracts.fundToken || !account) return;

    console.log('开始监听代币转账事件');

    const filterTo = contracts.fundToken.filters.Transfer(null, account);
    const handleTransferIn = (from, to, amount, event) => {
      console.log('收到代币转账:');
      console.log('从:', from);
      console.log('金额:', ethers.formatEther(amount), 'FT');
      console.log('交易:', event.log.transactionHash);
      
      fetchBalance();
    };

    const filterFrom = contracts.fundToken.filters.Transfer(account, null);
    const handleTransferOut = (from, to, amount, event) => {
      console.log('发送代币转账:');
      console.log('到:', to);
      console.log('金额:', ethers.formatEther(amount), 'FT');
      console.log('交易:', event.log.transactionHash);
      
      fetchBalance();
    };

    contracts.fundToken.on(filterTo, handleTransferIn);
    contracts.fundToken.on(filterFrom, handleTransferOut);

    return () => {
      console.log('停止监听代币转账事件');
      contracts.fundToken.off(filterTo, handleTransferIn);
      contracts.fundToken.off(filterFrom, handleTransferOut);
    };
  }, [contracts.fundToken, account, fetchBalance]);

  useEffect(() => {
    if (contracts.fundToken && contracts.fundMe && account) {
      console.log('初始化 FundToken Hook');
      refresh();
    }
  }, [contracts.fundToken, contracts.fundMe, account, refresh]);

  return { 
    balance,
    availableToMint,
    tokenInfo,
    isLoading,
    isFundSuccess,
    lastUpdate,
    mint,
    claim,
    transfer,
    checkFundSuccess,
    refresh,
    fetchBalance,
    fetchAvailableToMint,
    formatAddress,
    formatAmount
  };
}

export function useNFT(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [myNFTs, setMyNFTs] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchMyNFTs = async () => {
  if (!contracts.avatarNFT || !account) return;
  
  setIsLoading(true);
    try {
      const tokenIds = await contracts.avatarNFT.tokensOfOwner(account);
      
      const nfts = [];
      for (let tokenId of tokenIds) {
        const tokenURI = await contracts.avatarNFT.tokenURI(tokenId);
        nfts.push({ tokenId: Number(tokenId), tokenURI });
      }
      
      setMyNFTs(nfts);
      console.log('我的 NFT:', nfts);
    } catch (error) {
      console.error('获取 NFT 失败:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const mint = async (tokenURI) => {
    if (!contracts.avatarNFT) throw new Error('合约未初始化');
    if (!account) throw new Error('请先连接钱包');

    setIsLoading(true);
    try {
      console.log('准备铸造 NFT, URI:', tokenURI);
      const tx = await contracts.avatarNFT.mint(account, tokenURI, {
        gasLimit: 300000
      });
      
      console.log('铸造交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchMyNFTs();
      return receipt;
    } catch (error) {
      console.error('铸造 NFT 失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const approve = async (tokenId) => {
    if (!contracts.avatarNFT) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.avatarNFT.approve(
        CONTRACTS.MARKETPLACE_ADDRESS,
        tokenId,
        { gasLimit: 100000 }
      );
      
      console.log('授权交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      return receipt;
    } catch (error) {
      console.error('授权失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.avatarNFT && account) {
      fetchMyNFTs();
    }
  }, [contracts.avatarNFT, account]);

  return { myNFTs, mint, approve, refresh: fetchMyNFTs, isLoading };
}

export function useMarketplace(provider, signer, account) {
  const { contracts } = useContracts(provider, signer, account);
  const [listings, setListings] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

const fetchListings = async () => {
  if (!contracts.marketplace || !contracts.avatarNFT) return;
  
  setIsLoading(true);
  try {
    console.log('开始获取市场列表');
    
    const totalSupply = await contracts.avatarNFT.totalSupply();
    console.log('NFT 总供应量:', Number(totalSupply));
    
    const activeListings = [];
    
    for (let tokenId = 1; tokenId <= Math.min(Number(totalSupply), 100); tokenId++) {
      try {
        const listing = await contracts.marketplace.getListing(CONTRACTS.AVATAR_NFT_ADDRESS, tokenId);
        
        if (listing.active && listing.price > 0) {
          let tokenURI = '';
          try {
            tokenURI = await contracts.avatarNFT.tokenURI(tokenId);
            console.log(`NFT #${tokenId} tokenURI:`, tokenURI);
          } catch (uriError) {
            console.error(`无法获取 NFT #${tokenId} 的 tokenURI:`, uriError);
          }
          
          activeListings.push({
            nftAddress: listing.nft,
            tokenId: Number(tokenId),
            seller: listing.seller,
            price: ethers.formatEther(listing.price),
            tokenURI: tokenURI
          });
          
          console.log(`添加 NFT #${tokenId} 到市场列表`);
        }
      } catch (error) {
        console.warn(`跳过 tokenId ${tokenId}`);
      }
    }
    
    setListings(activeListings);
    console.log('市场列表获取完成:', activeListings);
    
  } catch (error) {
    console.error('获取市场列表失败:', error);
  } finally {
    setIsLoading(false);
  }
};

  const listNFT = async (tokenId, price) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.marketplace.listItem(
        CONTRACTS.AVATAR_NFT_ADDRESS,
        tokenId,
        CONTRACTS.FUNDTOKEN_ADDRESS,
        ethers.parseEther(price),
        { gasLimit: 200000 }
      );
      
      console.log('挂单交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('挂单失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const buyNFT = async (nftAddress, tokenId, price) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');
    if (!contracts.fundToken) throw new Error('FundToken 合约未初始化');

    setIsLoading(true);
    try {
      const listing = await contracts.marketplace.getListing(nftAddress, tokenId);
      const priceInWei = listing.price;
      
      console.log('授权代币');
      const approveTx = await contracts.fundToken.approve(
        CONTRACTS.MARKETPLACE_ADDRESS,
        priceInWei,
        { gasLimit: 100000 }
      );
      await approveTx.wait();
      console.log('授权完成');
      
      const tx = await contracts.marketplace.buyItem(nftAddress, tokenId, {
        gasLimit: 300000
      });
      
      console.log('购买交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('购买失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const cancelListing = async (tokenId) => {
    if (!contracts.marketplace) throw new Error('合约未初始化');

    setIsLoading(true);
    try {
      const tx = await contracts.marketplace.cancelListing(
        CONTRACTS.AVATAR_NFT_ADDRESS,
        tokenId,
        { gasLimit: 150000 }
      );
      
      console.log('取消挂单交易已提交:', tx.hash);
      const receipt = await tx.wait();
      console.log('交易已确认');
      
      await fetchListings();
      return receipt;
    } catch (error) {
      console.error('取消挂单失败:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (contracts.marketplace) {
      fetchListings();
    }
  }, [contracts.marketplace]);

  useEffect(() => {
    if (!contracts.marketplace) return;
    
    const interval = setInterval(() => {
      fetchListings();
    }, 15000);

    return () => clearInterval(interval);
  }, [contracts.marketplace]);

  return { 
    listings, 
    listNFT, 
    buyNFT, 
    cancelListing, 
    refresh: fetchListings, 
    isLoading 
  };
}