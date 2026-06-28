# iPhone Setup Guide - Gait Analysis App

## Option 2: Expo WebView Wrapper

This guide will help you run the Gait Analysis app on your iPhone using Expo.

### Method A: Quick Web Access (No Expo Required)
The simplest way - just open the web app in Safari on your iPhone!

1. Deploy the app or use ngrok
2. Open the URL in Safari
3. Allow camera access

### Method B: Expo Wrapper (Native App Experience)

For a native app experience with an icon on your home screen.

#### Step 1: Deploy Your Web App

First, you need a public URL for your web app:

**Using Vercel (Recommended):**
```bash
# From the gait-analysis-capture folder
npx vercel --prod
```

**Using ngrok (For testing):**
```bash
# Terminal 1: Start dev server
npm run dev

# Terminal 2: Create tunnel
npx ngrok http 5173

# Copy the https://xxx.ngrok.io URL
```

#### Step 2: Setup Expo Wrapper

1. **Navigate to the wrapper:**
   ```bash
   cd expo-wrapper
   ```

2. **Install dependencies:**
   ```bash
   # On Windows:
   setup.bat
   
   # Or manually:
   npm install
   ```

3. **Update the URL:**
   Open `App.js` and update this line:
   ```javascript
   const GAIT_APP_URL = 'https://your-url-here'; // YOUR URL
   ```

4. **Start Expo:**
   ```bash
   npx expo start
   ```

5. **Get QR Code:**
   - A QR code will appear in your terminal
   - Also shown in a browser window
   - Scan it with your iPhone camera

#### Step 3: Install on iPhone

1. **Install Expo Go** from the App Store
2. **Scan the QR code** with your iPhone camera
3. **Tap the notification** to open in Expo Go
4. **Allow camera permissions** when prompted

#### Step 4: Add to Home Screen (Optional)

To get a native app icon:

**In Expo Go:**
1. Tap the share button (square with arrow)
2. Scroll down and tap "Add to Home Screen"
3. Name it "Gait Analysis"

**Or build a standalone app:**
```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Build for iOS
eas build --platform ios

# This creates an .ipa file you can install via TestFlight or App Store
```

---

## QR Code Generator

I've also created a web-based QR code generator. Open `iphone-qr.html` in your browser:

```bash
# Deploy the QR code generator
npx vercel --prod iphone-qr.html

# Or open locally and use ngrok
npx serve .
# Then ngrok http 3000
```

Access it with your deployed URL: `https://your-app.vercel.app/iphone-qr.html?url=https://your-gait-app.vercel.app`

---

## Quick Reference

| What You Need | Command |
|---------------|---------|
| Deploy web app | `npx vercel --prod` |
| Create tunnel | `npx ngrok http 5173` |
| Start Expo | `cd expo-wrapper && npx expo start` |
| Install on iPhone | Scan QR code with camera |

---

## Troubleshooting

**"Camera not available" in browser:**
- iOS Safari requires HTTPS for camera access
- Use ngrok or deploy to Vercel (both provide HTTPS)

**QR code won't scan:**
- Make sure your phone and computer are on the same WiFi
- Try using a deployed URL instead of localhost

**App shows white screen:**
- Check that the URL in App.js is correct
- Verify the web app is running and accessible

**Want a real native app?**
- Use `eas build` to create .ipa/.apk files
- Requires Apple Developer account ($99/year) for iOS App Store
- Or use TestFlight for beta testing
