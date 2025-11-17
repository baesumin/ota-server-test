# OTA 테스트 로컬 서버

React Native OTA 업데이트를 테스트하기 위한 간단한 로컬 서버입니다.

## 설치

```bash
cd ota-test-server
npm install
```

## 번들 파일 준비

### 1. 번들 디렉토리 구조 생성

```bash
mkdir -p bundles/ios
mkdir -p bundles/android
```

### 2. 번들 파일 생성

프로젝트 루트에서 아래 명령어를 실행하여 번들 파일을 생성합니다:

**iOS:**
```bash
npm run export-ios
# 생성된 ios/main.jsbundle.zip 파일을 ota-test-server/bundles/ios/로 복사
cp ios/main.jsbundle.zip ota-test-server/bundles/ios/
```

**Android:**
```bash
npm run export-android
# 생성된 android/index.android.bundle.zip 파일을 ota-test-server/bundles/android/로 복사
cp android/index.android.bundle.zip ota-test-server/bundles/android/
```

## 서버 실행

```bash
npm start
```

서버가 `http://localhost:3030`에서 실행됩니다.

## 웹 UI 사용

브라우저에서 `http://localhost:3030`을 열면:
- 현재 제공 중인 버전 확인
- 버튼 클릭으로 제공 버전 변경
- 사용 가능한 API 엔드포인트 확인

## API 엔드포인트

### GET /update.json ⭐
OTA 업데이트 확인 (react-native-ota-hot-update 표준 형식)

**Response:**
```json
{
  "version": 2,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip"
}
```

### POST /check-update
업데이트 확인 (확장 형식 - 롤백 지원)

**Request:**
```json
{
  "platform": "ios",
  "currentVersion": 1
}
```

**Response (업데이트 있음):**
```json
{
  "version": 2,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip",
  "description": "iOS 테스트 업데이트 v2",
  "mandatory": false
}
```

**Response (롤백 필요):**
```json
{
  "version": 2,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip",
  "forceRollback": true,
  "description": "긴급 롤백: v3 → v2",
  "mandatory": true
}
```

**Response (최신 버전):**
```json
{
  "version": 2,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip"
}
```

### GET /set-version/:platform/:version
제공할 버전 변경 (테스트용)

**예시:**
- `http://localhost:3030/set-version/ios/2` - iOS 버전을 2로 설정
- `http://localhost:3030/set-version/android/3` - Android 버전을 3으로 설정

### POST /rollback/:platform
이전 버전으로 롤백

**예시:**
```bash
curl -X POST http://localhost:3030/rollback/ios
```

### GET /version-history/:platform
버전 변경 이력 조회

### GET /status
서버 상태 및 설정 확인

## 앱 설정

앱에서 OTA를 사용하는 방법은 두 가지가 있습니다:

### 방법 1: 표준 형식 (react-native-ota-hot-update 라이브러리)

```typescript
import RNOtaUpdate from 'react-native-ota-hot-update';

// 라이브러리 표준 사용
const updateJsonUrl = Platform.OS === 'ios'
  ? 'http://localhost:3030/update.json'
  : 'http://10.0.2.2:3030/update.json';

RNOtaUpdate.checkUpdate(updateJsonUrl).then(info => {
  if (info && info.version > currentVersion) {
    // 업데이트 다운로드
    RNOtaUpdate.downloadUpdate(info).then(() => {
      // 설치
      RNOtaUpdate.reloadApp();
    });
  }
});
```

### 방법 2: 확장 형식 (롤백 지원)

```typescript
import { Platform } from 'react-native';

const checkForUpdate = async () => {
  const updateUrl = Platform.OS === 'ios'
    ? 'http://localhost:3030/check-update'
    : 'http://10.0.2.2:3030/check-update';

  const response = await fetch(updateUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      platform: Platform.OS,
      currentVersion: 3, // 현재 앱 버전
    }),
  });

  const data = await response.json();

  // 롤백 감지
  if (data.forceRollback) {
    Alert.alert(
      '긴급 업데이트',
      data.description,
      [
        {
          text: '업데이트',
          onPress: async () => {
            await downloadAndInstallBundle(data);
          }
        }
      ],
      { cancelable: false }
    );
  } else if (data.version > currentVersion) {
    // 일반 업데이트
    await downloadAndInstallBundle(data);
  }
};
```

**네트워크 설정 주의사항:**
- iOS 시뮬레이터: `localhost` 사용 가능
- Android 에뮬레이터: `10.0.2.2` 사용 (localhost는 에뮬레이터 자체를 가리킴)
- 실제 디바이스: 컴퓨터의 로컬 IP 주소 사용 (예: `http://192.168.0.10:3030`)

## 테스트 시나리오

앱에서 OtaService를 사용한 실제 테스트 시나리오입니다.

### 초기 설정

먼저 앱에서 OTA 서비스를 초기화합니다:

```typescript
import { OtaService } from '@/domains/ota/ota.service';
import { Platform } from 'react-native';

// OTA 서비스 초기화
OtaService.initialize({
  updateUrl: Platform.OS === 'ios'
    ? 'http://localhost:3030/check-update'
    : 'http://10.0.2.2:3030/check-update',
  autoDownload: false,  // 수동 다운로드
  autoInstall: false,   // 수동 설치
  checkInterval: 0,     // 주기적 확인 비활성화 (수동 테스트)
});

// 초기 버전 설정
await OtaService.setCurrentVersion(1);
```

---

### 시나리오 1: 기본 업데이트 (v1 → v2)

**목적:** 기본 업데이트 확인, 다운로드, 설치 프로세스 검증

#### 1. 서버 설정
- 서버는 기본적으로 v2 제공 (별도 설정 불필요)
- 웹 UI 확인: `http://localhost:3030`

#### 2. 앱에서 업데이트 확인
```typescript
const result = await OtaService.checkForUpdate();

console.log('Update check result:', result);
// 예상 출력:
// {
//   status: 'available',
//   updateInfo: {
//     version: '2',
//     description: 'iOS 테스트 업데이트 v2',
//     bundleUrl: 'http://localhost:3030/bundles/ios/main.jsbundle.zip',
//     mandatory: false
//   }
// }
```

#### 3. 업데이트 다운로드
```typescript
if (result.status === 'available' && result.updateInfo) {
  const downloadResult = await OtaService.downloadUpdate(
    result.updateInfo,
    (progress) => {
      console.log(`다운로드 진행: ${progress.progress}%`);
      console.log(`${progress.receivedBytes} / ${progress.totalBytes} bytes`);
    }
  );

  console.log('Download result:', downloadResult);
  // 예상: { status: 'downloaded', updateInfo: {...} }
}
```

#### 4. 업데이트 적용
```typescript
// 방법 1: 즉시 재시작
await OtaService.applyUpdateNow();

// 방법 2: 나중에 적용 (다음 앱 시작 시)
await OtaService.applyUpdateLater();
Alert.alert('업데이트 완료', '앱을 재시작하면 업데이트가 적용됩니다.');
```

#### 5. 검증
```typescript
// 앱 재시작 후
const currentVersion = await OtaService.getCurrentVersion();
console.log('현재 버전:', currentVersion); // 2

const debugInfo = await OtaService.getDebugInfo();
console.log('Debug info:', debugInfo);
```

#### 예상 서버 로그
```
📱 Update check request: { platform: 'ios', currentVersion: 1 }
✅ Update available: { version: 2, ... }
```

---

### 시나리오 2: 자동 업데이트 프로세스 (v2 → v3)

**목적:** 확인부터 설치까지 전체 프로세스를 한 번에 실행

#### 1. 서버에서 v3로 변경
```bash
# 웹 UI 또는 curl로 서버 버전 변경
curl http://localhost:3030/set-version/ios/3
```

#### 2. 전체 프로세스 실행
```typescript
import { Alert } from 'react-native';

const performUpdate = async () => {
  const result = await OtaService.performFullUpdate({
    applyImmediately: false, // true면 즉시 재시작
    onProgress: (progress) => {
      console.log(`다운로드: ${progress.progress}%`);
    },
    onStatusChange: (status) => {
      console.log('상태 변경:', status);
      // 'checking' | 'downloading' | 'installing' | 'installed' | 'error'

      switch (status) {
        case 'checking':
          Alert.alert('업데이트 확인 중...');
          break;
        case 'downloading':
          Alert.alert('다운로드 중...');
          break;
        case 'installing':
          Alert.alert('설치 중...');
          break;
        case 'installed':
          Alert.alert(
            '업데이트 완료',
            '앱을 재시작하시겠습니까?',
            [
              { text: '나중에', style: 'cancel' },
              {
                text: '재시작',
                onPress: () => OtaService.applyUpdateNow()
              }
            ]
          );
          break;
        case 'error':
          Alert.alert('업데이트 실패');
          break;
      }
    }
  });

  console.log('Update result:', result);
};

// 실행
await performUpdate();
```

#### 예상 출력
```
상태 변경: checking
상태 변경: downloading
다운로드: 25%
다운로드: 50%
다운로드: 75%
다운로드: 100%
상태 변경: installing
상태 변경: installed
Update result: { status: 'installed', updateInfo: {...} }
```

#### 예상 서버 로그
```
🔄 Version changed: ios v2 -> v3
📱 Update check request: { platform: 'ios', currentVersion: 2 }
✅ Update available: { version: 3, ... }
```

---

### 시나리오 3: 최신 버전 확인

**목적:** 이미 최신 버전일 때 불필요한 동작 방지

#### 1. 앱과 서버 상태
```typescript
// 앱 버전: v2
const currentVersion = await OtaService.getCurrentVersion(); // 2
// 서버 제공 버전: v2 (기본값)
```

#### 2. 업데이트 확인
```typescript
const result = await OtaService.checkForUpdate();

console.log('Update result:', result);
// 예상 출력: { status: 'up_to_date' }

if (result.status === 'up_to_date') {
  Alert.alert('알림', '이미 최신 버전을 사용 중입니다.');
}
```

#### 예상 서버 로그
```
📱 Update check request: { platform: 'ios', currentVersion: 2 }
ℹ️  Already up to date
```

---

### 시나리오 4: 롤백 (v3 → v2)

**목적:** 문제 있는 버전을 이전 안정 버전으로 긴급 복구

#### 1. 앱 상태
```typescript
// 앱이 v3로 업데이트된 상태 (문제 발생)
const currentVersion = await OtaService.getCurrentVersion(); // 3
```

#### 2. 서버에서 롤백
```bash
# 웹 UI의 "⏮️ 롤백" 버튼 클릭 또는
curl -X POST http://localhost:3030/rollback/ios
```

#### 3. 앱에서 롤백 감지 및 처리
```typescript
const checkForRollback = async () => {
  const result = await OtaService.checkForUpdate();

  console.log('Check result:', result);

  // 서버 응답에서 forceRollback 확인
  // (checkForUpdate 내부에서 서버 응답을 확인)

  if (result.status === 'available' && result.updateInfo) {
    const currentVer = await OtaService.getCurrentVersion();
    const newVer = parseInt(result.updateInfo.version, 10);

    // 버전이 낮아지는 것 = 롤백
    if (newVer < currentVer) {
      Alert.alert(
        '긴급 업데이트',
        `보안 문제로 인해 이전 버전(v${newVer})으로 복구합니다.`,
        [
          {
            text: '지금 복구',
            onPress: async () => {
              // 다운로드 및 설치
              const downloadResult = await OtaService.downloadUpdate(
                result.updateInfo!,
                (progress) => console.log(`복구 중: ${progress.progress}%`)
              );

              if (downloadResult.status === 'downloaded') {
                // 즉시 재시작
                await OtaService.applyUpdateNow();
              }
            }
          }
        ],
        { cancelable: false } // 취소 불가
      );
    } else {
      // 일반 업데이트
      Alert.alert('업데이트 가능', `v${newVer}로 업데이트할 수 있습니다.`);
    }
  }
};

await checkForRollback();
```

#### 4. 또는 라이브러리의 롤백 기능 사용
```typescript
// 라이브러리에 내장된 롤백 기능
try {
  await OtaService.rollbackUpdate();
  Alert.alert('롤백 완료', '이전 버전으로 복구되었습니다.');

  // 현재 버전 확인
  const version = await OtaService.getCurrentVersion();
  console.log('롤백 후 버전:', version); // 2
} catch (error) {
  console.error('롤백 실패:', error);
  Alert.alert('롤백 실패', '이전 버전으로 복구할 수 없습니다.');
}
```

#### 예상 서버 로그
```
⏮️  Rollback: ios v3 -> v2
📱 Update check request: { platform: 'ios', currentVersion: 3 }
⏮️  Rollback required: 2
```

#### 5. 버전 이력 확인
```bash
curl http://localhost:3030/version-history/ios
```
```json
{
  "platform": "ios",
  "currentVersion": 2,
  "history": [
    { "version": 2, "timestamp": "2024-01-15T10:00:00Z" },
    { "version": 3, "previousVersion": 2, "timestamp": "2024-01-20T14:30:00Z" }
  ]
}
```

---

### 시나리오 5: 주기적 업데이트 확인

**목적:** 백그라운드에서 자동으로 업데이트 확인

#### 설정
```typescript
// 30분마다 자동 확인
OtaService.initialize({
  updateUrl: Platform.OS === 'ios'
    ? 'http://localhost:3030/check-update'
    : 'http://10.0.2.2:3030/check-update',
  autoDownload: true,   // 자동 다운로드
  autoInstall: false,   // 수동 설치 (사용자 확인 필요)
  checkInterval: 30 * 60 * 1000, // 30분
});

// 또는 수동 시작
OtaService.startPeriodicCheck(30 * 60 * 1000);
```

#### 중지
```typescript
// 주기적 확인 중지
OtaService.stopPeriodicCheck();
```

---

### 디버깅 팁

#### 1. 현재 상태 확인
```typescript
const debugInfo = await OtaService.getDebugInfo();
console.log('=== OTA Debug Info ===');
console.log('현재 버전:', debugInfo.currentVersion);
console.log('설정:', debugInfo.config);
console.log('저장된 버전:', debugInfo.savedVersion);
console.log('메타데이터:', debugInfo.metadata);
```

#### 2. 업데이트 메타데이터 활용
```typescript
// 업데이트 정보 저장
await OtaService.setUpdateMetadata({
  lastUpdateTime: new Date().toISOString(),
  previousVersion: 2,
  currentVersion: 3,
  updateSource: 'server',
});

// 나중에 조회
const metadata = await OtaService.getUpdateMetadata();
console.log('업데이트 이력:', metadata);
```

#### 3. 업데이트 제거
```typescript
// 다운로드된 업데이트 제거 (네이티브 버전으로 복귀)
OtaService.removeUpdate(true); // true = 제거 후 재시작
```

---

### 시나리오 요약

| 시나리오 | 앱 버전 | 서버 버전 | 주요 API | 결과 |
|---------|---------|----------|---------|------|
| 1. 기본 업데이트 | v1 | v2 | `checkForUpdate()` + `downloadUpdate()` | ✅ v2 다운로드 |
| 2. 자동 프로세스 | v2 | v3 | `performFullUpdate()` | ✅ v3 자동 설치 |
| 3. 최신 버전 | v2 | v2 | `checkForUpdate()` | ℹ️ 업데이트 없음 |
| 4. 롤백 | v3 | v2 | `rollbackUpdate()` 또는 수동 | ⏮️ v2로 복구 |
| 5. 주기적 확인 | any | any | `startPeriodicCheck()` | 🔄 자동 확인 |

---

## 업데이트 vs 롤백 플로우 비교

### 📈 최신 버전으로 업데이트 (v2 → v3)

#### 서버에서 할 일:
```bash
# 방법 1: 웹 UI 사용
# http://localhost:3030 접속 → "v3" 버튼 클릭

# 방법 2: API 직접 호출
curl http://localhost:3030/set-version/ios/3

# 응답:
# {
#   "success": true,
#   "platform": "ios",
#   "version": 3,
#   "previousVersion": 2,
#   "message": "ios version set to 3"
# }
```

#### 앱에서 할 일:
```typescript
// 1. 업데이트 확인
const result = await OtaService.checkForUpdate();
console.log('Check result:', result);
// {
//   status: 'available',
//   updateInfo: {
//     version: '3',
//     description: 'iOS 테스트 업데이트 v3',
//     bundleUrl: 'http://localhost:3030/bundles/ios/main.jsbundle.zip',
//     mandatory: false
//   }
// }

// 2. 버전 비교 확인
const currentVer = await OtaService.getCurrentVersion(); // 2
const newVer = parseInt(result.updateInfo.version, 10); // 3
console.log(`${currentVer} → ${newVer}`); // "2 → 3" ✅ 업그레이드

// 3. 다운로드
if (result.status === 'available') {
  const downloadResult = await OtaService.downloadUpdate(
    result.updateInfo,
    (progress) => console.log(`다운로드: ${progress.progress}%`)
  );

  // 4. 설치
  if (downloadResult.status === 'downloaded') {
    Alert.alert(
      '업데이트 완료',
      'v3로 업데이트되었습니다. 앱을 재시작하시겠습니까?',
      [
        { text: '나중에', style: 'cancel' },
        { text: '재시작', onPress: () => OtaService.applyUpdateNow() }
      ]
    );
  }
}
```

#### 서버 응답 (POST /check-update):
```json
{
  "version": 3,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip",
  "description": "iOS 테스트 업데이트 v3 - 새로운 기능 추가",
  "mandatory": false
}
```

#### 서버 로그:
```
🔄 Version changed: ios v2 -> v3
📱 Update check request: { platform: 'ios', currentVersion: 2 }
✅ Update available: { version: 3, ... }
```

---

### ⏮️ 이전 버전으로 롤백 (v3 → v2)

#### 서버에서 할 일:
```bash
# 방법 1: 웹 UI 사용
# http://localhost:3030 접속 → "⏮️ 롤백" 버튼 클릭

# 방법 2: API 직접 호출
curl -X POST http://localhost:3030/rollback/ios

# 응답:
# {
#   "success": true,
#   "platform": "ios",
#   "rolledBackFrom": 3,
#   "rolledBackTo": 2,
#   "message": "ios rolled back from v3 to v2"
# }
```

#### 앱에서 할 일:

**옵션 1: 서버 롤백 자동 감지 (권장)**
```typescript
// 1. 업데이트 확인 (서버가 v2로 롤백된 상태)
const result = await OtaService.checkForUpdate();
console.log('Check result:', result);
// {
//   status: 'available',
//   updateInfo: {
//     version: '2',  // ⚠️ 현재(v3)보다 낮은 버전!
//     description: '긴급 롤백: v3 → v2',
//     bundleUrl: '...',
//     mandatory: true
//   }
// }

// 2. 버전 비교로 롤백 감지
const currentVer = await OtaService.getCurrentVersion(); // 3
const newVer = parseInt(result.updateInfo.version, 10); // 2

if (newVer < currentVer) {
  // 🔑 롤백 상황 감지!
  console.log(`⏮️ 롤백 감지: ${currentVer} → ${newVer}`);

  Alert.alert(
    '긴급 업데이트',
    '보안 문제가 발견되어 안정 버전(v2)으로 복구합니다.',
    [
      {
        text: '지금 복구',
        onPress: async () => {
          // 3. v2 다운로드
          const downloadResult = await OtaService.downloadUpdate(
            result.updateInfo,
            (progress) => console.log(`복구 중: ${progress.progress}%`)
          );

          // 4. 즉시 설치 (강제)
          if (downloadResult.status === 'downloaded') {
            await OtaService.applyUpdateNow(); // 즉시 재시작
          }
        }
      }
    ],
    { cancelable: false } // 취소 불가
  );
} else if (newVer > currentVer) {
  // 일반 업데이트
  console.log(`✅ 업데이트: ${currentVer} → ${newVer}`);
}
```

**옵션 2: 라이브러리 내장 롤백 기능 사용**
```typescript
// 앱에서 직접 롤백 트리거 (서버 무관)
try {
  await OtaService.rollbackUpdate();
  Alert.alert('롤백 완료', '이전 버전으로 복구되었습니다.');

  const version = await OtaService.getCurrentVersion();
  console.log('롤백 후 버전:', version); // 2
} catch (error) {
  Alert.alert('롤백 실패', '이전 번들을 찾을 수 없습니다.');
}
```

#### 서버 응답 (POST /check-update):
```json
{
  "version": 2,
  "downloadAndroidUrl": "http://localhost:3030/bundles/android/index.android.bundle.zip",
  "downloadIosUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip",
  "forceRollback": true,
  "description": "긴급 롤백: v3 → v2",
  "mandatory": true
}
```

#### 서버 로그:
```
⏮️  Rollback: ios v3 -> v2
📱 Update check request: { platform: 'ios', currentVersion: 3 }
⏮️  Rollback required: 2
```

---

## 핵심 차이점 요약

| 항목 | 업데이트 (v2→v3) | 롤백 (v3→v2) |
|-----|----------------|-------------|
| **서버 설정** | `curl http://localhost:3030/set-version/ios/3` | `curl -X POST http://localhost:3030/rollback/ios` |
| **버전 비교** | `newVer > currentVer` (3 > 2) ✅ | `newVer < currentVer` (2 < 3) ⚠️ |
| **서버 응답 플래그** | `forceRollback`: 없음 또는 `false` | `forceRollback`: `true` 🔑 |
| **mandatory** | `false` (선택적) | `true` (필수) |
| **사용자 선택** | "나중에" / "지금" 선택 가능 | "지금" 강제 (취소 불가) |
| **앱 재시작** | `applyUpdateLater()` 가능 | `applyUpdateNow()` 즉시 권장 |
| **description** | "새로운 기능 추가" | "긴급 롤백: v3 → v2" |

---

## 전체 플로우 다이어그램

### 업데이트 플로우:
```
[서버] curl set-version/ios/3
   ↓
[서버] 버전 v2 → v3 변경
   ↓
[앱] checkForUpdate() 호출
   ↓
[서버] 응답: version=3, forceRollback=false
   ↓
[앱] 버전 비교: 3 > 2 ✅ 업데이트
   ↓
[앱] downloadUpdate() → v3 다운로드
   ↓
[앱] Alert: "나중에" / "재시작"
   ↓
[앱] applyUpdateNow() 또는 applyUpdateLater()
   ↓
[결과] 앱 v3로 업데이트 완료
```

### 롤백 플로우:
```
[서버] curl -X POST rollback/ios
   ↓
[서버] 버전 v3 → v2 롤백
   ↓
[앱] checkForUpdate() 호출
   ↓
[서버] 응답: version=2, forceRollback=true, mandatory=true
   ↓
[앱] 버전 비교: 2 < 3 ⚠️ 롤백 감지!
   ↓
[앱] Alert: "지금 복구" (취소 불가)
   ↓
[앱] downloadUpdate() → v2 다운로드
   ↓
[앱] applyUpdateNow() 즉시 재시작
   ↓
[결과] 앱 v2로 롤백 완료
```

## 트러블슈팅

### 번들 파일을 찾을 수 없음
- `bundles/ios/` 또는 `bundles/android/` 디렉토리에 zip 파일이 있는지 확인
- 파일명이 정확한지 확인 (`main.jsbundle.zip`, `index.android.bundle.zip`)

### 연결 실패
- 서버가 실행 중인지 확인
- iOS 시뮬레이터/Android 에뮬레이터에서 올바른 IP 주소 사용 확인
- 방화벽 설정 확인

### 업데이트가 적용되지 않음
- 앱을 완전히 종료 후 재시작
- 캐시 삭제 후 재시도
- 버전 번호가 올바르게 증가하는지 확인

## 서버 로그 예시

```
🚀 OTA Test Server Started
📍 Server URL: http://localhost:3030
📍 Update API: http://localhost:3030/check-update
Current versions: { ios: 2, android: 2 }
=================================
📱 Update check request: { platform: 'ios', currentVersion: 1 }
✅ Update available: {
  version: 2,
  description: 'iOS 테스트 업데이트 v2',
  bundleUrl: 'http://localhost:3030/bundles/ios/main.jsbundle.zip',
  mandatory: false
}
```
