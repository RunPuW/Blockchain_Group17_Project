import { useState, useEffect } from 'react'
import useWallet from './hooks/useWallet'
import { useFundMe, useFundToken, useNFT, useMarketplace } from './hooks/useContracts'
import { MintNFT } from './components/MintNFT'
import { MyNFTs } from './components/MyNFTs'
import { MarketNFTs } from './components/MarketNFTs'

import './styles/nft-styles.css'
import './App-dark-theme.css'

import logo from './NFT Marketplace.png'
import titleImg from './title.png'
import img1 from './1.png'
import img2 from './2.png'
import img3 from './3.png'
import img4 from './4.png'
import img5 from './5.png'
import img6 from './6.png'
import coverBg from './Cover.jpg'

const SUPPORTED_CRYPTOS = [
  { symbol: 'BTC', name: 'Bitcoin' },
  { symbol: 'ETH', name: 'Ethereum' }, 
  { symbol: 'LINK', name: 'Chainlink' },
  { symbol: 'DAI', name: 'Dai Stablecoin' },
  { symbol: 'USDC', name: 'USD Coin' }
]

function App() {
  const { account, provider, signer, connect, disconnect, isConnecting, error } = useWallet()
  
  const fundMe = useFundMe(provider, signer, account)
  const fundToken = useFundToken(provider, signer, account)
  const nft = useNFT(provider, signer, account)
  const marketplace = useMarketplace(provider, signer, account)
  
  const [activeSection, setActiveSection] = useState(null)
  const [message, setMessage] = useState({ text: '', type: '' })
  const [currentView, setCurrentView] = useState('market')
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  
  const [fundAmount, setFundAmount] = useState('')
  const [mintAmount, setMintAmount] = useState('')
  const [listTokenId, setListTokenId] = useState('')
  const [listPrice, setListPrice] = useState('')

  const [cryptoPrices, setCryptoPrices] = useState({})
  const [priceLoading, setPriceLoading] = useState(false)
  const [lastPriceUpdate, setLastPriceUpdate] = useState(null)
  const [networkError, setNetworkError] = useState(null)

  const showMessage = (text, type = 'success') => {
    setMessage({ text, type })
    setTimeout(() => setMessage({ text: '', type: '' }), 5000)
  }

  const handleFund = async (e) => {
    e.preventDefault()
    if (!fundAmount) {
      showMessage('请输入金额', 'error')
      return
    }
    
    try {
      await fundMe.fund(fundAmount)
      showMessage(`成功资助 ${fundAmount} ETH`, 'success')
      setFundAmount('')
    } catch (err) {
      showMessage(err.message || '资助失败', 'error')
    }
  }

  const handleWithdraw = async () => {
    try {
      await fundMe.withdraw()
      showMessage('提取成功', 'success')
    } catch (err) {
      showMessage(err.message || '提取失败', 'error')
    }
  }

  const handleMintToken = async (e) => {
    e.preventDefault()
    if (!mintAmount) {
      showMessage('请输入铸造数量', 'error')
      return
    }
    
    try {
      await fundToken.mint(mintAmount)
      showMessage(`成功铸造 ${mintAmount} FT`, 'success')
      setMintAmount('')
    } catch (err) {
      showMessage(err.message || '铸造失败', 'error')
    }
  }

  const handleMintSuccess = (receipt) => {
    console.log('NFT 铸造成功', receipt)
    showMessage('NFT 铸造成功', 'success')
    setRefreshTrigger(prev => prev + 1)
    setActiveSection('mynft')
  }

  const handlePurchaseSuccess = (receipt, listing) => {
    console.log('NFT 购买成功', receipt)
    showMessage('NFT 购买成功', 'success')
    setRefreshTrigger(prev => prev + 1)
  }

  const formatUnits = (value, decimals) => {
    let valueStr = value.toString()
    const isNegative = valueStr.startsWith('-')
    if (isNegative) {
      valueStr = valueStr.substring(1)
    }
    
    while (valueStr.length <= decimals) {
      valueStr = '0' + valueStr
    }
    
    const insertPosition = valueStr.length - decimals
    const result = valueStr.substring(0, insertPosition) + '.' + valueStr.substring(insertPosition)
    
    return parseFloat(isNegative ? '-' + result : result)
  }

  const fetchCryptoPrices = async () => {
    setPriceLoading(true)
    setNetworkError(null)
    
    try {
      if (!provider) {
        throw new Error('请先连接 MetaMask 钱包')
      }

      const ethersModule = await import('ethers')
      const ethers = ethersModule.default || ethersModule
      
      const priceContractAddress = '0x2459B75D36d922Abe81Fe4edFCfe69920699ca7C'
      
      const network = await provider.getNetwork()
      const currentChainId = Number(network.chainId)
      console.log('当前网络:', network.name, 'chainId:', currentChainId)

      if (currentChainId !== 11155111) {
        throw new Error(`请切换到 Sepolia 测试网\n当前网络: ${network.name} (Chain ID: ${currentChainId})`)
      }
      
      const priceContract = new ethers.Contract(
        priceContractAddress,
        [
          'function getAllPrices() view returns (string[] memory symbols, int[] memory prices, uint8[] memory decimalsArray)',
          'function getLatestPrice(uint8 currency) view returns (int)',
          'function owner() view returns (address)',
          'function testAllPriceFeeds() view returns (bool[] memory)',
          'function getChainId() view returns (uint256)',
          'function getSupportedCurrencies() view returns (string[] memory)'
        ],
        provider
      )
      
      try {
        const contractChainId = await priceContract.getChainId()
        const chainIdNum = Number(contractChainId)
        console.log('合约 Chain ID:', chainIdNum)

        if (chainIdNum !== 11155111) {
          throw new Error('合约部署在错误的网络上')
        }
      } catch (err) {
        console.error('无法访问合约:', err.message)
        throw new Error('合约地址无效或网络不匹配\n请确认合约已部署到 Sepolia 测试网')
      }
      
      try {
        const workingFeeds = await priceContract.testAllPriceFeeds()
        console.log('价格源状态:', workingFeeds)
        
        const allWorking = workingFeeds.every(status => status)
        if (!allWorking) {
          console.warn('部分价格源不可用:', workingFeeds)
        }
      } catch (err) {
        console.error('价格源测试失败:', err)
      }
      
      try {
        const supportedCurrencies = await priceContract.getSupportedCurrencies()
        console.log('合约支持的币种:', supportedCurrencies)
        
        const expectedSymbols = SUPPORTED_CRYPTOS.map(c => c.symbol)
        const matches = expectedSymbols.every(symbol => supportedCurrencies.includes(symbol))
        
        if (!matches) {
          console.warn('合约币种与前端配置不匹配')
          console.warn('前端期望:', expectedSymbols)
          console.warn('合约返回:', supportedCurrencies)
        }
      } catch (err) {
        console.error('获取支持币种失败:', err)
      }
      
      console.log('正在调用 getAllPrices()...')
      const result = await priceContract.getAllPrices()
      console.log('原始返回数据:', result)
      
      const [symbols, prices, decimals] = result
      console.log('解析后数据:', { 
        symbols: symbols, 
        prices: prices.map(p => p.toString()), 
        decimals: decimals.map(d => d.toString())
      })
      
      const formattedPrices = {}
      
      symbols.forEach((symbol, index) => {
        try {
          const rawPrice = prices[index]
          const rawDecimals = decimals[index]
          
          console.log(`处理 ${symbol}:`)
          console.log('- 原始价格:', rawPrice, '类型:', typeof rawPrice)
          console.log('- Decimals:', rawDecimals, '类型:', typeof rawDecimals)
          
          const decimalsValue = Number(rawDecimals)
          
          let priceValue
          
          if (typeof rawPrice === 'bigint') {
            priceValue = formatUnits(rawPrice, decimalsValue)
          } else {
            const priceBigInt = BigInt(rawPrice.toString())
            priceValue = formatUnits(priceBigInt, decimalsValue)
          }
          
          if (!priceValue || priceValue <= 0 || isNaN(priceValue)) {
            console.warn(`${symbol} 价格无效:`, priceValue)
            return
          }
          
          console.log(`${symbol}: $${priceValue.toFixed(2)} (decimals: ${decimalsValue})`)
          
          formattedPrices[symbol] = {
            price: priceValue,
            symbol: symbol,
            change: 0
          }
        } catch (err) {
          console.error(`处理 ${symbol} 价格时出错:`, err)
          console.error('错误堆栈:', err.stack)
        }
      })
      
      if (Object.keys(formattedPrices).length === 0) {
        throw new Error('没有获取到任何有效的价格数据')
      }
      
      setCryptoPrices(formattedPrices)
      setLastPriceUpdate(new Date())
      console.log('价格更新成功，共', Object.keys(formattedPrices).length, '个币种')
      showMessage(`价格更新成功 (${Object.keys(formattedPrices).length}个币种)`, 'success')
      
    } catch (error) {
      console.error('获取加密货币价格失败:', error)
      console.error('错误详情:', error.message)
      console.error('错误堆栈:', error.stack)
      
      setNetworkError(error.message)
      
      if (error.message.includes('Sepolia')) {
        showMessage('请切换到 Sepolia 测试网', 'error')
      } else if (error.message.includes('合约')) {
        showMessage('合约地址无效或未部署', 'error')
      } else if (error.message.includes('MetaMask') || error.message.includes('Provider')) {
        showMessage('请先连接 MetaMask 钱包', 'error')
      } else {
        showMessage(`${error.message}`, 'error')
      }
      
      const mockPrices = {
        BTC: { price: 91282.30, change: -0.83, symbol: 'BTC' },
        ETH: { price: 3078.47, change: 1.79, symbol: 'ETH' },
        LINK: { price: 13.46, change: -3.38, symbol: 'LINK' },
        DAI: { price: 1.00, change: 0.00, symbol: 'DAI' },
        USDC: { price: 1.00, change: 0.00, symbol: 'USDC' }
      }
      setCryptoPrices(mockPrices)
      setLastPriceUpdate(new Date())
    } finally {
      setPriceLoading(false)
    }
  }

  useEffect(() => {
    if (account && provider) {
      fetchCryptoPrices()
      const interval = setInterval(fetchCryptoPrices, 30000)
      return () => clearInterval(interval)
    }
  }, [provider, account])

  const handleListNFT = async (e) => {
    e.preventDefault()
    if (!listTokenId || !listPrice) {
      showMessage('请填写完整信息', 'error')
      return
    }
    
    try {
      showMessage('正在授权...', 'success')
      await nft.approve(listTokenId)
      
      showMessage('正在挂单...', 'success')
      await marketplace.listNFT(listTokenId, listPrice)
      
      showMessage(`Token #${listTokenId} 挂单成功`, 'success')
      setListTokenId('')
      setListPrice('')
    } catch (err) {
      showMessage(err.message || '挂单失败', 'error')
    }
  }

  const renderSectionContent = () => {
    if (!activeSection) return null

    switch (activeSection) {
      case 'fund':
        return (
          <div className="section-content">
            <h3>众筹</h3>
            <div className="info-box">
              <p>合约余额: <strong>{fundMe.balance} ETH</strong></p>
              <p>我的贡献: <strong>{fundMe.myContribution} ETH</strong></p>
            </div>
            
            <form onSubmit={handleFund} className="form">
              <div className="form-group">
                <label>资助金额 (ETH)</label>
                <input
                  type="number"
                  step="0.001"
                  value={fundAmount}
                  onChange={(e) => setFundAmount(e.target.value)}
                  placeholder="例如: 0.01"
                  disabled={fundMe.isLoading}
                />
              </div>
              <button type="submit" disabled={fundMe.isLoading || !fundAmount}>
                {fundMe.isLoading ? '处理中...' : '资助'}
              </button>
            </form>

            {fundMe.isOwner && (
              <>
                <button 
                  onClick={handleWithdraw} 
                  disabled={fundMe.isLoading}
                  className="withdraw-btn"
                >
                  {fundMe.isLoading ? '处理中...' : '提取资金（所有者）'}
                </button>

                <button 
                  onClick={async () => {
                    try {
                      const ethersModule = await import('ethers');
                      const ethers = ethersModule.default || ethersModule;
                      const fundMeABI = ['function setErc20Addr(address _erc20Addr)'];
                      const fundMeContract = new ethers.Contract(
                        '0xFf8c9f8A68893C09582882C7E64358f5f0f6A9fD',
                        fundMeABI,
                        signer
                      );
                      
                      showMessage('正在设置 ERC20 地址...', 'success');
                      const tx = await fundMeContract.setErc20Addr(
                        '0x3395b50eF537e611136D36E3e3BF4c446Fd93379',
                        { gasLimit: 100000 }
                      );
                      
                      await tx.wait();
                      showMessage('ERC20 地址设置成功', 'success');
                    } catch (err) {
                      console.error(err);
                      showMessage(err.message || '设置失败', 'error');
                    }
                  }}
                  disabled={fundMe.isLoading}
                  className="withdraw-btn"
                  style={{
                    background: 'linear-gradient(135deg, #48bb78 0%, #38a169 100%)',
                    marginTop: '1rem'
                  }}
                >
                  设置 ERC20 地址（首次）
                </button>
              </>
            )}

            {!fundMe.getFundSuccess && parseFloat(fundMe.myContribution) > 0 && (
              <button 
                onClick={async () => {
                  try {
                    await fundMe.refund();
                    showMessage('退款成功', 'success');
                  } catch (err) {
                    showMessage(err.message || '退款失败', 'error');
                  }
                }}
                disabled={fundMe.isLoading}
                className="refund-btn"
                style={{
                  background: 'linear-gradient(135deg, #ed8936 0%, #dd6b20 100%)',
                  marginTop: '1rem'
                }}
              >
                {fundMe.isLoading ? '处理中...' : '申请退款'}
              </button>
            )}
          </div>
        )

      case 'mint':
        return (
          <div className="section-content">
            <h3>铸造代币</h3>
            <div className="info-box">
              <p>我的 FT 余额: <strong>{fundToken.balance} FT</strong></p>
              <p>可铸造金额: <strong>{fundToken.availableToMint} ETH</strong></p>
            </div>
            
            <form onSubmit={handleMintToken} className="form">
              <div className="form-group">
                <label>铸造数量 (FT)</label>
                <input
                  type="number"
                  step="0.01"
                  value={mintAmount}
                  onChange={(e) => setMintAmount(e.target.value)}
                  placeholder="输入要铸造的 FT 数量"
                  disabled={fundToken.isLoading}
                />
              </div>
              <button type="submit" disabled={fundToken.isLoading || !mintAmount}>
                {fundToken.isLoading ? '铸造中...' : '铸造'}
              </button>
            </form>
          </div>
        )

      case 'upload':
        return (
          <MintNFT 
            provider={provider}
            signer={signer}
            account={account}
            onMintSuccess={handleMintSuccess}
          />
        )

      case 'market':
        return (
          <MarketNFTs 
            provider={provider}
            signer={signer}
            account={account}
            onPurchaseSuccess={handlePurchaseSuccess}
          />
        )

      case 'mynft':
        return (
          <MyNFTs 
            provider={provider}
            signer={signer}
            account={account}
            refreshTrigger={refreshTrigger}
          />
        )

      case 'list':
        return (
          <div className="section-content">
            <h3>挂单出售</h3>
            
            <form onSubmit={handleListNFT} className="form">
              <div className="form-group">
                <label>NFT Token ID</label>
                <input
                  type="number"
                  value={listTokenId}
                  onChange={(e) => setListTokenId(e.target.value)}
                  placeholder="输入你的 NFT ID"
                  disabled={marketplace.isLoading}
                />
              </div>
              
              <div className="form-group">
                <label>售价 (ETH)</label>
                <input
                  type="number"
                  step="0.001"
                  value={listPrice}
                  onChange={(e) => setListPrice(e.target.value)}
                  placeholder="例如: 0.01"
                  disabled={marketplace.isLoading}
                />
              </div>
              
              <button type="submit" disabled={marketplace.isLoading || !listTokenId || !listPrice}>
                {marketplace.isLoading ? '处理中...' : '挂单'}
              </button>
            </form>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="App" style={{
      backgroundImage: `url(${coverBg})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      backgroundRepeat: 'no-repeat',
      minHeight: '100vh'
    }}>
      <header className="App-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
          <img 
            src={logo} 
            alt="NFT Marketplace" 
            style={{ 
              height: '50px',
              maxWidth: '300px',
              objectFit: 'contain',
              cursor: 'pointer'
            }}
          />
          <nav className="header-nav">
            <a 
              href="#" 
              className={`nav-link ${currentView === 'market' ? 'active' : ''}`}
              onClick={(e) => { 
                e.preventDefault(); 
                setCurrentView('market'); 
                setActiveSection('market'); 
              }}
            >
              MARKET
            </a>
            <a 
              href="#" 
              className={`nav-link ${currentView === 'mynfts' ? 'active' : ''}`}
              onClick={(e) => { 
                e.preventDefault(); 
                setCurrentView('mynfts'); 
                setActiveSection('mynft'); 
              }}
            >
              MY NFTS
            </a>
          </nav>
        </div>
        
        {account && (
          <div className="wallet-address">
            {account.slice(0, 6)}...{account.slice(-4)}
          </div>
        )}
      </header>

      <main className="App-main">
        {!account && (
          <div className="wallet-section">
            <h2>连接钱包开始</h2>
            <p>请先连接你的 MetaMask 钱包</p>
            
            <button 
              onClick={connect} 
              disabled={isConnecting}
              className="connect-btn"
            >
              {isConnecting ? '连接中...' : '连接 MetaMask'}
            </button>

            {error && (
              <div className="error-message">
                {error}
              </div>
            )}
          </div>
        )}

        {account && (
          <>
            <div className="features-section">
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <img src={titleImg} alt="核心功能" style={{ height: '60px', width: 'auto', objectFit: 'contain' }} />
              </div>
              
              <div className="features-grid" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '1.5rem',
                maxWidth: '1200px',
                margin: '0 auto'
              }}>
                <div className="feature-card"> 
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem', marginBottom: '1rem' }}>
                    <img 
                      src={img1} 
                      alt="众筹" 
                      style={{ height: '40px', width: 'auto', objectFit: 'contain' }} 
                    />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    Join the crowdfunding project and earn token rewards
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'fund' ? null : 'fund')}
                  >
                    {activeSection === 'fund' ? 'Hide' : 'Go to Crowdfunding'}
                  </button>
                </div>

                <div className="feature-card">
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                    <img src={img2} alt="铸造代币" style={{ height: '50px', width: 'auto', objectFit: 'contain' }} />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    Create FundToken from crowdfunding contributions.
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'mint' ? null : 'mint')}
                  >
                    {activeSection === 'mint' ? 'Hide' : 'Mint Tokens'}
                  </button>
                </div>

                <div className="feature-card">
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.5rem', marginBottom: '2rem' }}>
                    <img 
                      src={img3} 
                      alt="铸造 NFT" 
                      style={{ height: '45px', width: 'auto', objectFit: 'contain' }} 
                    />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    Upload image and mint your NFT
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'upload' ? null : 'upload')}
                  >
                    {activeSection === 'upload' ? 'Hide' : 'Mint NFT'}
                  </button>
                </div>

                <div className="feature-card">
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                    <img src={img4} alt="市场购买" style={{ height: '55px', width: 'auto', objectFit: 'contain' }} />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    Browse and Buy Available NFTs
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'market' ? null : 'market')}
                  >
                    {activeSection === 'market' ? 'Hide' : 'Marketplace'}
                  </button>
                </div>

                <div className="feature-card">
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                    <img src={img5} alt="我的 NFT" style={{ height: '55px', width: 'auto', objectFit: 'contain' }} />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    View & Manage Your NFT Collection
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'mynft' ? null : 'mynft')}
                  >
                    {activeSection === 'mynft' ? 'Hide' : 'My NFTs'}
                  </button>
                </div>

                <div className="feature-card">
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
                    <img src={img6} alt="挂单" style={{ height: '55px', width: 'auto', objectFit: 'contain' }} />
                  </div>
                  <p style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '18px', color: '#0434baff' }}>
                    List your NFT to reach a global audience
                  </p>
                  <button 
                    className="feature-btn"
                    onClick={() => setActiveSection(activeSection === 'list' ? null : 'list')}
                  >
                    {activeSection === 'list' ? 'Hide' : 'List an NFT'}
                  </button>
                </div>
              </div>
            </div>

            {activeSection && (
              <div className="dynamic-section">
                {renderSectionContent()}
              </div>
            )}
          </>
        )}

        <div className="info-section">
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            marginBottom: '1.5rem', 
            flexWrap: 'wrap', 
            gap: '1rem' 
          }}>
            <h2>Live Cryptocurrency Prices</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <button 
                onClick={fetchCryptoPrices}
                disabled={priceLoading || !account}
                style={{
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  color: 'white',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  cursor: (priceLoading || !account) ? 'not-allowed' : 'pointer',
                  fontSize: '0.9rem',
                  opacity: (priceLoading || !account) ? 0.6 : 1
                }}
              >
                {priceLoading ? 'updating...' : 'refresh'}
              </button>
              {lastPriceUpdate && (
                <span style={{ fontSize: '0.85rem', color: '#666' }}>
                  Last updated: {lastPriceUpdate.toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>
          
          {networkError && (
            <div style={{
              background: 'linear-gradient(135deg, #fed7d7 0%, #fc8181 100%)',
              border: '1px solid #fc8181',
              borderRadius: '8px',
              padding: '1rem',
              marginBottom: '1rem',
              color: '#742a2a',
              fontSize: '0.9rem',
              whiteSpace: 'pre-line'
            }}>
              {networkError}
            </div>
          )}
          
          {priceLoading && Object.keys(cryptoPrices).length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: '#666' }}>
              <div style={{
                border: '3px solid #e2e8f0',
                borderTop: '3px solid #667eea',
                borderRadius: '50%',
                width: '40px',
                height: '40px',
                animation: 'spin 1s linear infinite',
                margin: '0 auto 1rem'
              }}></div>
              <p>Fetching Prices...</p>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1rem',
              margin: '1.5rem 0'
            }}>
              {SUPPORTED_CRYPTOS.map(crypto => {
                const priceData = cryptoPrices[crypto.symbol]
                if (!priceData) return null
                
                const isPositive = priceData.change >= 0
                
                return (
                  <div 
                    key={crypto.symbol} 
                    style={{
                      background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '1.25rem',
                      textAlign: 'center',
                      transition: 'all 0.3s ease',
                      cursor: 'pointer'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-4px)'
                      e.currentTarget.style.boxShadow = '0 8px 16px rgba(0,0,0,0.1)'
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)'
                      e.currentTarget.style.boxShadow = 'none'
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '0.75rem'
                    }}>
                      <span style={{ 
                        fontWeight: 'bold', 
                        fontSize: '1.1rem', 
                        color: '#333' 
                      }}>
                        {crypto.symbol}
                      </span>
                      {priceData.change !== 0 && (
                        <span style={{
                          fontSize: '0.85rem',
                          fontWeight: '600',
                          padding: '0.25rem 0.5rem',
                          borderRadius: '6px',
                          background: isPositive 
                            ? 'rgba(72, 187, 120, 0.2)' 
                            : 'rgba(245, 101, 101, 0.2)',
                          color: isPositive ? '#48bb78' : '#f56565'
                        }}>
                          {isPositive ? '↗' : '↘'} {Math.abs(priceData.change)}%
                        </span>
                      )}
                    </div>
                    <div style={{
                      fontSize: '1.5rem',
                      fontWeight: 'bold',
                      color: '#667eea',
                      marginBottom: '0.5rem'
                    }}>
                      ${priceData.price.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                      })}
                    </div>
                    <div style={{ fontSize: '0.9rem', color: '#666' }}>
                      {crypto.name}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          
          <div style={{
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid #e2e8f0',
            textAlign: 'center',
            color: '#666',
            fontSize: '0.9rem'
          }}>
            <p>Price data is sourced from the Chainlink oracle</p>
            <p>Prices update automatically every 30 seconds | Sepolia Testnet</p>
            <p>Supported Cryptocurrencies: {SUPPORTED_CRYPTOS.map(c => c.symbol).join(', ')} ({SUPPORTED_CRYPTOS.length} total)</p>
          </div>
        </div>
      </main>

      {message.text && (
        <div 
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            padding: '1rem 1.5rem',
            borderRadius: '8px',
            background: message.type === 'success' 
              ? 'linear-gradient(135deg, #48bb78 0%, #38a169 100%)'
              : 'linear-gradient(135deg, #f56565 0%, #e53e3e 100%)',
            color: 'white',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            zIndex: 9999,
            animation: 'slideIn 0.3s ease-out'
          }}
        >
          {message.text}
        </div>
      )}

      <footer className="App-footer">
        <p>Powered by Ethereum and IPFS</p>
        <p>IPFS storage is powered by Pinata</p>
      </footer>
    </div>
  )
}

export default App