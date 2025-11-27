const BACKEND_URL = 'http://localhost:3001';

const IPFS_GATEWAYS = [
  'https://gateway.pinata.cloud/ipfs/',
  'https://ipfs.io/ipfs/',
  'https://cloudflare-ipfs.com/ipfs/',
  'https://dweb.link/ipfs/',
  'https://nftstorage.link/ipfs/',
  'https://w3s.link/ipfs/'
];

function extractIPFSCID(uri) {
  if (!uri) return null;
  
  if (uri.startsWith('ipfs://')) {
    return uri.replace('ipfs://', '');
  }
  
  const ipfsMatch = uri.match(/\/ipfs\/([^/?#]+)/);
  if (ipfsMatch) {
    return ipfsMatch[1];
  }
  
  if (uri.match(/^[a-zA-Z0-9]{46,59}$/)) {
    return uri;
  }
  
  return null;
}

export async function uploadImageToIPFS(file) {
  try {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('name', file.name);

    const response = await fetch(`${BACKEND_URL}/api/upload/image`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '图片上传失败');
    }

    const data = await response.json();
    return {
      ipfsHash: data.ipfsHash,
      ipfsUrl: data.ipfsUrl
    };
  } catch (error) {
    console.error('上传图片到 IPFS 失败:', error);
    throw error;
  }
}

export async function uploadMetadataToIPFS(metadata) {
  try {
    const response = await fetch(`${BACKEND_URL}/api/upload/metadata`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(metadata)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '元数据上传失败');
    }

    const data = await response.json();
    return {
      ipfsHash: data.ipfsHash,
      metadataUrl: data.metadataUrl
    };
  } catch (error) {
    console.error('上传元数据到 IPFS 失败:', error);
    throw error;
  }
}

export async function uploadNFTToIPFS(imageFile, nftData) {
  try {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('name', nftData.name);
    formData.append('description', nftData.description || '');
    
    if (nftData.attributes && nftData.attributes.length > 0) {
      formData.append('attributes', JSON.stringify(nftData.attributes));
    }

    const response = await fetch(`${BACKEND_URL}/api/upload/batch`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || '批量上传失败');
    }

    const data = await response.json();
    return {
      imageUrl: data.image.url,
      imageHash: data.image.ipfsHash,
      metadataUrl: data.metadata.url,
      metadataHash: data.metadata.ipfsHash,
      metadata: data.metadata.data
    };
  } catch (error) {
    console.error('批量上传到 IPFS 失败:', error);
    throw error;
  }
}

export async function fetchMetadataFromIPFS(tokenURI) {
  if (!tokenURI) {
    throw new Error('tokenURI 为空');
  }

  console.log('开始获取 IPFS 元数据:', tokenURI);

  try {
    if (tokenURI.startsWith('data:application/json')) {
      console.log('检测到 base64 编码的元数据');
      const base64Data = tokenURI.split(',')[1];
      const jsonString = atob(base64Data);
      const metadata = JSON.parse(jsonString);
      
      if (metadata.image) {
        metadata.image = resolveIPFSImageURL(metadata.image);
      }
      
      console.log('成功解析 base64 元数据:', metadata);
      return metadata;
    }

    const cid = extractIPFSCID(tokenURI);
    if (!cid) {
      console.error('无法从 URI 中提取 CID:', tokenURI);
      throw new Error('无效的 IPFS URI 格式');
    }

    console.log('提取的 CID:', cid);

    let lastError = null;

    for (let i = 0; i < IPFS_GATEWAYS.length; i++) {
      const gateway = IPFS_GATEWAYS[i];
      const url = `${gateway}${cid}`;
      
      try {
        console.log(`尝试网关 ${i + 1}/${IPFS_GATEWAYS.length}:`, gateway);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json'
          }
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          console.warn(`网关返回错误状态: ${response.status} ${response.statusText}`);
          lastError = new Error(`HTTP ${response.status}: ${response.statusText}`);
          continue;
        }
        
        const contentType = response.headers.get('content-type');
        console.log('内容类型:', contentType);
        
        if (contentType && !contentType.includes('application/json')) {
          console.warn(`网关返回非 JSON 内容: ${contentType}`);
          lastError = new Error(`返回了 ${contentType} 而不是 JSON`);
          continue;
        }
        
        const text = await response.text();
        
        if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
          console.warn('网关返回了 HTML 页面而不是 JSON');
          lastError = new Error('网关返回了 HTML 错误页面');
          continue;
        }
        
        let metadata;
        try {
          metadata = JSON.parse(text);
        } catch (parseError) {
          console.warn('JSON 解析失败:', parseError.message);
          lastError = parseError;
          continue;
        }
        
        console.log('成功获取元数据:', metadata);
        
        if (metadata.image) {
          metadata.image = resolveIPFSImageURL(metadata.image);
        }
        
        return metadata;
        
      } catch (error) {
        if (error.name === 'AbortError') {
          console.warn(`网关超时: ${gateway}`);
          lastError = new Error('请求超时');
        } else {
          console.warn(`网关失败: ${gateway}`, error.message);
          lastError = error;
        }
        
        if (i < IPFS_GATEWAYS.length - 1) {
          continue;
        }
      }
    }

    console.error('所有 IPFS 网关都失败了');
    throw new Error(`无法从 IPFS 获取元数据: ${lastError?.message || '未知错误'}`);
    
  } catch (error) {
    console.error('获取 IPFS 元数据失败:', error);
    throw error;
  }
}

export function resolveIPFSImageURL(imageURI) {
  if (!imageURI) return '';
  
  if (imageURI.startsWith('http://') || imageURI.startsWith('https://')) {
    return imageURI;
  }
  
  if (imageURI.startsWith('ipfs://')) {
    const hash = imageURI.replace('ipfs://', '');
    return `${IPFS_GATEWAYS[0]}${hash}`;
  }
  
  const cid = extractIPFSCID(imageURI);
  if (cid) {
    return `${IPFS_GATEWAYS[0]}${cid}`;
  }
  
  return imageURI;
}

export async function checkBackendHealth() {
  try {
    const response = await fetch(`${BACKEND_URL}/health`);
    return response.ok;
  } catch (error) {
    console.error('后端服务不可用:', error);
    return false;
  }
}

export async function getPinataUsage() {
  try {
    const response = await fetch(`${BACKEND_URL}/api/pinata/usage`);
    
    if (!response.ok) {
      throw new Error('无法获取使用情况');
    }

    const data = await response.json();
    return data.data;
  } catch (error) {
    console.error('获取 Pinata 使用情况失败:', error);
    throw error;
  }
}

export default {
  uploadImageToIPFS,
  uploadMetadataToIPFS,
  uploadNFTToIPFS,
  fetchMetadataFromIPFS,
  resolveIPFSImageURL,
  checkBackendHealth,
  getPinataUsage
};