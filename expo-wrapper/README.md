# Gait Analysis - Expo Wrapper

This is an Expo wrapper that packages the Gait Analysis web app as a native iOS/Android app.

## Quick Start

### Prerequisites
- Node.js installed
- Expo CLI: `npm install -g expo-cli`
- Expo Go app installed on your iPhone (from App Store)

### Setup

1. **Install dependencies:**
   ```bash
   cd expo-wrapper
   npm install
   ```

2. **Update the URL in `App.js`:**
   ```javascript
   const GAIT_APP_URL = 'https://your-deployed-app.vercel.app'; // Change this!
   ```
   
   Options for the URL:
   - **Deployed app**: Use your Vercel/Netlify URL (e.g., `https://gait-analysis-capture.vercel.app`)
   - **Local development**: Use ngrok to tunnel localhost:
     ```bash
     npx ngrok http 5173
     # Then use the https://xxx.ngrok.io URL
     ```

3. **Start the Expo server:**
   ```bash
   npx expo start
   ```

4. **Scan the QR code** with your iPhone camera or the Expo Go app

### Deploying Your Web App First

Before using this wrapper, you need to deploy the web app:

**Option A: Vercel (Recommended)**
```bash
cd ..
npx vercel --prod
# Copy the deployed URL
```

**Option B: Netlify**
```bash
cd ..
npx netlify deploy --prod --dir=dist
```

**Option C: Local tunnel with ngrok**
```bash
cd ..
npm run dev &  # Start dev server
npx ngrok http 5173  # In another terminal
```

## How It Works

This wrapper loads the Gait Analysis web app in a WebView with:
- Camera access enabled for MediaPipe
- JavaScript support for 3D rendering
- Mobile viewport optimization
- Native app wrapper for App Store distribution

## Building Native App (Optional)

To create a standalone .ipa/.apk file without Expo Go:

```bash
# Install EAS CLI
npm install -g eas-cli

# Configure build
eas build:configure

# Build for iOS
eas build --platform ios

# Build for Android
eas build --platform android
```

## Troubleshooting

**Camera not working?**
- Make sure you've updated `GAIT_APP_URL` in App.js
- If using ngrok, ensure the tunnel is running
- Check that the web app URL is accessible

**QR code not scanning?**
- Make sure your phone is on the same network as your computer
- Try using a deployed URL instead of localhost
- Check that Expo Go app is installed

**White screen?**
- Verify the URL in App.js is correct and accessible
- Check Metro bundler logs for errors
- Try clearing cache: `npx expo start --clear`
