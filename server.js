const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3030;

// 미들웨어
app.use(cors());
app.use(express.json());
app.use('/bundles', express.static(path.join(__dirname, 'bundles')));

// OTA 업데이트 정보 저장
const updates = {
  ios: [
    {
      version: 2,
      description: 'iOS 테스트 업데이트 v2',
      bundleUrl: `http://localhost:${PORT}/bundles/ios/main.jsbundle.zip`,
      mandatory: false,
    },
    {
      version: 3,
      description: 'iOS 테스트 업데이트 v3 - 새로운 기능 추가',
      bundleUrl: `http://localhost:${PORT}/bundles/ios/main.jsbundle.zip`,
      mandatory: false,
    },
  ],
  android: [
    {
      version: 2,
      description: 'Android 테스트 업데이트 v2',
      bundleUrl: `http://localhost:${PORT}/bundles/android/index.android.bundle.zip`,
      mandatory: false,
    },
    {
      version: 3,
      description: 'Android 테스트 업데이트 v3 - 새로운 기능 추가',
      bundleUrl: `http://localhost:${PORT}/bundles/android/index.android.bundle.zip`,
      mandatory: false,
    },
  ],
};

// 현재 제공할 버전 (이 값을 변경해서 다른 버전 테스트 가능)
let currentVersionToServe = {
  ios: 2,
  android: 2,
};

// POST /check-update - 업데이트 확인
app.post('/check-update', (req, res) => {
  const { platform, currentVersion } = req.body;

  console.log('📱 Update check request:', { platform, currentVersion });

  if (!platform || !['ios', 'android'].includes(platform)) {
    return res.status(400).json({ error: 'Invalid platform' });
  }

  const versionToServe = currentVersionToServe[platform];
  const updateInfo = updates[platform].find(u => u.version === versionToServe);

  if (!updateInfo) {
    return res.status(404).json({ error: 'No update configured' });
  }

  // 현재 버전보다 높은 버전이 있는지 확인
  if (versionToServe > currentVersion) {
    console.log('✅ Update available:', updateInfo);
    return res.json({
      updateAvailable: true,
      version: updateInfo.version.toString(),
      description: updateInfo.description,
      bundleUrl: updateInfo.bundleUrl,
      mandatory: updateInfo.mandatory,
    });
  } else {
    console.log('ℹ️  Already up to date');
    return res.json({
      updateAvailable: false,
    });
  }
});

// GET /set-version/:platform/:version - 제공할 버전 변경 (테스트용)
app.get('/set-version/:platform/:version', (req, res) => {
  const { platform, version } = req.params;
  const versionNum = parseInt(version, 10);

  if (!['ios', 'android'].includes(platform)) {
    return res.status(400).json({ error: 'Invalid platform' });
  }

  if (isNaN(versionNum) || versionNum < 1) {
    return res.status(400).json({ error: 'Invalid version' });
  }

  const updateExists = updates[platform].find(u => u.version === versionNum);
  if (!updateExists) {
    return res.status(404).json({ error: 'Version not found' });
  }

  currentVersionToServe[platform] = versionNum;
  console.log(`🔄 Version changed: ${platform} -> v${versionNum}`);

  res.json({
    success: true,
    platform,
    version: versionNum,
    message: `${platform} version set to ${versionNum}`,
  });
});

// GET /status - 서버 상태 확인
app.get('/status', (req, res) => {
  res.json({
    server: 'OTA Test Server',
    port: PORT,
    currentVersions: currentVersionToServe,
    availableUpdates: {
      ios: updates.ios.map(u => u.version),
      android: updates.android.map(u => u.version),
    },
  });
});

// GET / - 웰컴 페이지
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>OTA Test Server</title>
      <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 50px auto; padding: 20px; }
        h1 { color: #333; }
        .section { margin: 20px 0; padding: 15px; background: #f5f5f5; border-radius: 5px; }
        code { background: #e0e0e0; padding: 2px 5px; border-radius: 3px; }
        .button { display: inline-block; padding: 10px 15px; margin: 5px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; }
        .button:hover { background: #0056b3; }
      </style>
    </head>
    <body>
      <h1>🚀 OTA Test Server</h1>

      <div class="section">
        <h2>현재 상태</h2>
        <p><strong>iOS 제공 버전:</strong> v${currentVersionToServe.ios}</p>
        <p><strong>Android 제공 버전:</strong> v${currentVersionToServe.android}</p>
      </div>

      <div class="section">
        <h2>버전 변경 (Quick Links)</h2>
        <div>
          <strong>iOS:</strong>
          <a href="/set-version/ios/2" class="button">v2</a>
          <a href="/set-version/ios/3" class="button">v3</a>
        </div>
        <div>
          <strong>Android:</strong>
          <a href="/set-version/android/2" class="button">v2</a>
          <a href="/set-version/android/3" class="button">v3</a>
        </div>
      </div>

      <div class="section">
        <h2>API Endpoints</h2>
        <p><code>POST /check-update</code> - 업데이트 확인</p>
        <p><code>GET /set-version/:platform/:version</code> - 제공 버전 변경</p>
        <p><code>GET /status</code> - 서버 상태</p>
      </div>

      <div class="section">
        <h2>사용 방법</h2>
        <ol>
          <li>번들 파일을 <code>bundles/ios/</code> 또는 <code>bundles/android/</code>에 배치</li>
          <li>앱에서 OTA 설정: <code>http://localhost:${PORT}/check-update</code></li>
          <li>위의 버튼으로 제공할 버전 변경</li>
          <li>앱에서 업데이트 확인 테스트</li>
        </ol>
      </div>
    </body>
    </html>
  `);
});

// 서버 시작
app.listen(PORT, () => {
  console.log('=================================');
  console.log('🚀 OTA Test Server Started');
  console.log('=================================');
  console.log(`📍 Server URL: http://localhost:${PORT}`);
  console.log(`📍 Update API: http://localhost:${PORT}/check-update`);
  console.log(`📍 Web UI: http://localhost:${PORT}`);
  console.log('=================================');
  console.log('Current versions:', currentVersionToServe);
  console.log('=================================');
});
