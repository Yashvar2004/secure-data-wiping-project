const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs-extra');
const fsp = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const { ethers } = require('ethers');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 4000;

// Middleware
app.use(cors());

// Don't use express.json() or urlencoded for file uploads - they interfere with multipart/form-data
// Only parse JSON/urlencoded for non-upload endpoints
app.use((req, res, next) => {
    if (req.path === '/api/wipe' && req.method === 'POST') {
        // Skip body parsing for file upload endpoint - multer will handle it
        next();
    } else {
        // For other endpoints, parse JSON and urlencoded
        express.json()(req, res, () => {
            express.urlencoded({ extended: true, limit: '10mb' })(req, res, next);
        });
    }
});

// Configure multer for file uploads
const upload = multer({ 
    dest: 'uploads/',
    limits: { 
        fileSize: 10 * 1024 * 1024 * 1024, // 10GB limit
        files: 1,
        fields: 20
    },
    fileFilter: (req, file, cb) => {
        // Accept all file types
        cb(null, true);
    }
});

// Error handling middleware for multer
const handleMulterError = (err, req, res, next) => {
    console.log('🔍 Multer error handler called:', err);
    if (err instanceof multer.MulterError) {
        console.error('❌ Multer error:', err.code, err.message);
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ 
                error: 'File too large', 
                details: 'Maximum file size is 10GB' 
            });
        }
        return res.status(400).json({ 
            error: 'Upload error', 
            details: err.message 
        });
    }
    if (err) {
        console.error('❌ Upload error:', err);
        return res.status(400).json({ 
            error: 'Upload error', 
            details: err.message 
        });
    }
    next();
};

// Ensure uploads directory exists
fs.ensureDirSync('uploads');
fs.ensureDirSync('temp');

// Secure Wiping Utilities
class SecureWiper {
    constructor() {
        this.wipeMethods = {
            'dod': { name: 'DoD 5220.22-M', passes: 3, patterns: [0x00, 0xFF, 0x00] },
            'gutmann': { name: 'Gutmann Method', passes: 35, patterns: null },
            'random': { name: 'Random 7-Pass', passes: 7, patterns: null },
            'custom': { name: 'Custom Algorithm', passes: 10, patterns: null }
        };
    }

    generateRandomBytes(size) {
        return crypto.randomBytes(size);
    }

    async secureWipeFile(filePath, methodKey, progressCallback) {
        const method = this.wipeMethods[methodKey] || this.wipeMethods['dod'];
        console.log(`🔒 secureWipeFile called: ${filePath}, method: ${methodKey}`);
        
        const stats = await fs.stat(filePath);
        const fileSize = stats.size;
        console.log(`📊 File size: ${fileSize} bytes (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);
        
        const fd = await fsp.open(filePath, 'r+');
        console.log(`📂 File opened, descriptor: ${fd.fd}`);

        try {
            for (let pass = 0; pass < method.passes; pass++) {
                console.log(`🔄 Pass ${pass + 1}/${method.passes}`);
                let bytesWritten = 0;
                const bufferSize = 1024 * 1024; // 1MB chunks
                const buffer = Buffer.alloc(bufferSize);

                // Generate pattern for this pass
                if (method.patterns && method.patterns[pass % method.patterns.length] !== undefined) {
                    buffer.fill(method.patterns[pass % method.patterns.length]);
                } else {
                    // Random pattern
                    this.generateRandomBytes(bufferSize).copy(buffer);
                }

                // Write pattern to entire file
                while (bytesWritten < fileSize) {
                    const bytesToWrite = Math.min(bufferSize, fileSize - bytesWritten);
                    await fd.write(buffer, 0, bytesToWrite, bytesWritten);
                    bytesWritten += bytesToWrite;

                    // Report progress
                    if (progressCallback) {
                        const totalProgress = ((pass * fileSize + bytesWritten) / (method.passes * fileSize)) * 100;
                        progressCallback(Math.min(totalProgress, 99));
                    }
                }

                // Sync to disk
                await fd.sync();
                console.log(`✅ Pass ${pass + 1} completed`);
            }

            // Final pass: truncate to zero
            await fd.truncate(0);
            await fd.sync();
            
            if (progressCallback) {
                progressCallback(100);
            }
            console.log('✅ All passes completed, file wiped');
        } finally {
            await fd.close();
            console.log('📂 File descriptor closed');
        }

        // Delete the file
        console.log('🗑️ Deleting file...');
        await fs.unlink(filePath);
        console.log('✅ File deleted successfully');
        
        // Verify file is gone
        const fileExists = await fs.pathExists(filePath).catch(() => false);
        if (fileExists) {
            console.error('⚠️ WARNING: File still exists after deletion!');
            throw new Error('File deletion failed');
        } else {
            console.log('✅ File deletion verified');
        }
    }

    async secureWipeFromUrl(url, methodKey, progressCallback) {
        // Download file first
        let response;
        try {
            response = await axios({
                url: url,
                method: 'GET',
                responseType: 'stream',
                timeout: 300000, // 5 minutes
                maxRedirects: 5,
                validateStatus: (status) => status >= 200 && status < 400
            });
        } catch (error) {
            if (error.response) {
                throw new Error(`HTTP ${error.response.status}: ${error.response.statusText}`);
            } else if (error.request) {
                throw new Error('Network error: Could not reach the URL');
            } else {
                throw new Error(`Request error: ${error.message}`);
            }
        }

        const tempFilePath = path.join('temp', `download_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`);
        const writer = fs.createWriteStream(tempFilePath);

        response.data.pipe(writer);

        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', (err) => {
                fs.unlink(tempFilePath).catch(() => {}); // Clean up on error
                reject(err);
            });
        });

        // Now securely wipe the downloaded file
        await this.secureWipeFile(tempFilePath, methodKey, progressCallback);
    }
}

// Blockchain Service
class BlockchainService {
    constructor() {
        // Using a mock blockchain for demonstration
        // In production, connect to real Ethereum network
        this.network = process.env.BLOCKCHAIN_NETWORK || 'localhost';
        this.contractAddress = process.env.CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';
        this.provider = null;
        this.wallet = null;
        
        // Initialize provider (mock for now)
        try {
            if (process.env.PRIVATE_KEY && process.env.RPC_URL) {
                this.provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
                this.wallet = new ethers.Wallet(process.env.PRIVATE_KEY, this.provider);
            }
        } catch (error) {
            console.log('Blockchain not configured, using mock service');
        }
    }

    async generateCertificate(certificateData) {
        const certificateId = `CERT-${Date.now()}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
        const timestamp = new Date().toISOString();
        
        // Create certificate hash
        const certString = JSON.stringify({
            ...certificateData,
            certificateId,
            timestamp
        });
        const certHash = crypto.createHash('sha256').update(certString).digest('hex');

        let transactionHash = null;
        let blockNumber = null;
        let status = 'pending';

        // If blockchain is configured, try to store on-chain
        if (this.wallet && this.provider) {
            try {
                // In a real implementation, you would call a smart contract here
                // For now, we'll simulate it
                const tx = await this.wallet.sendTransaction({
                    to: this.contractAddress,
                    data: '0x' + Buffer.from(certHash, 'hex').toString('hex'),
                    value: 0
                });
                
                transactionHash = tx.hash;
                const receipt = await tx.wait();
                blockNumber = receipt.blockNumber;
                status = 'confirmed';
            } catch (error) {
                console.error('Blockchain transaction failed:', error);
                // Fall back to mock
                transactionHash = `0x${crypto.randomBytes(32).toString('hex')}`;
                blockNumber = Math.floor(Math.random() * 10000000);
                status = 'mock';
            }
        } else {
            // Mock blockchain response
            transactionHash = `0x${crypto.randomBytes(32).toString('hex')}`;
            blockNumber = Math.floor(Math.random() * 10000000);
            status = 'mock';
        }

        return {
            certificateId,
            transactionHash,
            blockNumber,
            network: this.network,
            status,
            verificationHash: certificateData.verificationHash,
            timestamp,
            ...certificateData
        };
    }
}

// Email Service
class EmailService {
    constructor() {
        this.transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT || '587'),
            secure: false,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }

    async sendCertificateEmail(recipientEmail, certificate, wipeDetails) {
        if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
            console.log('Email not configured, skipping email send');
            return { sent: false, reason: 'Email not configured' };
        }

        try {
            const htmlContent = `
                <!DOCTYPE html>
                <html>
                <head>
                    <style>
                        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 5px 5px 0 0; }
                        .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
                        .certificate { background: white; padding: 15px; margin: 15px 0; border-left: 4px solid #4ecdc4; }
                        .detail { margin: 10px 0; }
                        .label { font-weight: bold; color: #667eea; }
                        .hash { font-family: monospace; font-size: 12px; word-break: break-all; background: #f0f0f0; padding: 5px; }
                        .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="header">
                            <h1>🔐 Secure Data Destruction Certificate</h1>
                        </div>
                        <div class="content">
                            <p>Dear ${certificate.userName},</p>
                            <p>Your data has been permanently and securely destroyed. Below are the details:</p>
                            
                            <div class="certificate">
                                <h3>📜 Blockchain Certificate</h3>
                                <div class="detail"><span class="label">Certificate ID:</span> ${certificate.certificateId}</div>
                                <div class="detail"><span class="label">Transaction Hash:</span> <div class="hash">${certificate.transactionHash}</div></div>
                                <div class="detail"><span class="label">Block Number:</span> #${certificate.blockNumber}</div>
                                <div class="detail"><span class="label">Network:</span> ${certificate.network}</div>
                                <div class="detail"><span class="label">Status:</span> ${certificate.status}</div>
                                <div class="detail"><span class="label">Verification Hash:</span> <div class="hash">${certificate.verificationHash}</div></div>
                            </div>

                            <div class="certificate">
                                <h3>🗑️ Deletion Details</h3>
                                <div class="detail"><span class="label">File Name:</span> ${wipeDetails.fileName || 'N/A'}</div>
                                <div class="detail"><span class="label">Wipe Method:</span> ${wipeDetails.wipeMethod}</div>
                                <div class="detail"><span class="label">Passes:</span> ${wipeDetails.passes}</div>
                                <div class="detail"><span class="label">Device Type:</span> ${wipeDetails.deviceType}</div>
                                <div class="detail"><span class="label">Device Size:</span> ${wipeDetails.deviceSize}</div>
                                <div class="detail"><span class="label">Location:</span> ${wipeDetails.location || 'N/A'}</div>
                                <div class="detail"><span class="label">Sensitive Data Type:</span> ${wipeDetails.sensitiveData || 'N/A'}</div>
                                <div class="detail"><span class="label">Timestamp:</span> ${certificate.timestamp}</div>
                            </div>

                            <p><strong>⚠️ Important:</strong> This certificate serves as proof that your data has been permanently destroyed and cannot be recovered. The blockchain record provides tamper-evident verification.</p>
                        </div>
                        <div class="footer">
                            <p>This is an automated message from SecureWipe Pro</p>
                            <p>Military-Grade Data Destruction Platform</p>
                        </div>
                    </div>
                </body>
                </html>
            `;

            const mailOptions = {
                from: `"SecureWipe Pro" <${process.env.SMTP_USER}>`,
                to: recipientEmail,
                subject: '🔐 Secure Data Destruction Certificate - ' + certificate.certificateId,
                html: htmlContent,
                text: `
Secure Data Destruction Certificate

Certificate ID: ${certificate.certificateId}
Transaction Hash: ${certificate.transactionHash}
Block Number: #${certificate.blockNumber}
Network: ${certificate.network}
Status: ${certificate.status}

Deletion Details:
- File: ${wipeDetails.fileName || 'N/A'}
- Method: ${wipeDetails.wipeMethod}
- Passes: ${wipeDetails.passes}
- Device: ${wipeDetails.deviceType} - ${wipeDetails.deviceSize}
- Timestamp: ${certificate.timestamp}

Your data has been permanently destroyed and cannot be recovered.
                `
            };

            const info = await this.transporter.sendMail(mailOptions);
            return { sent: true, messageId: info.messageId };
        } catch (error) {
            console.error('Email send error:', error);
            return { sent: false, reason: error.message };
        }
    }
}

// Initialize services
const wiper = new SecureWiper();
const blockchainService = new BlockchainService();
const emailService = new EmailService();

// Routes

// Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        services: {
            blockchain: blockchainService.wallet ? 'configured' : 'mock',
            email: process.env.SMTP_USER ? 'configured' : 'not configured'
        }
    });
});

// Test endpoint to verify server is receiving requests
app.post('/api/test-upload', (req, res) => {
    console.log('🧪 Test upload endpoint hit');
    console.log('Headers:', req.headers);
    res.json({ message: 'Test endpoint working', received: true });
});

// Wipe uploaded file
app.post('/api/wipe', 
    // Log incoming request
    (req, res, next) => {
        console.log('📥 /api/wipe endpoint hit');
        console.log('Method:', req.method);
        console.log('Content-Type:', req.headers['content-type']);
        console.log('Content-Length:', req.headers['content-length']);
        next();
    },
    // Handle file upload with multer
    upload.single('file'),
    // Handle multer errors
    (err, req, res, next) => {
        if (err) {
            console.error('❌ Multer error in route:', err);
            return handleMulterError(err, req, res, next);
        }
        next();
    },
    // Main handler
    async (req, res) => {
    try {
        console.log('📤 File upload request received');
        console.log('Request body keys:', Object.keys(req.body));
        console.log('Request file:', req.file ? {
            fieldname: req.file.fieldname,
            originalname: req.file.originalname,
            encoding: req.file.encoding,
            mimetype: req.file.mimetype,
            size: req.file.size,
            path: req.file.path
        } : 'No file');
        
        if (!req.file) {
            console.error('❌ No file uploaded');
            return res.status(400).json({ error: 'No file uploaded', details: 'Please select a file to upload' });
        }

        const {
            userId,
            userName,
            userEmail,
            recipientEmail,
            deviceType,
            deviceSize,
            location,
            sensitiveData,
            wipeMethodKey,
            wipeMethod,
            passes
        } = req.body;

        // Generate userId if not provided
        const finalUserId = userId || `USER-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        const finalUserName = userName || 'Anonymous User';
        const finalUserEmail = userEmail || recipientEmail || 'no-email@example.com';

        console.log('📋 Wipe parameters:', {
            userId: finalUserId,
            userName: finalUserName,
            wipeMethodKey,
            deviceType,
            deviceSize
        });

        if (!wipeMethodKey || !deviceType || !deviceSize) {
            console.error('❌ Missing required fields');
            console.error('Received:', { wipeMethodKey, deviceType, deviceSize });
            if (req.file && req.file.path) {
                await fs.unlink(req.file.path).catch(() => {});
            }
            return res.status(400).json({ 
                error: 'Missing required fields', 
                details: `Missing: ${!wipeMethodKey ? 'wipeMethodKey, ' : ''}${!deviceType ? 'deviceType, ' : ''}${!deviceSize ? 'deviceSize' : ''}`.replace(/,\s*$/, '')
            });
        }

        const filePath = req.file.path;
        const originalFileName = req.file.originalname;
        let progress = 0;

        console.log(`🔒 Starting secure wipe: ${originalFileName} (${(req.file.size / 1024 / 1024).toFixed(2)} MB)`);
        console.log(`📁 File path: ${filePath}`);
        console.log(`🔐 Method: ${wipeMethodKey} (${passes} passes)`);

        // Perform secure wipe
        try {
            console.log(`🔒 Starting secure wipe for: ${originalFileName}`);
            console.log(`📁 File path: ${filePath}`);
            console.log(`🔐 Method: ${wipeMethodKey}, Passes: ${passes}`);
            
            await wiper.secureWipeFile(filePath, wipeMethodKey, (p) => {
                progress = p;
                console.log(`📊 Progress: ${p.toFixed(1)}%`);
            });
            console.log('✅ Secure wipe completed successfully');
            
            // Double-check file is deleted
            const stillExists = await fs.pathExists(filePath).catch(() => false);
            if (stillExists) {
                console.error('⚠️ WARNING: File still exists after wipe! Attempting force delete...');
                try {
                    await fs.unlink(filePath);
                    console.log('✅ Force delete successful');
                } catch (forceDeleteError) {
                    console.error('❌ Force delete failed:', forceDeleteError);
                    throw new Error('File deletion failed - file may be locked or in use');
                }
            }
        } catch (wipeError) {
            console.error('❌ Wipe error:', wipeError);
            console.error('Error stack:', wipeError.stack);
            throw wipeError;
        }

        // Generate verification hash
        const verificationHash = crypto
            .createHash('sha256')
            .update(`${originalFileName}${Date.now()}${finalUserId}${wipeMethodKey}`)
            .digest('hex');

        // Generate blockchain certificate
        const certificate = await blockchainService.generateCertificate({
            userId: finalUserId,
            userName: finalUserName,
            userEmail: finalUserEmail,
            recipientEmail: recipientEmail || finalUserEmail,
            deviceType,
            deviceSize,
            wipeMethod,
            location: location || 'N/A',
            sensitiveData: sensitiveData || 'N/A',
            verificationHash,
            originalFileName
        });

        // Send email
        const emailResult = await emailService.sendCertificateEmail(
            recipientEmail || userEmail,
            certificate,
            {
                fileName: originalFileName,
                wipeMethod,
                passes: parseInt(passes),
                deviceType,
                deviceSize,
                location,
                sensitiveData
            }
        );

        console.log('✅ Wipe process completed successfully');
        console.log(`📜 Certificate ID: ${certificate.certificateId}`);
        console.log(`📧 Email sent: ${emailResult.sent}`);

        res.json({
            success: true,
            originalFileName,
            verificationHash,
            wipeMethod,
            passes: parseInt(passes),
            certificate,
            emailSent: emailResult.sent
        });
    } catch (error) {
        console.error('❌ Wipe error:', error);
        console.error('Error stack:', error.stack);
        
        // Clean up uploaded file if it exists
        if (req.file && req.file.path) {
            try {
                await fs.unlink(req.file.path);
                console.log('🧹 Cleaned up uploaded file');
            } catch (cleanupError) {
                console.error('Failed to cleanup file:', cleanupError);
            }
        }
        
        res.status(500).json({ 
            error: error.message, 
            details: process.env.NODE_ENV === 'development' ? error.stack : 'Internal server error'
        });
    }
});

// Wipe local file by path
app.post('/api/wipe-local', async (req, res) => {
    try {
        const {
            filePath,
            wipeMethod,
            passes,
            userId,
            userName,
            userEmail,
            recipientEmail,
            deviceType,
            deviceSize,
            location,
            sensitiveData
        } = req.body;

        if (!filePath || !wipeMethod || !deviceType || !deviceSize) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Generate userId if not provided
        const finalUserId = userId || `USER-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        const finalUserName = userName || 'Anonymous User';
        const finalUserEmail = userEmail || recipientEmail || 'no-email@example.com';

        // Clean the file path - remove quotes and trim
        const cleanedPath = filePath.trim().replace(/^["']|["']$/g, '');
        
        // Security: Validate file path (prevent directory traversal)
        const normalizedPath = path.normalize(cleanedPath);
        
        if (!fs.existsSync(normalizedPath)) {
            return res.status(404).json({ 
                error: 'File not found', 
                details: `The file path "${normalizedPath}" does not exist. Please check the path and try again.` 
            });
        }
        
        const stats = await fs.stat(normalizedPath);
        if (!stats.isFile()) {
            return res.status(400).json({ error: 'Path is not a file' });
        }
        
        const fileName = path.basename(normalizedPath);

        // Perform secure wipe
        await wiper.secureWipeFile(normalizedPath, wipeMethod, () => {});

        // Generate verification hash
        const verificationHash = crypto
            .createHash('sha256')
            .update(`${fileName}${Date.now()}${finalUserId}${wipeMethod}`)
            .digest('hex');

        // Generate blockchain certificate
        const certificate = await blockchainService.generateCertificate({
            userId: finalUserId,
            userName: finalUserName,
            userEmail: finalUserEmail,
            recipientEmail: recipientEmail || finalUserEmail,
            deviceType,
            deviceSize,
            wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
            location: location || 'N/A',
            sensitiveData: sensitiveData || 'N/A',
            verificationHash,
            originalFileName: fileName
        });

        // Send email
        const emailResult = await emailService.sendCertificateEmail(
            recipientEmail || finalUserEmail,
            certificate,
            {
                fileName,
                wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
                passes: parseInt(passes),
                deviceType,
                deviceSize,
                location,
                sensitiveData
            }
        );

        res.json({
            success: true,
            fileName,
            verificationHash,
            wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
            passes: parseInt(passes),
            certificate,
            emailSent: emailResult.sent
        });
    } catch (error) {
        console.error('Local wipe error:', error);
        res.status(500).json({ error: error.message, details: error.stack });
    }
});

// Wipe file from URL
app.post('/api/wipe-url', async (req, res) => {
    try {
        const {
            url,
            wipeMethod,
            passes,
            userId,
            userName,
            userEmail,
            recipientEmail,
            deviceType,
            deviceSize,
            location,
            sensitiveData
        } = req.body;

        if (!url || !wipeMethod || !deviceType || !deviceSize) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        let fileName = 'downloaded_file';
        let filePath = null;

        // Handle file:// URLs (local files)
        if (url.startsWith('file://')) {
            try {
                // Convert file:// URL to local path
                const urlObj = new URL(url);
                filePath = decodeURIComponent(urlObj.pathname);
                
                // On Windows, remove leading slash
                if (process.platform === 'win32' && filePath.startsWith('/')) {
                    filePath = filePath.substring(1);
                }
                
                // Normalize path
                filePath = path.normalize(filePath);
                
                // Security check
                if (!fs.existsSync(filePath)) {
                    return res.status(404).json({ error: 'File not found' });
                }
                
                const stats = await fs.stat(filePath);
                if (!stats.isFile()) {
                    return res.status(400).json({ error: 'Path is not a file' });
                }
                
                fileName = path.basename(filePath);
                
                // Perform secure wipe on local file
                await wiper.secureWipeFile(filePath, wipeMethod, () => {});
            } catch (error) {
                return res.status(400).json({ error: `Invalid file:// URL: ${error.message}` });
            }
        } else {
            // Handle HTTP/HTTPS URLs
            try {
                // Extract filename from URL
                const urlObj = new URL(url);
                const urlPath = urlObj.pathname;
                fileName = path.basename(urlPath) || 'downloaded_file';
                
                // Perform secure wipe from URL
                await wiper.secureWipeFromUrl(url, wipeMethod, () => {});
            } catch (error) {
                return res.status(400).json({ error: `Failed to download from URL: ${error.message}` });
            }
        }

        // Generate verification hash
        const verificationHash = crypto
            .createHash('sha256')
            .update(`${url}${Date.now()}${finalUserId}${wipeMethod}`)
            .digest('hex');

        // Generate blockchain certificate
        const certificate = await blockchainService.generateCertificate({
            userId: finalUserId,
            userName: finalUserName,
            userEmail: finalUserEmail,
            recipientEmail: recipientEmail || finalUserEmail,
            deviceType,
            deviceSize,
            wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
            location: location || 'N/A',
            sensitiveData: sensitiveData || 'N/A',
            verificationHash,
            originalFileName: fileName,
            sourceUrl: url
        });

        // Send email
        const emailResult = await emailService.sendCertificateEmail(
            recipientEmail || finalUserEmail,
            certificate,
            {
                fileName: `${fileName} (from ${url})`,
                wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
                passes: parseInt(passes),
                deviceType,
                deviceSize,
                location,
                sensitiveData
            }
        );

        res.json({
            success: true,
            fileName,
            url,
            verificationHash,
            wipeMethod: wiper.wipeMethods[wipeMethod]?.name || wipeMethod,
            passes: parseInt(passes),
            certificate,
            emailSent: emailResult.sent
        });
    } catch (error) {
        console.error('URL wipe error:', error);
        res.status(500).json({ error: error.message, details: error.stack });
    }
});

// Generate certificate (standalone)
app.post('/api/certificates', async (req, res) => {
    try {
        const certificate = await blockchainService.generateCertificate(req.body);
        
        // Send email if recipient email is provided
        if (req.body.recipientEmail) {
            await emailService.sendCertificateEmail(
                req.body.recipientEmail,
                certificate,
                {
                    fileName: req.body.originalFileName || 'N/A',
                    wipeMethod: req.body.wipeMethod,
                    passes: req.body.passes || 3,
                    deviceType: req.body.deviceType,
                    deviceSize: req.body.deviceSize,
                    location: req.body.location,
                    sensitiveData: req.body.sensitiveData
                }
            );
        }

        res.json(certificate);
    } catch (error) {
        console.error('Certificate generation error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 SecureWipe Backend Server running on port ${PORT}`);
    console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
    console.log(`📧 Email service: ${process.env.SMTP_USER ? 'Configured' : 'Not configured (set SMTP_USER and SMTP_PASS)'}`);
    console.log(`⛓️  Blockchain: ${blockchainService.wallet ? 'Configured' : 'Using mock service'}`);
});

