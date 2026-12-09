#!/usr/bin/env bash
set -euo pipefail

# One-shot Cloud Home Server bootstrap for AWS EC2 Ubuntu 24.04 ARM64 (`t4g.small`: 2 vCPU, 2 GB RAM, ~$12/mo in AWS credits).
# Run this on your fresh EC2 instance after SSHing in:
#   curl -fsSL https://raw.githubusercontent.com/OmkarKovvali/hinditutor/main/cloud/setup-ec2.sh | bash

echo "==> 1/5 Installing Node 22, ffmpeg, git, and pm2..."
sudo apt-get update -y
sudo apt-get install -y curl git ffmpeg ca-certificates
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo npm install -g pm2

echo "==> 2/5 Installing Tailscale..."
if ! command -v tailscale >/dev/null 2>&1; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

echo "==> 3/5 Cloning and building hinditutor..."
APP_DIR="$HOME/hinditutor"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone https://github.com/OmkarKovvali/hinditutor.git "$APP_DIR"
else
  git -C "$APP_DIR" pull --ff-only
fi

cd "$APP_DIR"
rm -f package-lock.json
npm install --no-audit --no-fund --no-package-lock
git checkout -- package-lock.json
npm run build

echo "==> 4/5 Checking .env.local..."
if [ ! -f "$APP_DIR/.env.local" ]; then
  cat > "$APP_DIR/.env.local" <<'EOF'
SARVAM_API_KEY=PASTE_YOUR_SARVAM_KEY_HERE
ANTHROPIC_API_KEY=PASTE_YOUR_ANTHROPIC_KEY_HERE
EOF
  echo "⚠️  Created $APP_DIR/.env.local — fill in your keys before starting Vaani:"
  echo "    nano $APP_DIR/.env.local"
fi

echo "==> 5/5 Next two manual commands (takes 30 seconds):"
echo "  1) Authenticate Tailscale + expose Vaani over private HTTPS:"
echo "       sudo tailscale up"
echo "       sudo tailscale serve --bg 3001"
echo "  2) Start Vaani 24/7 with pm2 (after filling .env.local):"
echo "       cd $APP_DIR && pm2 start 'npm run start --workspace=@hinditutor/voice-relay' --name vaani && pm2 save && pm2 startup"
echo ""
echo "✅ Done! Open the https://<your-node>.tailXXXX.ts.net URL printed by 'tailscale serve status' on your iPhone Safari → Add to Home Screen."
