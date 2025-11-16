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

### POST /check-update
업데이트 확인 요청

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
  "updateAvailable": true,
  "version": "2",
  "description": "iOS 테스트 업데이트 v2",
  "bundleUrl": "http://localhost:3030/bundles/ios/main.jsbundle.zip",
  "mandatory": false
}
```

**Response (최신 버전):**
```json
{
  "updateAvailable": false
}
```

### GET /set-version/:platform/:version
제공할 버전 변경 (테스트용)

**예시:**
- `http://localhost:3030/set-version/ios/2` - iOS 버전을 2로 설정
- `http://localhost:3030/set-version/android/3` - Android 버전을 3으로 설정

### GET /status
서버 상태 및 설정 확인

## 앱 설정

앱에서 OTA 서비스를 초기화할 때 아래와 같이 설정합니다:

```typescript
import { OtaService } from '@/domains/ota/ota.service';

// 로컬 테스트용 설정
OtaService.initialize({
  updateUrl: 'http://localhost:3030/check-update',
  autoDownload: false,
  autoInstall: false,
  checkInterval: 0, // 수동으로만 확인
});
```

**주의:**
- iOS 시뮬레이터: `localhost` 사용 가능
- Android 에뮬레이터: `10.0.2.2` 사용 (Android는 localhost가 에뮬레이터 자체를 가리킴)
  ```typescript
  updateUrl: Platform.OS === 'ios'
    ? 'http://localhost:3030/check-update'
    : 'http://10.0.2.2:3030/check-update'
  ```
- 실제 디바이스: 컴퓨터의 로컬 IP 주소 사용 (예: `http://192.168.0.10:3030/check-update`)

## 테스트 시나리오

### 시나리오 1: 기본 업데이트 테스트

1. 앱에서 초기 버전을 1로 설정
   ```typescript
   await OtaService.setCurrentVersion(1);
   ```

2. 서버에서 v2 제공 설정 (기본값)

3. 앱에서 "업데이트 확인" 버튼 클릭

4. v2 업데이트 다운로드 및 설치

5. 앱 재시작하여 업데이트 적용 확인

### 시나리오 2: 버전 업그레이드 테스트

1. 앱이 v2로 업데이트된 상태

2. 웹 UI에서 v3로 변경: `http://localhost:3030/set-version/ios/3`

3. 앱에서 다시 "업데이트 확인" 클릭

4. v3 업데이트 확인

### 시나리오 3: 최신 버전 확인

1. 앱이 v2 상태, 서버도 v2 제공

2. 앱에서 "업데이트 확인" 클릭

3. "이미 최신 버전을 사용 중입니다" 메시지 확인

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
