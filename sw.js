/* 헌옷 내수 계산기 — 서비스 워커
   앱 껍데기(index.html · manifest · 아이콘)를 캐시해 오프라인에서도 열린다.
   · 화면 이동(navigation): 네트워크 우선 → 실패하면 마지막으로 받은 화면
   · 그 밖의 정적 파일: 캐시 우선 → 없으면 네트워크
   정산 내역·저울 사진은 Firebase Firestore(다른 오리진)라 이 워커가 건드리지 않는다.
   Firebase SDK(www.gstatic.com)만 따로 캐시한다. */
const CACHE = 'dream-naesu-v19';   /* v18: 🔒 전앱 화면·입력·사진 유지 — 입력 즉시 초안 저장(디바운스 0) · 보던 탭(dn_tab_v1)·탭별 스크롤(dn_ui_v1) 복원 · PIN 세션·사진 IndexedDB 유지   /* v17: 다시 연결되면 '실시간'으로 복귀 · v15 불러와서 고치기 · v14 오프라인/복원 수정 */
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      /* 이 앱(dream-naesu-v*)의 옛 캐시만 지운다 — 같은 오리진의 다른 드림 앱 캐시는 건드리지 않는다 */
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('dream-naesu-v') === 0).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* Firebase SDK: 한 번 받으면 캐시에서 (오프라인에서도 앱이 뜨게) */
  if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => hit))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/dream-naesu/duck/') === 0) return;   /* 오리털 계산기는 다른 앱 */

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
