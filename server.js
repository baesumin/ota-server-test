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
      bundleUrl: `http://10.0.2.2:${PORT}/bundles/android/index.android.bundle.zip`,
      mandatory: false,
    },
    {
      version: 3,
      description: 'Android 테스트 업데이트 v3 - 새로운 기능 추가',
      bundleUrl: `http://10.0.2.2:${PORT}/bundles/android/index.android.bundle.zip`,
      mandatory: false,
    },
  ],
};

// 현재 제공할 버전 (이 값을 변경해서 다른 버전 테스트 가능)
let currentVersionToServe = {
  ios: 2,
  android: 2,
};

// 버전 변경 이력 저장 (롤백용)
const versionHistory = {
  ios: [{ version: 2, timestamp: new Date().toISOString() }],
  android: [{ version: 2, timestamp: new Date().toISOString() }],
};

// GET /update.json - OTA 업데이트 확인 (라이브러리 표준 형식)
app.get('/update.json', (req, res) => {
  console.log('📱 Update check request (GET /update.json)');

  const iosVersionToServe = currentVersionToServe.ios;
  const androidVersionToServe = currentVersionToServe.android;

  const iosUpdate = updates.ios.find(u => u.version === iosVersionToServe);
  const androidUpdate = updates.android.find(u => u.version === androidVersionToServe);

  if (!iosUpdate || !androidUpdate) {
    return res.status(404).json({ error: 'No update configured' });
  }

  // react-native-ota-hot-update 표준 형식
  res.json({
    version: Math.max(iosVersionToServe, androidVersionToServe), // 가장 높은 버전 사용
    downloadAndroidUrl: androidUpdate.bundleUrl,
    downloadIosUrl: iosUpdate.bundleUrl,
  });
});

// POST /check-update - 업데이트 확인 (확장된 형식 - 롤백 지원)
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
      version: updateInfo.version, // 숫자 타입으로 변경
      downloadAndroidUrl: updates.android.find(u => u.version === currentVersionToServe.android)?.bundleUrl,
      downloadIosUrl: updates.ios.find(u => u.version === currentVersionToServe.ios)?.bundleUrl,
      bundleUrl: updates.android.find(u => u.version === currentVersionToServe.android)?.bundleUrl,
      // 추가 정보 (선택적)
      description: updateInfo.description,
      mandatory: updateInfo.mandatory,
      updateAvailable: true
    });
  } else if (versionToServe < currentVersion) {
    // 🔑 롤백 필요 (서버 버전이 더 낮음)
    console.log('⏮️  Rollback required:', versionToServe);
    return res.json({
      version: updateInfo.version,
      downloadAndroidUrl: updates.android.find(u => u.version === currentVersionToServe.android)?.bundleUrl,
      downloadIosUrl: updates.ios.find(u => u.version === currentVersionToServe.ios)?.bundleUrl,
      forceRollback: true, // 🔑 롤백 플래그
      description: `긴급 롤백: v${currentVersion} → v${versionToServe}`,
      mandatory: true,
    });
  } else {
    console.log('ℹ️  Already up to date');
    return res.json({
      version: currentVersion,
      downloadAndroidUrl: updateInfo.bundleUrl,
      downloadIosUrl: updateInfo.bundleUrl,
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

  const previousVersion = currentVersionToServe[platform];
  currentVersionToServe[platform] = versionNum;

  // 버전 변경 이력에 추가
  versionHistory[platform].push({
    version: versionNum,
    previousVersion: previousVersion,
    timestamp: new Date().toISOString(),
  });

  console.log(`🔄 Version changed: ${platform} v${previousVersion} -> v${versionNum}`);

  res.json({
    success: true,
    platform,
    version: versionNum,
    previousVersion: previousVersion,
    message: `${platform} version set to ${versionNum}`,
  });
});

// POST /rollback/:platform - 이전 버전으로 롤백
app.post('/rollback/:platform', (req, res) => {
  const { platform } = req.params;

  if (!['ios', 'android'].includes(platform)) {
    return res.status(400).json({ error: 'Invalid platform' });
  }

  const history = versionHistory[platform];

  // 최소 2개의 이력이 있어야 롤백 가능 (현재 버전 + 이전 버전)
  if (history.length < 2) {
    return res.status(400).json({
      error: 'No previous version to rollback to',
      message: '롤백할 이전 버전이 없습니다.'
    });
  }

  // 현재 버전 제거
  history.pop();

  // 이전 버전 가져오기
  const previousEntry = history[history.length - 1];
  const previousVersion = previousEntry.version;

  // 해당 버전이 존재하는지 확인
  const updateExists = updates[platform].find(u => u.version === previousVersion);
  if (!updateExists) {
    return res.status(404).json({
      error: 'Previous version not found',
      message: '이전 버전을 찾을 수 없습니다.'
    });
  }

  const currentVersion = currentVersionToServe[platform];
  currentVersionToServe[platform] = previousVersion;

  console.log(`⏮️  Rollback: ${platform} v${currentVersion} -> v${previousVersion}`);

  res.json({
    success: true,
    platform,
    rolledBackFrom: currentVersion,
    rolledBackTo: previousVersion,
    message: `${platform} rolled back from v${currentVersion} to v${previousVersion}`,
  });
});

// GET /version-history/:platform - 버전 변경 이력 조회
app.get('/version-history/:platform', (req, res) => {
  const { platform } = req.params;

  if (!['ios', 'android'].includes(platform)) {
    return res.status(400).json({ error: 'Invalid platform' });
  }

  res.json({
    platform,
    currentVersion: currentVersionToServe[platform],
    history: versionHistory[platform],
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
          <button class="button" style="background: #dc3545;" onclick="rollback('ios')">⏮️ 롤백</button>
        </div>
        <div>
          <strong>Android:</strong>
          <a href="/set-version/android/2" class="button">v2</a>
          <a href="/set-version/android/3" class="button">v3</a>
          <button class="button" style="background: #dc3545;" onclick="rollback('android')">⏮️ 롤백</button>
        </div>
      </div>

      <div class="section">
        <h2>API Endpoints</h2>
        <p><code>GET /update.json</code> - ⭐ OTA 업데이트 확인 (표준 형식)</p>
        <p><code>POST /check-update</code> - 업데이트 확인 (확장 형식, 롤백 지원)</p>
        <p><code>GET /set-version/:platform/:version</code> - 제공 버전 변경</p>
        <p><code>POST /rollback/:platform</code> - 이전 버전으로 롤백</p>
        <p><code>GET /version-history/:platform</code> - 버전 변경 이력 조회</p>
        <p><code>GET /status</code> - 서버 상태</p>
      </div>

      <div class="section">
        <h2>사용 방법</h2>
        <ol>
          <li>번들 파일을 <code>bundles/ios/</code> 또는 <code>bundles/android/</code>에 배치</li>
          <li>앱에서 OTA 설정:
            <ul>
              <li>표준 형식: <code>http://localhost:${PORT}/update.json</code></li>
              <li>확장 형식 (롤백 지원): <code>http://localhost:${PORT}/check-update</code></li>
            </ul>
          </li>
          <li>위의 버튼으로 제공할 버전 변경</li>
          <li>앱에서 업데이트 확인 테스트</li>
          <li>필요시 롤백 버튼으로 이전 버전으로 복구</li>
        </ol>

        <h3>응답 형식 차이</h3>
        <p><strong>GET /update.json</strong> (표준):</p>
        <pre><code>{
  "version": 2,
  "downloadAndroidUrl": "...",
  "downloadIosUrl": "..."
}</code></pre>

        <p><strong>POST /check-update</strong> (확장 - 롤백 지원):</p>
        <pre><code>{
  "version": 2,
  "downloadAndroidUrl": "...",
  "downloadIosUrl": "...",
  "forceRollback": true,  // 롤백 필요시
  "description": "...",
  "mandatory": true
}</code></pre>
      </div>

      <script>
        async function rollback(platform) {
          if (!confirm(\`\${platform} 플랫폼을 이전 버전으로 롤백하시겠습니까?\`)) {
            return;
          }

          try {
            const response = await fetch(\`/rollback/\${platform}\`, {
              method: 'POST',
            });
            const data = await response.json();

            if (data.success) {
              alert(\`✅ 롤백 완료!\\n\${data.message}\`);
              location.reload();
            } else {
              alert(\`❌ 롤백 실패: \${data.error || data.message}\`);
            }
          } catch (error) {
            alert(\`❌ 롤백 실패: \${error.message}\`);
          }
        }
      </script>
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
