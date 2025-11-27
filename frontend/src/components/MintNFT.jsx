import { useState, useEffect } from 'react';
import { useNFT } from '../hooks/useContracts';  
import { uploadNFTToIPFS, checkBackendHealth } from '../utils/ipfsUpload';
import '../styles/nft-styles.css';

export function MintNFT({ provider, signer, account, onMintSuccess }) {
  const nftHook = useNFT(provider, signer, account);
  const { mint, isLoading: mintLoading } = nftHook || {};
  
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    imageFile: null,
    imagePreview: null
  });
  
  const [attributes, setAttributes] = useState([]);
  const [newAttribute, setNewAttribute] = useState({ trait_type: '', value: '' });
  
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [backendStatus, setBackendStatus] = useState(false);
  const [isContractReady, setIsContractReady] = useState(false);

  useEffect(() => {
    checkBackend();
  }, []);

  useEffect(() => {
    const ready = !!(provider && signer && account && mint && typeof mint === 'function');
    setIsContractReady(ready);
    
    console.log('MintNFT 状态检查:', {
      hasProvider: !!provider,
      hasSigner: !!signer,
      account,
      hasMintFunction: typeof mint === 'function',
      isContractReady: ready
    });
    
    if (account && !ready) {
      console.warn('钱包已连接但合约未初始化，请检查 signer 是否正确传递');
    }
  }, [provider, signer, account, mint]);

  const checkBackend = async () => {
    const isHealthy = await checkBackendHealth();
    setBackendStatus(isHealthy);
    if (!isHealthy) {
      showMessage('后端服务未启动，请先启动后端服务', 'error');
    }
  };

  const showMessage = (text, type = 'success') => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: '', type: '' }), 5000);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        showMessage('请选择图片文件', 'error');
        return;
      }

      if (file.size > 10 * 1024 * 1024) {
        showMessage('图片大小不能超过 10MB', 'error');
        return;
      }

      setFormData({
        ...formData,
        imageFile: file,
        imagePreview: URL.createObjectURL(file)
      });
    }
  };

  const handleAddAttribute = () => {
    if (newAttribute.trait_type && newAttribute.value) {
      setAttributes([...attributes, newAttribute]);
      setNewAttribute({ trait_type: '', value: '' });
    }
  };

  const handleRemoveAttribute = (index) => {
    setAttributes(attributes.filter((_, i) => i !== index));
  };

  const handleMint = async (e) => {
    e.preventDefault();

    if (!account) {
      showMessage('请先连接钱包', 'error');
      return;
    }

    if (!signer) {
      showMessage('钱包未正确连接，请重新连接', 'error');
      console.error('Signer is null! 这是导致合约未初始化的主要原因');
      return;
    }

    if (!isContractReady || !mint || typeof mint !== 'function') {
      showMessage('合约加载中，请稍后重试', 'error');
      console.error('合约未就绪:', { isContractReady, hasMint: !!mint });
      return;
    }

    if (!formData.name.trim()) {
      showMessage('请输入 NFT 名称', 'error');
      return;
    }

    if (!formData.imageFile) {
      showMessage('请选择图片', 'error');
      return;
    }

    if (!backendStatus) {
      showMessage('后端服务未启动，无法上传到 IPFS', 'error');
      return;
    }

    try {
      setIsUploading(true);
      showMessage('正在上传到 IPFS...', 'success');

      const uploadResult = await uploadNFTToIPFS(formData.imageFile, {
        name: formData.name,
        description: formData.description,
        attributes: attributes.length > 0 ? attributes : undefined
      });

      console.log('IPFS 上传成功:', uploadResult);
      showMessage('IPFS 上传成功，开始铸造...', 'success');

      setIsUploading(false);

      console.log('开始铸造 NFT, URI:', uploadResult.metadataUrl);
      await mint(uploadResult.metadataUrl);
      
      console.log('NFT 铸造成功');
      showMessage('NFT 铸造成功', 'success');

      setFormData({
        name: '',
        description: '',
        imageFile: null,
        imagePreview: null
      });
      setAttributes([]);

      if (onMintSuccess) {
        onMintSuccess();
      }

    } catch (error) {
      console.error('铸造失败:', error);
      
      let errorMessage = '铸造失败';
      if (error.message) {
        if (error.message.includes('user rejected') || error.message.includes('User denied')) {
          errorMessage = '用户取消了交易';
        } else if (error.message.includes('insufficient funds')) {
          errorMessage = 'Gas 费用不足';
        } else if (error.message.includes('合约未初始化')) {
          errorMessage = '合约加载失败，请刷新页面后重新连接钱包';
        } else if (error.message.includes('请先连接钱包')) {
          errorMessage = '请先连接钱包';
        } else {
          errorMessage = error.message;
        }
      }
      
      showMessage(errorMessage, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const isProcessing = isUploading || mintLoading;

  if (!account) {
    return (
      <div className="mint-nft-container">
        <div className="mint-nft-card">
          <h2 className="mint-nft-title">铸造 NFT</h2>
          <div className="wallet-required-message">
            <p>请先连接钱包才能铸造 NFT</p>
          </div>
        </div>
      </div>
    );
  }

  if (!isContractReady) {
    return (
      <div className="mint-nft-container">
        <div className="mint-nft-card">
          <h2 className="mint-nft-title">铸造 NFT</h2>
          <div className="contract-loading-message">
            <div className="loading-spinner"></div>
            <p>合约加载中，请稍候...</p>
            <p style={{ fontSize: '0.9em', color: '#666', marginTop: '10px' }}>
              如果长时间未加载，请尝试刷新页面或重新连接钱包
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mint-nft-container">
      <div className="mint-nft-card">
        <h2 className="mint-nft-title">铸造 NFT</h2>
        
        <div className="status-indicators">
          <div className={`status-badge ${account ? 'online' : 'offline'}`}>
            <span className="status-dot"></span>
            钱包: {account ? '已连接' : '未连接'}
          </div>
          
          <div className={`status-badge ${isContractReady ? 'online' : 'offline'}`}>
            <span className="status-dot"></span>
            合约: {isContractReady ? '已就绪' : '加载中'}
          </div>
          
          <div className={`status-badge ${backendStatus ? 'online' : 'offline'}`}>
            <span className="status-dot"></span>
            后端: {backendStatus ? '在线' : '离线'}
            {!backendStatus && (
              <button className="retry-btn" onClick={checkBackend}>
                重试
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleMint} className="mint-form">
          <div className="form-section">
            <label className="form-label">NFT 图片 *</label>
            <div className="image-upload-area">
              {formData.imagePreview ? (
                <div className="image-preview-container">
                  <img 
                    src={formData.imagePreview} 
                    alt="Preview" 
                    className="image-preview"
                  />
                  <button
                    type="button"
                    className="remove-image-btn"
                    onClick={() => setFormData({
                      ...formData,
                      imageFile: null,
                      imagePreview: null
                    })}
                  >
                    ×
                  </button>
                </div>
              ) : (
                <label className="upload-label">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="file-input"
                    disabled={isProcessing}
                  />
                  <div className="upload-placeholder">
                    <span>点击上传图片</span>
                    <span className="upload-hint">支持 JPG, PNG, GIF (最大 10MB)</span>
                  </div>
                </label>
              )}
            </div>
          </div>

          <div className="form-section">
            <label className="form-label">NFT 名称 *</label>
            <input
              type="text"
              className="form-input"
              placeholder="例如: Cool Avatar #1"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              disabled={isProcessing}
              maxLength={50}
            />
          </div>

          <div className="form-section">
            <label className="form-label">描述</label>
            <textarea
              className="form-textarea"
              placeholder="描述你的 NFT..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              disabled={isProcessing}
              rows={4}
              maxLength={500}
            />
          </div>

          <div className="form-section">
            <label className="form-label">属性（可选）</label>
            
            {attributes.length > 0 && (
              <div className="attributes-list">
                {attributes.map((attr, index) => (
                  <div key={index} className="attribute-tag">
                    <span className="attribute-name">{attr.trait_type}:</span>
                    <span className="attribute-value">{attr.value}</span>
                    <button
                      type="button"
                      className="remove-attribute-btn"
                      onClick={() => handleRemoveAttribute(index)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="add-attribute-section">
              <input
                type="text"
                className="attribute-input"
                placeholder="属性名 (如: Background)"
                value={newAttribute.trait_type}
                onChange={(e) => setNewAttribute({ ...newAttribute, trait_type: e.target.value })}
                disabled={isProcessing}
              />
              <input
                type="text"
                className="attribute-input"
                placeholder="属性值 (如: Blue)"
                value={newAttribute.value}
                onChange={(e) => setNewAttribute({ ...newAttribute, value: e.target.value })}
                disabled={isProcessing}
              />
              <button
                type="button"
                className="add-attribute-btn"
                onClick={handleAddAttribute}
                disabled={!newAttribute.trait_type || !newAttribute.value || isProcessing}
              >
                添加
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="mint-button"
            disabled={
              isProcessing || 
              !formData.name || 
              !formData.imageFile || 
              !backendStatus || 
              !isContractReady
            }
          >
            {isUploading && '上传中...'}
            {mintLoading && '铸造中...'}
            {!isContractReady && '合约加载中...'}
            {isContractReady && !isProcessing && '铸造 NFT'}
          </button>

          {isProcessing && (
            <div className="processing-status">
              <div className="loading-spinner"></div>
              <span>
                {isUploading && '正在上传到 IPFS，请稍候...'}
                {mintLoading && '正在铸造 NFT，请确认钱包交易...'}
              </span>
            </div>
          )}
        </form>

        {message.text && (
          <div className={`mint-message ${message.type}`}>
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
}

export default MintNFT;