import { useState, useEffect } from 'react';
import { useNFT } from '../hooks/useContracts';
import { fetchMetadataFromIPFS } from '../utils/ipfsUpload';
import '../styles/nft-styles.css';

export function MyNFTs({ provider, signer, account, refreshTrigger }) {
  const { myNFTs: nftList, refresh, isLoading: hookLoading } = useNFT(provider, signer, account);
  
  const [nftsWithMetadata, setNftsWithMetadata] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (account) {
      loadNFTsMetadata();
    }
  }, [nftList, account, refreshTrigger]);

  const loadNFTsMetadata = async () => {
    if (!nftList || nftList.length === 0) {
      setNftsWithMetadata([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      console.log('加载 NFT 元数据', nftList);

      const nftDataPromises = nftList.map(async (nft) => {
        try {
          const metadata = await fetchMetadataFromIPFS(nft.tokenURI);

          return {
            tokenId: nft.tokenId.toString(),
            tokenURI: nft.tokenURI,
            metadata,
            owner: account
          };
        } catch (error) {
          console.error(`获取 NFT #${nft.tokenId} 元数据失败:`, error);
          return {
            tokenId: nft.tokenId.toString(),
            tokenURI: nft.tokenURI,
            error: '无法加载元数据'
          };
        }
      });

      const nftData = await Promise.all(nftDataPromises);
      
      console.log('NFT 数据加载完成', nftData);
      setNftsWithMetadata(nftData);

    } catch (error) {
      console.error('加载 NFT 失败:', error);
      setError('加载 NFT 失败: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = () => {
    refresh();
  };

  if (isLoading || hookLoading) {
    return (
      <div className="nft-loading">
        <div className="loading-spinner large"></div>
        <p>加载中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="nft-error">
        <p>{error}</p>
        <button onClick={handleRefresh} className="retry-button">
          重试
        </button>
      </div>
    );
  }

  if (nftsWithMetadata.length === 0) {
    return (
      <div className="nft-empty">
        <div className="empty-icon">还没有 NFT</div>
        <h3>还没有 NFT</h3>
        <p>去铸造你的第一个 NFT 吧</p>
      </div>
    );
  }

  return (
    <div className="my-nfts-container">
      <div className="nfts-header">
        <h2>我的 NFT ({nftsWithMetadata.length})</h2>
        <button onClick={handleRefresh} className="refresh-button">
          刷新
        </button>
      </div>

      <div className="nfts-grid">
        {nftsWithMetadata.map((nft) => (
          <NFTCard key={nft.tokenId} nft={nft} />
        ))}
      </div>
    </div>
  );
}

function NFTCard({ nft }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  if (nft.error) {
    return (
      <div className="nft-card error">
        <div className="nft-image-placeholder error">
          <span>加载失败</span>
        </div>
        <div className="nft-info">
          <h4>NFT #{nft.tokenId}</h4>
          <p className="error-text">{nft.error}</p>
        </div>
      </div>
    );
  }

  const { metadata } = nft;

  return (
    <div className="nft-card">
      <div className="nft-image-container">
        {!imageLoaded && !imageError && (
          <div className="nft-image-placeholder">
            <div className="loading-spinner"></div>
          </div>
        )}
        {imageError && (
          <div className="nft-image-placeholder error">
            <span>图片加载失败</span>
          </div>
        )}
        <img
          src={metadata?.image || '/placeholder.png'}
          alt={metadata?.name || `NFT #${nft.tokenId}`}
          className={`nft-image ${imageLoaded ? 'loaded' : 'hidden'}`}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
        />
      </div>

      <div className="nft-info">
        <h4 className="nft-name">
          {metadata?.name || `NFT #${nft.tokenId}`}
        </h4>
        
        {metadata?.description && (
          <p className="nft-description">{metadata.description}</p>
        )}

        <div className="nft-detail">
          <span className="detail-label">Token ID:</span>
          <span className="detail-value">#{nft.tokenId}</span>
        </div>

        {metadata?.attributes && metadata.attributes.length > 0 && (
          <div className="nft-attributes">
            <div className="attributes-label">属性:</div>
            <div className="attributes-grid">
              {metadata.attributes.map((attr, index) => (
                <div key={index} className="attribute-badge">
                  <div className="attribute-type">{attr.trait_type}</div>
                  <div className="attribute-value">{attr.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="nft-actions">
          <button
            className="action-button view"
            onClick={() => window.open(metadata?.image, '_blank')}
            title="查看原图"
          >
            查看
          </button>
          
          <button
            className="action-button share"
            onClick={() => {
              const url = `${window.location.origin}/nft/${nft.tokenId}`;
              navigator.clipboard.writeText(url);
              alert('链接已复制到剪贴板');
            }}
            title="分享 NFT"
          >
            分享
          </button>
        </div>
      </div>
    </div>
  );
}

export default MyNFTs;