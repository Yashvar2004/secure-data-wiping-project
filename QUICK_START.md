# 🚀 Quick Start Guide

## Step 1: Install Dependencies (One Time)

Run this command in the project directory:
```bash
npm install
```

Or use the setup script:
```bash
setup.bat
```

## Step 2: Configure Email (Optional but Recommended)

1. Copy `env.example.txt` to `.env`
2. Edit `.env` and add your email settings:

```env
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

**For Gmail:**
- Go to: https://myaccount.google.com/apppasswords
- Generate an App Password
- Use it in `SMTP_PASS`

## Step 3: Start the Backend Server

```bash
npm start
```

You should see:
```
🚀 SecureWipe Backend Server running on port 4000
📡 Health check: http://localhost:4000/api/health
```

## Step 4: Open the Frontend

Simply open `secure wipe.html` in your web browser.

## Step 5: Test It!

1. **Login** with your details
2. **Check Backend Status** - Should show green "Connected" dot
3. **Select a test file** (use a non-important file first!)
4. **Choose wipe method** (DoD is fastest for testing)
5. **Fill device info** and **email address**
6. **Click "Upload & Wipe"**
7. **Wait for completion** - File will be permanently deleted
8. **Check your email** - Certificate will be sent automatically

## ✅ That's It!

Your secure data wiping platform is now fully functional!

## 🎯 Three Ways to Delete Files

1. **📁 Upload File** - Select from device (works everywhere)
2. **🔗 URL Wipe** - Paste URL to download and destroy
3. **💻 Local Path** - Enter file path directly (desktop only)

## 📧 Email Notifications

After each deletion, you'll receive an email with:
- Blockchain certificate
- Deletion details
- Verification hash
- All metadata

## ⚠️ Important Reminders

- **Files are PERMANENTLY deleted** - cannot be recovered
- **Test with non-important files first**
- **Backup important data** before wiping
- **Email is optional** - system works without it

## 🆘 Troubleshooting

**Backend won't start?**
- Check if port 4000 is available
- Make sure Node.js is installed: `node --version`

**Frontend can't connect?**
- Make sure backend is running
- Check browser console for errors

**Email not sending?**
- Verify SMTP settings in `.env`
- Check server console for errors
- System works without email (certificates still generated)

## 📚 More Information

- See `README.md` for full documentation
- See `FEATURES.md` for complete feature list
- See `SETUP_INSTRUCTIONS.md` for detailed setup

