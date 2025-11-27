const express = require('express');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
const cors = require('cors');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 9999;

app.use(cors());
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('只能上传图片文件'));
    }
  }
});

const PINATA_API_KEY = process.env.PINATA_API_KEY;
const PINATA_SECRET_API_KEY = process.env.PINATA_SECRET_API_KEY;
const PINATA_BASE_URL = 'https://api.pinata.cloud';

if (!PINATA_API_KEY || !PINATA_SECRET_API_KEY) {
  console.error('错误: 请在 .env 文件中配置 PINATA_API_KEY 和 PINATA_SECRET_API_KEY');
  process.exit(1);
}

async function uploadToPinata(fileBuffer, fileName, options = {}) {
  try {
    const formData = new FormData();
    formData.append('file', fileBuffer, fileName);

    const metadata = JSON.stringify({
      name: options.name || fileName,
      keyvalues: options.keyvalues || {}
    });
    formData.append('pinataMetadata', metadata);

    if (options.pinataOptions) {
      formData.append('pinataOptions', JSON.stringify(options.pinataOptions));
    }

    const response = await axios.post(
      `${PINATA_BASE_URL}/pinning/pinFileToIPFS`,
      formData,
      {
        maxBodyLength: Infinity,
        headers: {
          'Content-Type': `multipart/form-data; boundary=${formData._boundary}`,
          'pinata_api_key': PINATA_API_KEY,
          'pinata_secret_api_key': PINATA_SECRET_API_KEY
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Pinata 上传错误:', error.response?.data || error.message);
    throw error;
  }
}

async function uploadJSONToPinata(jsonData, name) {
  try {
    const response = await axios.post(
      `${PINATA_BASE_URL}/pinning/pinJSONToIPFS`,
      jsonData,
      {
        headers: {
          'Content-Type': 'application/json',
          'pinata_api_key': PINATA_API_KEY,
          'pinata_secret_api_key': PINATA_SECRET_API_KEY
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Pinata JSON 上传错误:', error.response?.data || error.message);
    throw error;
  }
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'NFT Marketplace Backend is running',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/upload/image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '没有上传文件' });
    }

    console.log('上传图片:', req.file.originalname);

    const result = await uploadToPinata(
      req.file.buffer,
      req.file.originalname,
      {
        name: req.body.name || req.file.originalname,
        keyvalues: {
          type: 'nft-image',
          uploadedAt: new Date().toISOString()
        }
      }
    );

    const ipfsUrl = `https://gateway.pinata.cloud/ipfs/${result.IpfsHash}`;

    res.json({
      success: true,
      ipfsHash: result.IpfsHash,
      ipfsUrl: ipfsUrl,
      size: result.PinSize,
      timestamp: result.Timestamp
    });

    console.log('图片上传成功:', result.IpfsHash);
  } catch (error) {
    console.error('图片上传失败:', error);
    res.status(500).json({
      error: '图片上传失败',
      message: error.message
    });
  }
});

app.post('/api/upload/metadata', async (req, res) => {
  try {
    const { name, description, image, attributes } = req.body;

    if (!name || !image) {
      return res.status(400).json({
        error: '缺少必要字段',
        required: ['name', 'image']
      });
    }

    console.log('上传元数据:', name);

    const metadata = {
      name,
      description: description || '',
      image,
      attributes: attributes || []
    };

    const result = await uploadJSONToPinata(metadata, `${name}-metadata`);
    const metadataUrl = `https://gateway.pinata.cloud/ipfs/${result.IpfsHash}`;

    res.json({
      success: true,
      ipfsHash: result.IpfsHash,
      metadataUrl: metadataUrl,
      metadata: metadata
    });

    console.log('元数据上传成功:', result.IpfsHash);
  } catch (error) {
    console.error('元数据上传失败:', error);
    res.status(500).json({
      error: '元数据上传失败',
      message: error.message
    });
  }
});

app.post('/api/upload/batch', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '没有上传文件' });
    }

    const { name, description, attributes } = req.body;

    if (!name) {
      return res.status(400).json({ error: '缺少 NFT 名称' });
    }

    console.log('批量上传:', name);

    console.log('上传图片...');
    const imageResult = await uploadToPinata(
      req.file.buffer,
      req.file.originalname,
      {
        name: `${name}-image`,
        keyvalues: {
          type: 'nft-image',
          nftName: name
        }
      }
    );

    const imageUrl = `https://gateway.pinata.cloud/ipfs/${imageResult.IpfsHash}`;
    console.log('图片上传成功:', imageResult.IpfsHash);

    console.log('上传元数据...');
    const metadata = {
      name,
      description: description || '',
      image: imageUrl,
      attributes: attributes ? JSON.parse(attributes) : []
    };

    const metadataResult = await uploadJSONToPinata(metadata, `${name}-metadata`);
    const metadataUrl = `https://gateway.pinata.cloud/ipfs/${metadataResult.IpfsHash}`;
    console.log('元数据上传成功:', metadataResult.IpfsHash);

    res.json({
      success: true,
      image: {
        ipfsHash: imageResult.IpfsHash,
        url: imageUrl
      },
      metadata: {
        ipfsHash: metadataResult.IpfsHash,
        url: metadataUrl,
        data: metadata
      }
    });

    console.log('批量上传完成');
  } catch (error) {
    console.error('批量上传失败:', error);
    res.status(500).json({
      error: '批量上传失败',
      message: error.message
    });
  }
});

app.get('/api/ipfs/:hash', async (req, res) => {
  try {
    const { hash } = req.params;
    const ipfsUrl = `https://gateway.pinata.cloud/ipfs/${hash}`;

    const response = await axios.get(ipfsUrl, {
      responseType: 'arraybuffer'
    });

    res.set('Content-Type', response.headers['content-type']);
    res.send(response.data);
  } catch (error) {
    console.error('IPFS 获取失败:', error.message);
    res.status(500).json({
      error: 'IPFS 内容获取失败',
      message: error.message
    });
  }
});

app.get('/api/pinata/usage', async (req, res) => {
  try {
    const response = await axios.get(
      `${PINATA_BASE_URL}/data/userPinnedDataTotal`,
      {
        headers: {
          'pinata_api_key': PINATA_API_KEY,
          'pinata_secret_api_key': PINATA_SECRET_API_KEY
        }
      }
    );

    res.json({
      success: true,
      data: response.data
    });
  } catch (error) {
    console.error('获取使用情况失败:', error.message);
    res.status(500).json({
      error: '获取使用情况失败',
      message: error.message
    });
  }
});

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: '文件太大',
        message: '文件大小不能超过 10MB'
      });
    }
  }
  
  console.error('服务器错误:', error);
  res.status(500).json({
    error: '服务器内部错误',
    message: error.message
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: '接口不存在',
    path: req.path
  });
});

const HOST = '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log('NFT Marketplace Backend Server');
  console.log(`服务器运行在: http://localhost:${PORT}`);
  console.log(`健康检查: http://localhost:${PORT}/health`);
  console.log('可用接口:');
  console.log('  POST /api/upload/image      - 上传图片');
  console.log('  POST /api/upload/metadata   - 上传元数据');
  console.log('  POST /api/upload/batch      - 批量上传');
  console.log('  GET  /api/ipfs/:hash        - 获取 IPFS 内容');
  console.log('  GET  /api/pinata/usage      - Pinata 使用情况');
  console.log('后端服务已启动');
});

module.exports = app;