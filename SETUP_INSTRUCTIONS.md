# Quick Setup Instructions

## Step 1: Install Dependencies

Run the setup script:
```bash
setup.bat
```

Or manually:
```bash
npm install
```

## Step 2: Configure Environment

1. Copy `env.example.txt` to `.env`
2. Edit `.env` and add your email settings:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

**For Gmail users:**
- Enable 2-factor authentication
- Generate an App Password: https://support.google.com/accounts/answer/185833
- Use the App Password (not your regular password) in SMTP_PASS

## Step 3: Start the Backend Server

```bash
npm start
```

The server will run on `http://localhost:4000`

## Step 4: Open the Frontend

Simply open `secure wipe.html` in your web browser.

## Testing

1. Open the HTML file in your browser
2. Fill in the login form
3. Check that the backend status shows "Connected" (green dot in header)
4. Try uploading a test file and wiping it

## Troubleshooting

### Backend won't start
- Make sure port 4000 is not in use
- Check that Node.js is installed: `node --version`
- Check that npm is installed: `npm --version`

### Email not sending
- Verify SMTP settings in `.env`
- For Gmail, make sure you're using an App Password
- Check the server console for error messages

### Frontend can't connect to backend
- Make sure the backend server is running
- Check the BACKEND_URL in the HTML (should be `http://localhost:4000`)
- Check browser console for CORS errors

### File deletion not working
- Make sure you have write permissions to the file
- Check that the file path is correct
- On Windows, use double backslashes: `C:\\Users\\...`

## Features

✅ Real-time secure file deletion
✅ Multiple wiping algorithms (DoD, Gutmann, Random, Custom)
✅ Blockchain certification
✅ Email notifications with certificates
✅ Works on desktop and mobile
✅ URL-based deletion
✅ Local file path deletion

