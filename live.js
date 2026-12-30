// 끄투 생방송: 치지직·SOOP·씨미·킥·유튜브에서 "끄투"로 방송 중인 채널을 워커(/lives)에서 받아와 보여줌
// 워커가 받아온 목록을 10분 동안 캐시하므로, 사이트도 받아온 지 10분이 지나야 다시 요청함
// (그 사이에 탭을 다시 열면 이미 받아 둔 목록에서 "몇 분째 방송 중"만 새로 계산)

(function () {
    const view = document.getElementById('live-view');
    const statusEl = document.getElementById('liveStatus');
    const grid = document.getElementById('liveGrid');
    if (!view || !statusEl || !grid) return;

    const LIVES_URL = COUNT_PROXY_URL + 'lives';
    const REFRESH_MS = 10 * 60 * 1000;
    const TIMEOUT_MS = 15000; // 워커가 플랫폼들을 기다리는 시간보다 넉넉히

    const PLATFORMS = {
        chzzk: '치지직',
        soop: 'SOOP',
        cime: '씨미',
        kick: '킥',
        youtube: '유튜브',
    };

    let data = null;      // 워커 응답
    let loadedAt = 0;     // 이 페이지에서 받아온 시각
    let loading = false;
    let loadError = false;

    function isHttpsUrl(value) {
        return typeof value === 'string' && /^https:\/\//i.test(value);
    }

    function platformNames(list) {
        return list.map(p => PLATFORMS[p] || p).join(', ');
    }

    // "1시간 20분째", "35분째", "방금 시작"
    function formatElapsed(iso) {
        const start = Date.parse(iso);
        if (!start) return '';
        const minutes = Math.floor((Date.now() - start) / 60000);
        if (minutes < 1) return '방금 시작';
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        if (h === 0) return `${m}분째`;
        return m === 0 ? `${h}시간째` : `${h}시간 ${m}분째`;
    }

    function formatCheckedAgo(ms) {
        const minutes = Math.floor((Date.now() - ms) / 60000);
        return minutes < 1 ? '방금' : `${minutes}분 전에`;
    }

    function createCard(live) {
        const card = document.createElement('a');
        card.className = 'live-card';
        card.dataset.platform = live.platform;
        if (isHttpsUrl(live.url)) card.href = live.url;
        card.target = '_blank';
        card.rel = 'noopener noreferrer';

        // 썸네일 (16:9) + 플랫폼, 시청자 수
        const thumb = document.createElement('div');
        thumb.className = 'live-thumb';
        if (isHttpsUrl(live.thumbnail)) {
            const img = document.createElement('img');
            img.src = live.thumbnail;
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => img.remove());
            thumb.appendChild(img);
        }
        const platform = document.createElement('span');
        platform.className = 'live-platform';
        platform.textContent = PLATFORMS[live.platform] || live.platform;
        thumb.appendChild(platform);
        if (typeof live.viewers === 'number') {
            const viewers = document.createElement('span');
            viewers.className = 'live-viewers';
            viewers.textContent = `${live.viewers.toLocaleString('ko-KR')}명 시청`;
            thumb.appendChild(viewers);
        }
        card.appendChild(thumb);

        // 제목, 채널, 카테고리·방송 시간
        const body = document.createElement('div');
        body.className = 'live-body';
        const title = document.createElement('div');
        title.className = 'live-title';
        title.textContent = live.title || '(제목 없음)';
        title.title = live.title || '';

        const channel = document.createElement('div');
        channel.className = 'live-channel';
        const avatar = document.createElement('span');
        avatar.className = 'live-avatar';
        avatar.textContent = (live.channel || '?').trim().charAt(0) || '?';
        if (isHttpsUrl(live.channelImage)) {
            const img = document.createElement('img');
            img.src = live.channelImage;
            img.alt = '';
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => img.remove());
            avatar.appendChild(img);
        }
        const channelName = document.createElement('span');
        channelName.className = 'live-channel-name';
        channelName.textContent = live.channel || '';
        channel.append(avatar, channelName);

        const meta = document.createElement('div');
        meta.className = 'live-meta';
        meta.textContent = [live.category, formatElapsed(live.startedAt)].filter(Boolean).join(' · ');

        body.append(title, channel, meta);
        card.appendChild(body);
        return card;
    }

    function render() {
        grid.innerHTML = '';

        if (!data) {
            statusEl.textContent = loading
                ? '방송 목록을 불러오는 중...'
                : '방송 목록을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.';
            return;
        }

        const lives = Array.isArray(data.lives) ? data.lives : [];
        const sources = Array.isArray(data.sources) ? data.sources : [];
        const failed = Array.isArray(data.failed) ? data.failed : [];
        const ok = sources.filter(p => !failed.includes(p));

        const parts = [];
        if (ok.length) parts.push(`${platformNames(ok)}에서 "끄투"로 찾은 방송이에요.`);
        if (data.checkedAt) parts.push(`${formatCheckedAgo(data.checkedAt)} 확인했고, 10분마다 새로 확인해요.`);
        if (failed.length) parts.push(`${platformNames(failed)} 목록은 이번에 불러오지 못했어요.`);
        if (loadError) parts.push('새 목록을 불러오지 못해서 이전 목록을 보여드려요.');
        statusEl.textContent = parts.join(' ');

        if (lives.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'live-empty';
            empty.textContent = ok.length
                ? '지금은 끄투 방송 중인 채널이 없어요.'
                : '지금은 방송 목록을 불러올 수 없어요. 잠시 뒤에 다시 열어 주세요.';
            grid.appendChild(empty);
            return;
        }
        lives.forEach(live => grid.appendChild(createCard(live)));
    }

    async function load() {
        if (loading) return;
        loading = true;
        render();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const res = await fetch(LIVES_URL, { signal: controller.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const body = await res.json();
            if (!body || !Array.isArray(body.lives)) throw new Error('bad response');
            data = body;
            loadedAt = Date.now();
            loadError = false;
        } catch {
            loadError = true;
            loadedAt = 0;
        } finally {
            clearTimeout(timer);
            loading = false;
            if (view.classList.contains('active')) render();
        }
    }

    function show() {
        if (!loading && (!loadedAt || Date.now() - loadedAt >= REFRESH_MS)) load();
        else render();
    }

    window.LiveView = { show };

    // 마지막으로 보던 탭이 생방송이면 (script.js가 먼저 화면을 열어 둠) 바로 받아옴
    if (view.classList.contains('active')) show();
})();
