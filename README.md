# SecureWipe Pro - Secure Data Destruction Platform

A military-grade data destruction platform with blockchain certification and email notifications.

## Features

- ✅ **Real-time Secure Data Deletion** - Multiple wiping algorithms (DoD 5220.22-M, Gutmann, Random, Custom)
- ✅ **Blockchain Certification** - Tamper-evident certificates stored on blockchain
- ✅ **Email Notifications** - Automatic email with deletion details and certificate
- ✅ **Multiple Input Methods** - File upload, URL-based deletion, local file path
- ✅ **Cross-Platform** - Works on desktop and mobile devices
- ✅ **Backend Integration** - Full backend server with secure wiping algorithms

## Installation

### Backend Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
```bash
cp .env.example .env
```

Edit `.env` and configure:
- **SMTP settings** (for email notifications)
- **Blockchain settings** (optional - uses mock service if not configured)

3. Start the server:
```bash
npm start
```

For development with auto-reload:
```bash
npm run dev
```

### Frontend Setup

Simply open `secure wipe.html` in a web browser. No additional setup required.

## Usage

1. **Start the backend server** (port 4000 by default)
2. **Open the HTML file** in your browser
3. **Login** with your personal details
4. **Select a file** using one of three methods:
   - 📁 **Upload File**: Select file from device (works on all devices)
   - 🔗 **URL Wipe**: Paste URL to download and destroy (works on all devices)
   - 💻 **Local Path**: Enter file path directly (desktop only)
5. **Choose wipe method** (DoD, Gutmann, Random, or Custom)
6. **Fill device information** and recipient email
7. **Start wiping** - The file will be permanently destroyed
8. **Receive certificate** - Blockchain certificate generated automatically
9. **Check email** - Certificate and deletion details sent to your email

## Wipe Methods

- **DoD 5220.22-M**: 3 passes (US Department of Defense standard)
- **Gutmann Method**: 35 passes (most secure)
- **Random 7-Pass**: 7 passes (balanced security and speed)
- **Custom Algorithm**: 10 passes (advanced cryptographic wiping)

## Security Features

- Multiple-pass overwriting with random patterns
- Cryptographic verification hashes
- Blockchain-based tamper-evident certificates
- Secure file handling with proper cleanup
- Directory traversal protection

## API Endpoints

- `GET /api/health` - Health check
- `POST /api/wipe` - Wipe uploaded file
- `POST /api/wipe-local` - Wipe local file by path
- `POST /api/wipe-url` - Wipe file from URL
- `POST /api/certificates` - Generate blockchain certificate

## Email Configuration

To enable email notifications, configure SMTP settings in `.env`:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

For Gmail, you'll need to generate an [App Password](https://support.google.com/accounts/answer/185833).

## Blockchain Configuration

The system works with or without blockchain configuration:
- **With blockchain**: Connects to Ethereum network and stores certificates on-chain
- **Without blockchain**: Uses mock service (certificates are still generated but not stored on-chain)

To configure blockchain, set in `.env`:
```env
RPC_URL=http://localhost:8545
PRIVATE_KEY=your-private-key
CONTRACT_ADDRESS=0x...
```

## Important Notes

⚠️ **WARNING**: This tool permanently destroys data. Deleted files CANNOT be recovered.

- Always backup important data before wiping
- Test with non-critical files first
- Ensure you have proper authorization to delete files
- The system logs all deletion activities

## License

ISC

## Support

For issues or questions, check the activity logs in the application interface.

