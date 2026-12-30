const servers = window.servers;

// ========== Event Helpers ==========

// 진행 중인 이벤트 전체를 종료일이 빠른 순으로 반환
function getActiveEvents(serverId) {
    const events = window.events && window.events[serverId];
    if (!events) return [];
    // 배열이 아닌 단일 이벤트 객체(구 형식)도 지원
    const eventList = Array.isArray(events) ? events : [events];
    // ISO 날짜 문자열(YYYY-MM-DD)을 UTC가 아닌 로컬 시간 기준으로 파싱
    const parseLocal = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return eventList
        .filter(event => {
            const start = parseLocal(event.startDate);
            const end = parseLocal(event.endDate);
            end.setHours(23, 59, 59, 999);
            return today >= start && today <= end;
        })
        .sort((a, b) => parseLocal(a.endDate) - parseLocal(b.endDate));
}

// 가장 먼저 끝나는 진행 중 이벤트
function getActiveEvent(serverId) {
    return getActiveEvents(serverId)[0] || null;
}

// ========== OKLCH Color Normalization ==========
// HEX -> RGB -> Linear RGB -> XYZ -> OKLAB -> OKLCH 변환 후 정규화

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return { r: 0, g: 0, b: 0 };
    return {
        r: parseInt(result[1], 16) / 255,
        g: parseInt(result[2], 16) / 255,
        b: parseInt(result[3], 16) / 255
    };
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
    return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function rgbToOklab(r, g, b) {
    const lr = srgbToLinear(r);
    const lg = srgbToLinear(g);
    const lb = srgbToLinear(b);

    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    return {
        L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    };
}

function oklabToLinearRgb(L, a, b) {
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    return {
        lr: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        lg: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        lb: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    };
}

function oklabToRgb(L, a, b) {
    const { lr, lg, lb } = oklabToLinearRgb(L, a, b);

    return {
        r: Math.max(0, Math.min(1, linearToSrgb(lr))),
        g: Math.max(0, Math.min(1, linearToSrgb(lg))),
        b: Math.max(0, Math.min(1, linearToSrgb(lb)))
    };
}

// sRGB gamut 내에서 최대 채도를 이진 탐색으로 찾음
function findMaxChromaInGamut(L, h) {
    const hRad = h * Math.PI / 180;
    let low = 0;
    let high = 0.4;

    for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        const a = mid * Math.cos(hRad);
        const b = mid * Math.sin(hRad);
        const { lr, lg, lb } = oklabToLinearRgb(L, a, b);

        if (lr < -0.0001 || lr > 1.0001 || lg < -0.0001 || lg > 1.0001 || lb < -0.0001 || lb > 1.0001) {
            high = mid;
        } else {
            low = mid;
        }
    }

    return low;
}

function oklabToOklch(L, a, b) {
    const C = Math.sqrt(a * a + b * b);
    let h = Math.atan2(b, a) * 180 / Math.PI;
    if (h < 0) h += 360;
    return { L, C, h };
}

function oklchToOklab(L, C, h) {
    const hRad = h * Math.PI / 180;
    return {
        L,
        a: C * Math.cos(hRad),
        b: C * Math.sin(hRad)
    };
}

function rgbToHex(r, g, b) {
    const toHex = (c) => {
        const hex = Math.round(c * 255).toString(16);
        return hex.length === 1 ? '0' + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// 색상을 OKLCH로 변환 후 밝기(L)와 채도(C)를 정규화
function normalizeColorForDarkTheme(hexColor) {
    const rgb = hexToRgb(hexColor);
    const oklab = rgbToOklab(rgb.r, rgb.g, rgb.b);
    const oklch = oklabToOklch(oklab.L, oklab.a, oklab.b);

    // 다크 테마용: 밝기 0.65~0.75, 채도 0.12~0.18로 정규화 (부드러운 포인트 색상)
    const normalizedL = 0.70;  // 고정된 밝기
    const h = oklch.h;  // 색상(Hue)은 원본 유지

    // 해당 L과 h에서 sRGB gamut 내 최대 채도 계산
    const maxC = findMaxChromaInGamut(normalizedL, h);
    // 원하는 채도 범위(0.12~0.18)와 gamut 한계 중 작은 값 사용
    const targetC = Math.min(Math.max(oklch.C, 0.12), 0.18);
    const normalizedC = Math.min(targetC, maxC * 0.99);

    const normalizedOklab = oklchToOklab(normalizedL, normalizedC, h);
    const normalizedRgb = oklabToRgb(normalizedOklab.L, normalizedOklab.a, normalizedOklab.b);

    return rgbToHex(normalizedRgb.r, normalizedRgb.g, normalizedRgb.b);
}

// OKLCH 문자열로 반환 (CSS에서 직접 사용 가능)
function hexToNormalizedOklch(hexColor, hueShift = 0, lightness = 0.70) {
    const rgb = hexToRgb(hexColor);
    const oklab = rgbToOklab(rgb.r, rgb.g, rgb.b);
    const oklch = oklabToOklch(oklab.L, oklab.a, oklab.b);

    // 다크 테마용 정규화
    const normalizedL = lightness;
    let h = (oklch.h + hueShift) % 360;
    if (h < 0) h += 360;

    // 해당 L과 h에서 sRGB gamut 내 최대 채도 계산
    const maxC = findMaxChromaInGamut(normalizedL, h);
    // 원하는 채도 범위(0.12~0.18)와 gamut 한계 중 작은 값 사용
    const targetC = Math.min(Math.max(oklch.C, 0.12), 0.18);
    const normalizedC = Math.min(targetC, maxC * 0.99); // 약간의 여유

    return `oklch(${normalizedL} ${normalizedC.toFixed(3)} ${h.toFixed(1)})`;
}

// 그라데이션용 두 색상 반환 (Hue를 ±15도 조정)
function getGradientColors(hexColor) {
    const color1 = hexToNormalizedOklch(hexColor, -15);  // Hue 약간 낮춤
    const color2 = hexToNormalizedOklch(hexColor, 15);   // Hue 약간 높임
    return { color1, color2 };
}

// 클래식 디자인용 단색: Hue를 틀지 않은 한 가지 색. 위에 흰 글씨를 올려도 읽히도록 조금 어둡게
function getSolidColor(hexColor) {
    return hexToNormalizedOklch(hexColor, 0, 0.56);
}

function getHueFromHex(hex) {
    const rgb = hexToRgb(hex);
    const oklab = rgbToOklab(rgb.r, rgb.g, rgb.b);
    const oklch = oklabToOklch(oklab.L, oklab.a, oklab.b);
    return oklch.h;
}

// ========== End Color Normalization ==========

const tagDescriptions = window.tagDescriptions || {};

// 툴팁 엘리먼트 생성
const tooltipEl = document.createElement('div');
tooltipEl.className = 'tag-tooltip';
document.body.appendChild(tooltipEl);

let activeTooltipTag = null;

function showTooltip(tag) {
    const text = tag.dataset.tooltip;
    if (!text) return;

    tooltipEl.textContent = text;
    tooltipEl.classList.add('visible');
    activeTooltipTag = tag;

    // 위치 계산
    const rect = tag.getBoundingClientRect();
    tooltipEl.style.left = '0';
    tooltipEl.style.top = '0';

    const tooltipRect = tooltipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tooltipRect.width / 2;
    let top = rect.bottom + 8;

    // 화면 경계 체크
    const padding = 10;
    if (left < padding) left = padding;
    if (left + tooltipRect.width > window.innerWidth - padding) {
        left = window.innerWidth - tooltipRect.width - padding;
    }
    if (top + tooltipRect.height > window.innerHeight - padding) {
        top = rect.top - tooltipRect.height - 8;
    }

    tooltipEl.style.left = left + 'px';
    tooltipEl.style.top = top + 'px';
}

function hideTooltip() {
    tooltipEl.classList.remove('visible');
    activeTooltipTag = null;
}

function createTag(tagText) {
    const span = document.createElement('span');
    span.className = 'tag';
    span.textContent = tagText;
    if (tagDescriptions[tagText]) {
        span.dataset.tooltip = tagDescriptions[tagText];

        // 데스크탑: 호버 (모든 태그에서 동작)
        span.addEventListener('mouseenter', () => showTooltip(span));
        span.addEventListener('mouseleave', hideTooltip);
    }

    // 클릭/탭
    span.addEventListener('click', (e) => {
        // 서버 카드 내부는 클릭 통과 → 디테일 모달 열림
        if (span.closest('.card') && !span.closest('.detail-card')) return;

        e.stopPropagation();
        e.preventDefault();
        if (!span.dataset.tooltip) return;

        if (activeTooltipTag === span) {
            hideTooltip();
        } else {
            showTooltip(span);
        }
    });

    return span;
}

// 다른 곳 클릭 시 툴팁 해제
document.addEventListener('click', hideTooltip);

const grid = document.getElementById('grid');
const detailView = document.getElementById('detailView');
const detailCard = document.getElementById('detailCard');

// 설정 버튼 + 설정 창 (테마·디자인·타임머신)
const settingsBtn = document.getElementById('settingsBtn');
const settingsText = document.getElementById('settingsText');
const settingsModal = document.getElementById('settingsModal');
const themeSegment = document.getElementById('themeSegment');
const designSegment = document.getElementById('designSegment');

// Time Machine Elements
const timeMachineSlider = document.getElementById('timeMachineSlider');
const timeMachinePopupDisplay = document.getElementById('timeMachinePopupDisplay');

// Detail Elements
const detailTitle = document.getElementById('detailTitle');
const detailAvatar = document.getElementById('detailAvatar'); // 클래식 디자인에서만 보임
const detailApps = document.getElementById('detailTags');
const detailDesc = document.getElementById('detailDesc');
const detailRelatedLinks = document.getElementById('detailRelatedLinks');
const connectBtn = document.getElementById('connectBtn');
const backBtn = document.getElementById('backBtn');
const detailDismissBtn = document.getElementById('detailDismissBtn'); // 클래식 디자인의 "닫기"
const bulletinBackBtn = document.getElementById('bulletinBackBtn');
const bulletinStatus = document.getElementById('bulletinStatus');
const bulletinFrameWrap = document.getElementById('bulletinFrameWrap');
const bulletinMessage = document.getElementById('bulletinMessage');

let activeCardId = null;

// ========== 설정 창 ==========
// 오른쪽 위 설정 버튼 하나에 테마·디자인·타임머신을 모아 두고, 누르면 화면 가운데에 창으로 띄움
function markSegment(segment, value) {
    segment.querySelectorAll('button').forEach(b => {
        b.setAttribute('aria-pressed', b.dataset.value === value ? 'true' : 'false');
    });
}

function isSettingsOpen() {
    return !settingsModal.hidden;
}

function setSettingsOpen(open) {
    if (open === isSettingsOpen()) return;
    if (open && document.body.classList.contains('marble-active')) return;   // 끄투마블에서는 게임 안 설정만 씀
    settingsModal.hidden = !open;
    settingsBtn.classList.toggle('open', open);
    if (open) {
        // 처음 고를 만한 곳(지금 선택된 칸)에 초점
        const first = settingsModal.querySelector('.settings-segment [aria-pressed="true"]');
        const visibleFirst = first && first.offsetParent !== null ? first : settingsModal.querySelector('.settings-close');
        visibleFirst.focus({ preventScroll: true });
    } else {
        settingsBtn.focus({ preventScroll: true });
    }
}

settingsBtn.addEventListener('click', () => setSettingsOpen(!isSettingsOpen()));

// 바깥 어두운 부분이나 × 를 누르면 닫힘
settingsModal.addEventListener('click', (e) => {
    if (e.target.closest('[data-settings-close]')) setSettingsOpen(false);
});

// ESC는 설정 창만 닫음 (유니버스가 열려 있어도 유니버스까지 닫지 않게)
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isSettingsOpen()) return;
    setSettingsOpen(false);
    e.stopImmediatePropagation();
});

// 유니버스를 연 동안 설정 창에 보이는 "목록으로 돌아가기"
document.getElementById('universeExitBtn').addEventListener('click', () => {
    setSettingsOpen(false);
    if (window.UniverseView && window.UniverseView.isOpen()) window.UniverseView.close();
});

// Initialize Theme (기본값: 다크 모드)
const savedTheme = localStorage.getItem('theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
markSegment(themeSegment, savedTheme);

themeSegment.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-value]');
    if (!btn) return;
    document.documentElement.setAttribute('data-theme', btn.dataset.value);
    localStorage.setItem('theme', btn.dataset.value);
    markSegment(themeSegment, btn.dataset.value);
});

// ========== Design (모던 / 클래식) ==========
// 모던: 기존 디자인(style.css), 클래식: 2015~2020년 초반 느낌의 플랫 디자인(classic.css)
function isClassicDesign() {
    return document.documentElement.getAttribute('data-design') === 'classic';
}

const savedDesign = localStorage.getItem('design') === 'classic' ? 'classic' : 'modern';
document.documentElement.setAttribute('data-design', savedDesign);
markSegment(designSegment, savedDesign);

designSegment.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-value]');
    if (!btn) return;
    document.documentElement.setAttribute('data-design', btn.dataset.value);
    localStorage.setItem('design', btn.dataset.value);
    markSegment(designSegment, btn.dataset.value);
    // 디자인마다 메뉴 모양이 달라서(격자 / 가로 스크롤) 스크롤 위치와 흐림 표시를 다시 맞춤
    centerTab(document.querySelector('.category-tab.active'), false);
    refreshTabsScroll();
});

// ========== Time Machine Logic ==========
let currentMaxYear = 2026;
let somedayValue;

function isSomedayModeActive() {
    return somedayValue !== undefined && parseFloat(timeMachineSlider.value) >= somedayValue;
}

function updateTimeMachineDisplay() {
    const val = timeMachineSlider.value;
    const num = parseFloat(val);

    let formatted = '지금';
    if (num >= somedayValue) {
        formatted = '모두 보기';
    } else if (num < currentMaxYear) {
        const year = Math.floor(num);
        const shortYear = year.toString().slice(-2);
        const half = num % 1 === 0 ? '전반' : '후반';
        formatted = `${shortYear}년 ${half}`;
    }

    timeMachinePopupDisplay.textContent = formatted;

    // 타임머신을 쓰는 중이면 설정 버튼에 그 시점을 띄워서, 창을 닫아도 알 수 있게 함
    const timeActive = num >= somedayValue || num < currentMaxYear;
    settingsBtn.classList.toggle('time-active', timeActive);
    settingsText.textContent = timeActive ? formatted : '설정';
    settingsBtn.title = timeActive ? `설정 (타임머신: ${formatted})` : '설정';

    if (num >= somedayValue) {
        document.body.classList.add('someday-filter');
        document.body.classList.remove('old-time-filter');
    } else if (num < currentMaxYear) {
        document.body.classList.add('old-time-filter');
        document.body.classList.remove('someday-filter');
    } else {
        document.body.classList.remove('old-time-filter');
        document.body.classList.remove('someday-filter');
    }
}

function updateTimeMachineCards(isInit = false) {
    const val = timeMachineSlider.value;
    const timeValue = parseFloat(val);
    const isSomedayMode = timeValue >= somedayValue;
    const allItems = document.querySelectorAll('.card, .utility-card');

    allItems.forEach(item => {
        const startStr = item.dataset.start;
        const endStr = item.dataset.end;
        const start = startStr && startStr !== 'null' ? parseFloat(startStr) : -Infinity;
        const end = endStr && endStr !== 'null' ? parseFloat(endStr) : Infinity;

        // 언젠가 모드: 서버 카드는 연도와 상관없이 모두 보여줌(같은 서버의 여러 인스턴스도
        // 전부 표시하되, 이름에 붙는 구별용 라벨은 data/servers.js에서 계산됨).
        // 유틸리티/게임 카드는 그룹 개념이 없으므로 종료일이 없는 것만 계속 보여줌.
        const shouldShow = isSomedayMode
            ? (item.dataset.group ? true : (end === Infinity))
            : (timeValue >= start && timeValue < end);
        const isShown = item.style.display !== 'none' && !item.classList.contains('animating-out');

        // 모두 보기 모드가 아니면 구별용 라벨 없는 원래 이름을 사용
        if (item.dataset.group) {
            const titleEl = item.querySelector('.card-title');
            if (titleEl) {
                titleEl.textContent = isSomedayMode
                    ? (item.dataset.somedayName || item.dataset.plainName)
                    : item.dataset.plainName;
            }
        }

        if (shouldShow && !isShown) {
            item.style.display = '';
            if (!isInit) {
                item.classList.remove('animating-out');
                item.classList.add('animating-in');
                item.onanimationend = (event) => {
                    if (event.animationName === 'cardShow') {
                        item.classList.remove('animating-in');
                    }
                };
            }
        } else if (!shouldShow && isShown) {
            if (isInit) {
                item.style.display = 'none';
            } else {
                item.classList.remove('animating-in');
                item.classList.add('animating-out');
                item.onanimationend = (event) => {
                    if (event.animationName === 'cardHide') {
                        item.style.display = 'none';
                        item.classList.remove('animating-out');
                    }
                };
            }
        }
    });
}

function initTimeMachine() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1; // 1 to 12
    currentMaxYear = currentYear;
    if (currentMonth >= 7) {
        currentMaxYear += 0.5;
    }

    somedayValue = currentMaxYear + 0.5;
    timeMachineSlider.max = somedayValue;
    timeMachineSlider.value = currentMaxYear;

    // Initial UI update
    updateTimeMachineDisplay();
    updateTimeMachineCards(true);

    // 슬라이더는 설정 패널 안에 있음 (열고 닫기는 설정 패널 쪽에서 처리)
    timeMachineSlider.addEventListener('input', updateTimeMachineDisplay);
    timeMachineSlider.addEventListener('change', () => {
        // 무지개(hue) 정렬 중 모두 보기 진입/이탈 시, 실제 표시 색 기준으로 다시 정렬
        if (serverSort && serverSort.value === 'hue') {
            renderServers('hue');
        } else {
            updateTimeMachineCards(false);
        }
        if (window.UniverseView && window.UniverseView.isOpen()) window.UniverseView.refresh();
    });
}
// ========== End Time Machine Logic ==========

// State for valid servers for random join
window.activeServers = [];

// Store player counts globally to persist across re-renders
const serverPlayerCounts = {};

// 클래식 디자인의 머리글자 아이콘에 쓸 글자.
// 대부분 이름이 "끄투"로 시작해서 그 뒤 글자를 씀: "끄투코리아" → "코", "BF끄투" → "B"
function getAvatarLetter(name) {
    const rest = name.replace(/^끄투\s*/, '').trim();
    return Array.from(rest || name)[0].toUpperCase();
}

// 클래식 디자인에서만 보이는 동그란 머리글자 아이콘 (모던에서는 CSS로 숨김)
// 색은 카드의 --card-solid를 씀
function createAvatar(name) {
    const avatar = document.createElement('div');
    avatar.className = 'card-avatar';
    avatar.textContent = getAvatarLetter(name);
    return avatar;
}

// 인원수 조회 프록시 주소. Cloudflare 워커 배포 후 워커 주소로 바꾸면 됨
// 예: 'https://kkutu-coun  t.<내 서브도메인>.workers.dev/'
const COUNT_PROXY_URL = 'https://kkutu-count.kitt3n6974.workers.dev/';

// 워커 응답은 60초 캐시 + 60초 갱신 유예라 정상이면 2분을 넘지 않음. 이보다 오래된 응답은 무시
const MAX_COUNT_AGE_SECONDS = 300;

// 인원수 API 응답에서 총 인원을 꺼냄. 켜져 있는 채널이 하나도 없으면 null(= 알 수 없음)
// 끄투 웹서버는 게임서버와 연결이 끊긴 채널을 null로 돌려줌: {"list":[null],"max":400}
// 웹서버만 살아 있고 게임서버가 꺼진 상태라서, null을 0으로 더하면 꺼진 서버가 "0명"으로 보임
function getTotalPlayers(data) {
    if (!data || typeof data !== 'object') return null;
    const isCount = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;

    // 끄투게임: {"online":0,"servers":[0,0],"updatedAt":...}
    if (typeof data.online === 'number') {
        if (Array.isArray(data.servers) && !data.servers.some(isCount)) return null;
        return isCount(data.online) ? data.online : null;
    }

    const list = data.list || data.servers;
    if (!Array.isArray(list)) return null;
    // 채널별 상태를 따로 주는 서버도 있음: {"list":[0],"details":[{"online":false,...}]}
    const details = Array.isArray(data.details) ? data.details : [];
    const onlineCounts = list.filter((v, i) => isCount(v) && !(details[i] && details[i].online === false));
    if (onlineCounts.length === 0) return null;
    return onlineCounts.reduce((acc, v) => acc + v, 0);
}

function renderServers(sortType = 'default') {
    // Clear existing grid
    grid.innerHTML = '';
    
    // Copy the servers array to avoid mutating the original source
    let sortedServers = [...servers];
    
    // Apply sorting
    if (sortType === 'players') {
        sortedServers.sort((a, b) => {
            const countA = (serverPlayerCounts[a.id] !== undefined) ? serverPlayerCounts[a.id] : -1;
            const countB = (serverPlayerCounts[b.id] !== undefined) ? serverPlayerCounts[b.id] : -1;
            return countB - countA; // Descending
        });
    } else if (sortType === 'hue') {
        // 모두 보기(언젠가) 모드에서는 실제로 보이는 색(somedayColor)을 기준으로 정렬해야
        // 무지개 순서가 화면에 보이는 색과 어긋나지 않음
        const isSomedayNow = somedayValue !== undefined && parseFloat(timeMachineSlider.value) >= somedayValue;
        sortedServers.sort((a, b) => {
            const colorA = isSomedayNow ? (a.somedayColor || a.color) : a.color;
            const colorB = isSomedayNow ? (b.somedayColor || b.color) : b.color;
            return getHueFromHex(colorA) - getHueFromHex(colorB);
        });
    } else if (sortType === 'name') {
        sortedServers.sort((a, b) => a.name > b.name ? 1 : -1);
    } else if (sortType === 'random') {
        sortedServers.sort(() => Math.random() - 0.5);
    }
    // 'default' uses the original order in data.js

    // 이벤트 진행 중인 서버를 정렬 결과와 관계없이 맨 앞으로
    sortedServers.sort((a, b) => {
        const aEvent = getActiveEvent(a.id) ? 1 : 0;
        const bEvent = getActiveEvent(b.id) ? 1 : 0;
        return bEvent - aEvent;
    });

    // 기본 보기에서는 대표 서버(끄투코리아, 끄투리오, 끄투 온라인)를 이벤트 진행 서버보다도 앞에 고정
    if (sortType === 'default') {
        const pinnedIds = ['kkutukorea', 'kkutuiokdh', 'kkutuonline'];
        sortedServers.sort((a, b) => {
            const aPinned = pinnedIds.indexOf(a.id);
            const bPinned = pinnedIds.indexOf(b.id);
            if (aPinned !== -1 && bPinned !== -1) return aPinned - bPinned;
            if (aPinned !== -1) return -1;
            if (bPinned !== -1) return 1;
            return 0;
        });
    }

    sortedServers.forEach(server => {
        const card = document.createElement('div');
        card.className = 'card';
        card.dataset.id = server.id;
        card.dataset.start = server.startYear;
        card.dataset.end = server.endYear;
        card.dataset.group = server.groupName;
        card.dataset.plainName = server.name;
        card.dataset.somedayName = server.displayName || server.name;

        // OKLCH로 정규화된 그라데이션 색상 적용
        const { color1, color2 } = getGradientColors(server.color);
        card.style.setProperty('--accent-1-normal', color1);
        card.style.setProperty('--accent-2-normal', color2);

        // 모두 보기(언젠가) 모드 전용: 자체 색이 없는 옛 인스턴스는 hue가 살짝 다른 색을 사용
        const someday = getGradientColors(server.somedayColor || server.color);
        card.style.setProperty('--accent-1-someday', someday.color1);
        card.style.setProperty('--accent-2-someday', someday.color2);

        // 클래식 디자인용 단색 (모두 보기 모드용 색도 같이)
        card.style.setProperty('--solid-normal', getSolidColor(server.color));
        card.style.setProperty('--solid-someday', getSolidColor(server.somedayColor || server.color));

        const avatar = createAvatar(server.name);

        const header = document.createElement('div');
        header.className = 'card-header';

        const title = document.createElement('div');
        title.className = 'card-title';
        title.textContent = isSomedayModeActive() ? (server.displayName || server.name) : server.name;

        const playerCount = document.createElement('div');
        playerCount.className = 'player-count';
        
        // Initial text based on current knowledge
        const storedCount = serverPlayerCounts[server.id];
        const hasValidUrl = server.url !== '#' || (server.url2 && server.url2 !== '#');
        if (!hasValidUrl) {
            playerCount.textContent = '이용 불가';
        } else if (storedCount !== undefined) {
            if (storedCount === -1) playerCount.textContent = '알 수 없음';
            else playerCount.textContent = `${storedCount}명`;
        } else {
            playerCount.textContent = '확인 중...';
        }

        header.appendChild(title);
        header.appendChild(playerCount);

        const tags = document.createElement('div');
        tags.className = 'card-tags';
        server.tags.forEach(tag => {
            tags.appendChild(createTag(tag));
        });

        card.appendChild(avatar);
        card.appendChild(header);
        card.appendChild(tags);

        const activeEvents = getActiveEvents(server.id);
        const activeEvent = activeEvents[0];
        if (activeEvent) {
            card.classList.add('event-active');
            const badge = document.createElement('a');
            badge.className = 'event-badge';
            const extra = activeEvents.length - 1;
            // 모던은 이벤트 이름을 그대로, 클래식은 이름 줄에 들어가도록 짧게 "이벤트"만 보여줌
            const fullLabel = document.createElement('span');
            fullLabel.className = 'event-badge-full';
            fullLabel.textContent = (activeEvent.title || '이벤트 중') + (extra > 0 ? ` +${extra}` : '');
            const shortLabel = document.createElement('span');
            shortLabel.className = 'event-badge-short';
            shortLabel.textContent = extra > 0 ? `이벤트 ${activeEvents.length}` : '이벤트';
            badge.appendChild(fullLabel);
            badge.appendChild(shortLabel);
            badge.title = activeEvents.map(ev => ev.title || '이벤트 중').join('\n');
            badge.href = activeEvent.link;
            badge.target = '_blank';
            badge.addEventListener('click', e => e.stopPropagation());
            // 이름과 인원 사이에 넣음 (모던에서는 카드 기준 절대 위치라 자리가 그대로임)
            header.insertBefore(badge, playerCount);
        }

        card.addEventListener('click', () => openDetail(server, card));

        grid.appendChild(card);

        // Fetch player count if not already fetched
        if (hasValidUrl && serverPlayerCounts[server.id] === undefined) {
            if (server.name === '끄투 온라인' || server.id === 'kkutuonline' || server.id === 'kkutu') {
                serverPlayerCounts[server.id] = -1;
                playerCount.textContent = '알 수 없음';
                // 끄투 온라인은 인원이 알 수 없음이어도 접속 가능하므로 후보에 추가
                if (!window.activeServers.includes(server)) {
                    window.activeServers.push(server);
                }
            } else {
                const checkUrl = (urlToCheck, isSecondary = false) => {
                    if (urlToCheck === '#') {
                        if (!isSecondary && server.url2 && server.url2 !== '#') {
                            checkUrl(server.url2, true);
                        } else {
                            serverPlayerCounts[server.id] = -1;
                            playerCount.textContent = '알 수 없음';
                        }
                        return;
                    }

                    const targetUrl = (server.name === '끄투코리아' || server.id === 'kkutukorea')
                        ? new URL('/o/servers', urlToCheck).href
                        : server.id === 'kkutugame'
                            ? new URL('/api/online', urlToCheck).href
                            : new URL('/servers', urlToCheck).href;

                    const fetchUrl = COUNT_PROXY_URL + '?url=' + encodeURIComponent(targetUrl);

                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 5000);

                    fetch(fetchUrl, { signal: controller.signal })
                        .then(res => {
                            if (!res.ok) throw new Error('Network error');
                            // 워커 캐시가 오래된 응답을 내준 경우(서버가 꺼지기 전의 인원수)는 믿지 않음
                            const age = Number(res.headers.get('Age'));
                            if (age > MAX_COUNT_AGE_SECONDS) throw new Error('Stale response');
                            return res.json();
                        })
                        .then(data => {
                            clearTimeout(timeoutId);
                            const total = getTotalPlayers(data);
                            if (total !== null) {
                                serverPlayerCounts[server.id] = total;
                                playerCount.textContent = `${total}명`;
                                if (!window.activeServers.includes(server)) {
                                    window.activeServers.push(server);
                                }
                                if (isSecondary) {
                                    server.activeUrl = urlToCheck;
                                }
                            } else {
                                if (!isSecondary && server.url2 && server.url2 !== '#') {
                                    checkUrl(server.url2, true);
                                } else {
                                    serverPlayerCounts[server.id] = -1;
                                    playerCount.textContent = '알 수 없음';
                                }
                            }
                        })
                        .catch(err => {
                            clearTimeout(timeoutId);
                            if (!isSecondary && server.url2 && server.url2 !== '#') {
                                checkUrl(server.url2, true);
                            } else {
                                serverPlayerCounts[server.id] = -1;
                                playerCount.textContent = '알 수 없음';
                            }
                        });
                };

                checkUrl(server.url);
            }
        }
    });

    // Re-initialize Time Machine visibility for new cards
    if (typeof updateTimeMachineCards === 'function') {
        updateTimeMachineCards(true);
    }
}

// Sorting UI element
const serverSort = document.getElementById('serverSort');

// Initial render with saved sort preference
const savedSort = localStorage.getItem('server-sort') || 'default';
if (serverSort) serverSort.value = savedSort;
renderServers(savedSort);

// Sorting Event Listener
if (serverSort) {
    serverSort.addEventListener('change', (e) => {
        const sortType = e.target.value;
        localStorage.setItem('server-sort', sortType);
        renderServers(sortType);
    });

    // 랜덤 정렬의 경우 이미 선택된 상태에서 다시 클릭해도 순서가 바뀌도록 보완
    serverSort.addEventListener('click', () => {
        if (serverSort.value === 'random') {
            renderServers('random');
        }
    });
}

// Random Server Join
const randomServerBtn = document.getElementById('randomServerBtn');
if (randomServerBtn) {
    randomServerBtn.addEventListener('click', () => {
        // 현재 타임머신 설정 값 확인
        const timeValue = parseFloat(timeMachineSlider.value);
        
        // 접속 가능한 서버 중 현재 시간대에 활성화된 서버만 필터링
        const candidates = window.activeServers.filter(server => {
            const start = server.startYear && server.startYear !== 'null' ? parseFloat(server.startYear) : -Infinity;
            const end = server.endYear && server.endYear !== 'null' ? parseFloat(server.endYear) : Infinity;
            return timeValue >= start && timeValue < end;
        });

        if (candidates.length > 0) {
            const randomServer = candidates[Math.floor(Math.random() * candidates.length)];
            window.open(randomServer.url, '_blank');
        } else {
            alert('현재 접속 가능한 서버가 없습니다.');
        }
    });
}

// Utility Rendering
const utilityGrid = document.getElementById('utilityGrid');
const utilities = window.utilities || [];

utilities.forEach(util => {
    const a = document.createElement('a');
    a.className = 'utility-card';
    a.href = util.url;
    a.target = "_blank"; // Open in new tab
    a.dataset.start = util.startYear;
    a.dataset.end = util.endYear;

    // OKLCH로 정규화된 그라데이션 색상 적용
    if (util.color) {
        const { color1, color2 } = getGradientColors(util.color);
        a.style.setProperty('--card-accent-1', color1);
        a.style.setProperty('--card-accent-2', color2);
        a.style.setProperty('--card-solid', getSolidColor(util.color));
    }

    // Create Header Container
    const header = document.createElement('div');
    header.className = 'utility-header';

    const name = document.createElement('div');
    name.className = 'utility-name';
    name.textContent = util.name;
    header.appendChild(name);

    // Add Tags to Header
    if (util.tags && util.tags.length > 0) {
        const tags = document.createElement('div');
        tags.className = 'card-tags';

        util.tags.forEach(tag => {
            tags.appendChild(createTag(tag));
        });
        header.appendChild(tags);
    }

    a.appendChild(createAvatar(util.name));
    a.appendChild(header);

    const desc = document.createElement('div');
    desc.className = 'utility-desc';
    desc.textContent = util.description;

    a.appendChild(desc);

    utilityGrid.appendChild(a);
});

// Recommended Games Rendering
const gameGrid = document.getElementById('gameGrid');
const games = window.recommendedGames || [];

games.forEach(game => {
    const a = document.createElement('a');
    a.className = 'utility-card';
    a.href = game.url;
    a.target = "_blank"; // Open in new tab
    a.dataset.start = game.startYear;
    a.dataset.end = game.endYear;

    // OKLCH로 정규화된 그라데이션 색상 적용
    if (game.color) {
        const { color1, color2 } = getGradientColors(game.color);
        a.style.setProperty('--card-accent-1', color1);
        a.style.setProperty('--card-accent-2', color2);
        a.style.setProperty('--card-solid', getSolidColor(game.color));
    }

    // Create Header Container
    const header = document.createElement('div');
    header.className = 'utility-header';

    const name = document.createElement('div');
    name.className = 'utility-name';
    name.textContent = game.name;
    header.appendChild(name);

    // Add Tags to Header
    if (game.tags && game.tags.length > 0) {
        const tags = document.createElement('div');
        tags.className = 'card-tags';

        game.tags.forEach(tag => {
            tags.appendChild(createTag(tag));
        });
        header.appendChild(tags);
    }

    a.appendChild(createAvatar(game.name));
    a.appendChild(header);

    const desc = document.createElement('div');
    desc.className = 'utility-desc';
    desc.textContent = game.description;

    a.appendChild(desc);

    gameGrid.appendChild(a);
});

// Unknown Kkutu Rendering
// 색은 서버마다 다르게 주지 않고 전부 회색으로 통일함
const UNKNOWN_KKUTU_GRAY = '#8a8a8a';

function renderUnknownKkutuCard(entry, container) {
    const hasValidUrl = entry.url && entry.url !== '#';
    const el = document.createElement(hasValidUrl ? 'a' : 'div');
    el.className = 'utility-card';
    if (hasValidUrl) {
        el.href = entry.url;
        el.target = "_blank";
    }
    el.dataset.start = entry.startYear;
    el.dataset.end = entry.endYear;
    el.style.setProperty('--card-accent-1', UNKNOWN_KKUTU_GRAY);
    el.style.setProperty('--card-accent-2', UNKNOWN_KKUTU_GRAY);
    el.style.setProperty('--card-solid', UNKNOWN_KKUTU_GRAY);

    const header = document.createElement('div');
    header.className = 'utility-header';

    const name = document.createElement('div');
    name.className = 'utility-name';
    name.textContent = entry.name;
    header.appendChild(name);

    if (entry.tags && entry.tags.length > 0) {
        const tags = document.createElement('div');
        tags.className = 'card-tags';
        entry.tags.forEach(tag => {
            tags.appendChild(createTag(tag));
        });
        header.appendChild(tags);
    }

    el.appendChild(createAvatar(entry.name));
    el.appendChild(header);

    const desc = document.createElement('div');
    desc.className = 'utility-desc';
    desc.textContent = entry.description;
    el.appendChild(desc);

    if (entry.relatedLinks && entry.relatedLinks.length > 0) {
        const links = document.createElement('div');
        links.className = 'unknown-links';
        entry.relatedLinks.forEach(link => {
            const a = document.createElement('a');
            a.className = 'related-btn small';
            a.href = link.url;
            a.textContent = link.name;
            a.target = '_blank';
            links.appendChild(a);
        });
        el.appendChild(links);
    }

    container.appendChild(el);
}

// 정렬: (깃허브 등 관련 링크 + 이름이 모두 있음) -> (이름만 있음), 그 안에서는 가나다순
const unknownGrid = document.getElementById('unknownGrid');
const unknownKkutus = [...(window.unknownKkutus || [])].sort((a, b) => {
    const tierA = (a.relatedLinks && a.relatedLinks.length > 0) ? 0 : 1;
    const tierB = (b.relatedLinks && b.relatedLinks.length > 0) ? 0 : 1;
    if (tierA !== tierB) return tierA - tierB;
    return a.name.localeCompare(b.name, 'ko');
});
unknownKkutus.forEach(entry => renderUnknownKkutuCard(entry, unknownGrid));

// 이름 없이 저장소만 남은 끄투: 별도 그리드, 가나다순
const unknownRepoOnlyGrid = document.getElementById('unknownRepoOnlyGrid');
const unknownKkutusRepoOnly = [...(window.unknownKkutusRepoOnly || [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
unknownKkutusRepoOnly.forEach(entry => renderUnknownKkutuCard(entry, unknownRepoOnlyGrid));

// ========== 업데이트 로그 (서버의 kkutu_bulletin.html) ==========
// 워커가 2시간 캐시하고, 받아온 내용을 저장해 두었다가 서버가 꺼져도 마지막 내용을 내줌.
// 새 창을 띄우지 않고 상세 카드 안에서 서버 정보 대신 보여줌
const BULLETIN_PROXY_URL = COUNT_PROXY_URL + 'bulletin?url=';

// 업데이트 로그 페이지 안에서 실행되는 보조 스크립트
const BULLETIN_HELPER_SCRIPT = `(function () {
    // 목차처럼 페이지 안에서 이동하는 링크(#...)는 <base> 때문에 원래 서버 주소로 새 탭이 열리므로
    // 이 문서 안에서 #만 바꿔 줌 (:target으로 탭을 바꾸는 페이지도 있음)
    document.addEventListener('click', function (e) {
        if (e.defaultPrevented) return;
        var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
        if (!a) return;
        e.preventDefault();
        var hash = a.getAttribute('href');
        try {
            location.hash = hash;
        } catch (err) {
            var id = decodeURIComponent(hash.slice(1));
            var el = id && (document.getElementById(id) || document.getElementsByName(id)[0]);
            if (el) el.scrollIntoView();
        }
    });
    // 게임 화면 위에 띄우려고 배경을 투명하게 둔 페이지는 글자색에 맞춰 배경을 깔아줌
    function nums(c) { return String(c).match(/[\\d.]+/g) || []; }
    function opaque(style) {
        var n = nums(style.backgroundColor);
        return style.backgroundImage !== 'none' || (n.length >= 3 && (n.length < 4 || parseFloat(n[3]) > 0.5));
    }
    window.addEventListener('load', function () {
        var root = document.documentElement, body = document.body;
        if (!body || opaque(getComputedStyle(root)) || opaque(getComputedStyle(body))) return;
        var n = nums(getComputedStyle(body).color);
        var light = n.length >= 3 && (0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) > 160;
        root.style.setProperty('background-color', light ? '#1e1e1e' : '#ffffff', 'important');
    });
})();`;

const bulletinRequests = new Map(); // 워커 요청 주소 -> 요청 Promise (한 번 받은 건 다시 받지 않음)
let bulletinToken = 0; // 다른 서버로 넘어간 뒤 늦게 도착한 응답을 버리기 위함

// auto: 업데이트 로그가 있는지 모르는 주소를 확인하는 요청 (워커가 가짜 200 페이지를 걸러냄)
function loadBulletin(url, auto = false) {
    const requestUrl = BULLETIN_PROXY_URL + encodeURIComponent(url) + (auto ? '&auto=1' : '');
    if (!bulletinRequests.has(requestUrl)) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);
        const request = fetch(requestUrl, { signal: controller.signal })
            .then(res => {
                if (!res.ok) throw new Error('Network error');
                return res.json();
            })
            .then(data => {
                if (!data || typeof data.html !== 'string') throw new Error((data && data.error) || 'No bulletin');
                return data;
            })
            .finally(() => clearTimeout(timeoutId));
        // 실패한 요청은 기억하지 않아서 다음에 열 때 다시 시도함
        request.catch(() => bulletinRequests.delete(requestUrl));
        bulletinRequests.set(requestUrl, request);
    }
    return bulletinRequests.get(requestUrl);
}

// bulletin을 적지 않은 서버에서 확인해 볼 주소들: 서버 주소마다 /kkutu_bulletin.html
// (bulletin: false로 적어 두면 확인하지 않음)
function getBulletinGuesses(server) {
    if (server.bulletin || server.bulletin === false) return [];
    const guesses = [];
    [server.activeUrl, server.url, server.url2].forEach(u => {
        if (!u || u === '#') return;
        try {
            const guess = new URL('/kkutu_bulletin.html', u);
            if (!['http:', 'https:'].includes(guess.protocol)) return;
            if (!guesses.includes(guess.href)) guesses.push(guess.href);
        } catch { /* 주소가 아니면 건너뜀 */ }
    });
    return guesses;
}

// 서버의 업데이트 로그를 받아옴. bulletin을 적어 둔 서버는 그 주소에서,
// 안 적은 서버는 서버 주소들을 차례로 확인해서 처음 찾은 것을 씀
function findBulletin(server) {
    if (server.bulletin) return loadBulletin(server.bulletin);
    return getBulletinGuesses(server).reduce(
        (previous, url) => previous.catch(() => loadBulletin(url, true)),
        Promise.reject(new Error('No bulletin'))
    );
}

// 받아온 HTML의 상대 주소가 원래 서버 기준으로 풀리도록 <base>를 넣고, 보조 스크립트를 붙임
function buildBulletinDocument(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const base = doc.createElement('base');
    base.setAttribute('href', pageUrl);
    base.setAttribute('target', '_blank'); // 업데이트 로그 속 외부 링크는 새 탭으로
    const helper = doc.createElement('script');
    helper.textContent = BULLETIN_HELPER_SCRIPT;
    doc.head.prepend(base, helper);

    // DOCTYPE 유무에 따라 렌더링 모드가 달라지므로 원래 것을 그대로 살림
    const dt = doc.doctype;
    let doctype = '';
    if (dt) {
        doctype = `<!DOCTYPE ${dt.name}`;
        if (dt.publicId) doctype += ` PUBLIC "${dt.publicId}"`;
        if (dt.systemId) doctype += `${dt.publicId ? '' : ' SYSTEM'} "${dt.systemId}"`;
        doctype += '>';
    }
    return doctype + doc.documentElement.outerHTML;
}

function formatBulletinTime(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function removeBulletinFrame() {
    const frame = bulletinFrameWrap.querySelector('iframe');
    if (frame) frame.remove();
}

function showBulletin(server) {
    const token = ++bulletinToken;
    detailCard.classList.add('bulletin-mode');
    detailCard.scrollTop = 0;
    removeBulletinFrame();
    bulletinStatus.textContent = '';
    bulletinStatus.classList.remove('warning');
    bulletinMessage.textContent = '불러오는 중...';

    findBulletin(server)
        .then(data => {
            if (token !== bulletinToken) return;
            const time = formatBulletinTime(data.checkedAt);
            if (data.backup) {
                bulletinStatus.textContent = `서버에 연결할 수 없어서 ${time}에 저장해 둔 내용을 보여줘요`;
                bulletinStatus.classList.add('warning');
            } else {
                bulletinStatus.textContent = time ? `${time} 기준` : '';
            }

            // 스크립트는 허용하되 allow-same-origin을 주지 않아서 이 사이트에는 접근하지 못함
            const frame = document.createElement('iframe');
            frame.title = `${server.name} 업데이트 로그`;
            frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
            frame.setAttribute('referrerpolicy', 'no-referrer');
            frame.className = 'loading';
            frame.addEventListener('load', () => {
                frame.classList.remove('loading');
                if (token === bulletinToken) bulletinMessage.textContent = '';
            }, { once: true });
            frame.srcdoc = buildBulletinDocument(data.html, data.url);
            bulletinFrameWrap.prepend(frame);
        })
        .catch(() => {
            if (token !== bulletinToken) return;
            bulletinMessage.textContent = '업데이트 로그를 불러오지 못했어요.';
        });
}

function hideBulletin() {
    bulletinToken++;
    detailCard.classList.remove('bulletin-mode');
    removeBulletinFrame();
    bulletinMessage.textContent = '';
}

bulletinBackBtn.addEventListener('click', hideBulletin);

// Animation Logic
// 상세 카드를 띄운 자리(서버 카드 또는 업데이트 피드의 카드). 닫을 때 그 자리로 돌아감
let detailSourceEl = null;

function openDetail(server, sourceCard) {
    hideBulletin();
    activeCardId = server.id;
    detailSourceEl = sourceCard;

    // Populate Content
    detailTitle.textContent = isSomedayModeActive() ? (server.displayName || server.name) : server.name;
    detailAvatar.textContent = getAvatarLetter(server.name); // 목록 카드의 아이콘과 같은 글자
    detailDesc.textContent = server.description;
    
    const targetHref = server.activeUrl || (server.url !== '#' ? server.url : server.url2) || '#';
    if (targetHref === '#') {
        connectBtn.href = 'javascript:void(0)';
        connectBtn.removeAttribute('target');
        connectBtn.classList.add('disabled');
    } else {
        connectBtn.href = targetHref;
        connectBtn.target = "_blank"; // Open in new tab
        connectBtn.classList.remove('disabled');
    }

    // Clear and populate tags
    detailApps.innerHTML = '';
    server.tags.forEach(tag => {
        detailApps.appendChild(createTag(tag));
    });

    // Populate Related Links (Sub-utilities) + Event announcement button
    detailRelatedLinks.innerHTML = '';

    // 이벤트 공지 버튼: 관련 사이트 버튼과 같은 그리드의 맨 윗줄을 통째로 차지
    // 이벤트가 2개 이상이면 다른 링크처럼 2열, 홀수 개일 때 마지막 하나는 전체 너비
    const activeDetailEvents = getActiveEvents(server.id);
    activeDetailEvents.forEach((ev, i) => {
        const eventBtn = document.createElement('a');
        eventBtn.className = 'related-btn event-announcement-btn';
        if (activeDetailEvents.length === 1 ||
            (i === activeDetailEvents.length - 1 && activeDetailEvents.length % 2 === 1)) {
            eventBtn.classList.add('full');
        }
        eventBtn.href = ev.link;
        eventBtn.target = '_blank';
        eventBtn.textContent = ev.title || '이벤트 공지 보기';
        detailRelatedLinks.appendChild(eventBtn);
    });

    // 업데이트 로그 버튼: 이벤트 공지 다음 줄을 통째로 차지
    // bulletin을 적어 둔 서버는 바로 보여주고, 안 적은 서버는 업데이트 로그가 있는지
    // 워커에 물어봐서 있을 때만 보여줌 (꺼져 있던 서버가 켜져서 새로 생긴 것도 이렇게 찾음)
    if (server.bulletin || getBulletinGuesses(server).length > 0) {
        const bulletinBtn = document.createElement('button');
        bulletinBtn.type = 'button';
        bulletinBtn.className = 'related-btn bulletin-btn';
        bulletinBtn.textContent = '업데이트 로그';
        bulletinBtn.addEventListener('click', () => showBulletin(server));
        detailRelatedLinks.appendChild(bulletinBtn);
        if (!server.bulletin) {
            bulletinBtn.style.display = 'none';
            findBulletin(server)
                .then(() => { bulletinBtn.style.display = ''; })
                .catch(() => { bulletinBtn.remove(); });
        }
    }

    if (server.relatedLinks && server.relatedLinks.length > 0) {
        server.relatedLinks.forEach(link => {
            const a = document.createElement('a');
            a.className = 'related-btn';
            a.href = link.url;
            a.textContent = link.name;
            a.target = "_blank";
            detailRelatedLinks.appendChild(a);
        });
    }

    // Style Detail Card - OKLCH 정규화된 그라데이션 색상 적용
    const { color1, color2 } = getGradientColors(server.color);
    detailCard.style.setProperty('--card-accent-1', color1);
    detailCard.style.setProperty('--card-accent-2', color2);
    detailCard.style.setProperty('--card-solid', getSolidColor(server.color));

    // FLIP Animation
    // 1. First (Source)
    const startRect = sourceCard.getBoundingClientRect();

    // 2. Last (Target) - momentarily show detailView to measure
    detailView.style.visibility = 'hidden';
    detailView.classList.add('active');

    // We need to remove transition for measurement
    detailCard.style.transition = 'none';
    detailCard.style.transform = 'none';

    const endRect = detailCard.getBoundingClientRect();

    detailView.classList.remove('active');
    detailView.style.visibility = '';

    // Calculate Invert
    // Centering correction for absolute -> fixed/relative transform usually needs care
    // consistently use getBoundingClientRect for delta

    const deltaX = startRect.left - endRect.left;
    const deltaY = startRect.top - endRect.top;
    const scaleX = startRect.width / endRect.width;
    const scaleY = startRect.height / endRect.height;

    // Validating scale to avoid zeros if hidden
    const sX = isFinite(scaleX) ? scaleX : 0.1;
    const sY = isFinite(scaleY) ? scaleY : 0.1;

    // Apply Initial State
    detailCard.style.transformOrigin = 'top left';
    detailCard.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${sX}, ${sY})`;

    // Play
    requestAnimationFrame(() => {
        detailView.classList.add('active');

        // Force Reflow
        detailCard.offsetHeight;

        // Transition to Final State (클래식 디자인은 튕기지 않는 머티리얼 기본 곡선)
        detailCard.style.transition = isClassicDesign()
            ? 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
            : 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
        detailCard.style.transform = 'translate(0, 0) scale(1)';
    });
}

function closeDetail() {
    if (!activeCardId) return;

    // 띄운 자리가 아직 화면에 있으면 그리로, 아니면(목록을 다시 그린 경우 등) 그 서버의 카드로 돌아감
    const sourceCard = (detailSourceEl && detailSourceEl.isConnected && detailSourceEl.offsetParent !== null)
        ? detailSourceEl
        : document.querySelector(`.card[data-id="${activeCardId}"]`);
    if (!sourceCard || sourceCard.offsetParent === null) {
        activeCardId = null;
        detailView.classList.remove('active');
        hideBulletin();
        return;
    }

    // FLIP Backwards
    const startRect = detailCard.getBoundingClientRect();
    const endRect = sourceCard.getBoundingClientRect();

    const deltaX = endRect.left - startRect.left;
    const deltaY = endRect.top - startRect.top;
    const scaleX = endRect.width / startRect.width;
    const scaleY = endRect.height / startRect.height;

    detailCard.style.transformOrigin = 'top left';
    detailCard.style.transition = 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
    detailCard.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`;

    // On Transition End
    const onEnd = () => {
        detailView.classList.remove('active');
        detailCard.removeEventListener('transitionend', onEnd);
        activeCardId = null;
        hideBulletin(); // 닫힌 뒤에도 업데이트 로그 페이지가 돌지 않도록 정리
    };
    detailCard.addEventListener('transitionend', onEnd, { once: true });
}

backBtn.addEventListener('click', closeDetail);
detailDismissBtn.addEventListener('click', closeDetail);
detailView.addEventListener('click', (e) => {
    if (e.target === detailView || e.target.classList.contains('detail-overlay')) {
        closeDetail();
    }
});

// Category Filter - 단순화된 버전 (트랜지션 버그 방지)
// data-category가 없는 탭(유니버스)은 화면을 바꾸지 않으므로 제외
const categoryTabs = document.querySelectorAll('.category-tab[data-category]');
const categoryTabsBar = document.querySelector('.category-tabs');

// 메뉴가 한 줄 가로 스크롤일 때(클래식 디자인의 좁은 화면) 양 끝을 흐리게 해서 더 있다는 걸 보여줌
function refreshTabsScroll() {
    const max = categoryTabsBar.scrollWidth - categoryTabsBar.clientWidth;
    categoryTabsBar.classList.toggle('fade-left', max > 1 && categoryTabsBar.scrollLeft > 1);
    categoryTabsBar.classList.toggle('fade-right', max > 1 && categoryTabsBar.scrollLeft < max - 1);
}

// 고른 탭이 스크롤에 가려져 있으면 가운데로 끌어옴
function centerTab(tab, smooth) {
    if (!tab || categoryTabsBar.scrollWidth <= categoryTabsBar.clientWidth) return;
    const barRect = categoryTabsBar.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const delta = (tabRect.left + tabRect.width / 2) - (barRect.left + barRect.width / 2);
    categoryTabsBar.scrollTo({ left: categoryTabsBar.scrollLeft + delta, behavior: smooth ? 'smooth' : 'auto' });
}

categoryTabsBar.addEventListener('scroll', refreshTabsScroll, { passive: true });
window.addEventListener('resize', refreshTabsScroll);
const serversView = document.getElementById('servers-view');
const extrasView = document.getElementById('extras-view');
const utilitySection = document.querySelector('.utility-section[data-section="utility"]');
const gamesSection = document.querySelector('.utility-section[data-section="games"]');
const unknownView = document.getElementById('unknown-view');
const encyclopediaView = document.getElementById('encyclopedia-view');
const operationView = document.getElementById('operation-view');
const liveView = document.getElementById('live-view');

// 좁은 화면(600px 이하): 메뉴 탭을 서랍으로 옮기고, 유틸리티와 게임 탭을 나눠서 보여줌 (style.css의 .tab-mobile-only)
const narrowQuery = window.matchMedia('(max-width: 600px)');

let currentView = 'servers';
let currentCategory = null;

// 넓은 화면에는 "유틸리티 및 게임" 탭만, 좁은 화면에는 "유틸리티"와 "다른 끝말잇기 웹게임" 탭만 있으므로
// 저장해 둔 탭이나 화면 크기가 바뀌기 전의 탭을 지금 화면에 있는 탭으로 바꿈
function fitCategoryToScreen(category) {
    if (narrowQuery.matches) return category === '유틸리티 및 게임' ? '유틸리티' : category;
    return category === '유틸리티' || category === '다른 끝말잇기 웹게임' ? '유틸리티 및 게임' : category;
}

function switchView(category) {
    // 예전 '모드·규칙 백과' 탭은 '게임 모드'와 '특수 규칙'으로 나뉨
    if (category === '모드·규칙 백과') category = '게임 모드';
    category = fitCategoryToScreen(category);
    currentCategory = category;

    // Remove active from all tabs
    categoryTabs.forEach(t => t.classList.remove('active'));

    // Find and activate the correct tab (데스크톱 전용/모바일 전용 탭 중 지금 보이는 것)
    const activeTab = Array.from(categoryTabs).find(t => t.dataset.category === category && t.offsetParent !== null)
        || Array.from(categoryTabs).find(t => t.dataset.category === category);
    if (activeTab) activeTab.classList.add('active');
    centerTab(activeTab, true);

    // 모든 뷰 초기화
    serversView.classList.remove('active');
    extrasView.classList.remove('active');
    utilitySection.classList.remove('active');
    gamesSection.classList.remove('active');
    unknownView.classList.remove('active');
    if (encyclopediaView) encyclopediaView.classList.remove('active');
    if (operationView) operationView.classList.remove('active');
    if (liveView) liveView.classList.remove('active');

    // Handle view switching based on category
    if (category === '끄투 서버') {
        serversView.classList.add('active');
        currentView = 'servers';
    } else if (category === '유틸리티 및 게임') {
        // Desktop: Show both utility and games
        utilitySection.classList.add('active');
        gamesSection.classList.add('active');
        extrasView.classList.add('active');
        currentView = 'extras';
    } else if (category === '유틸리티') {
        // Mobile: Show only utility
        utilitySection.classList.add('active');
        extrasView.classList.add('active');
        currentView = 'utility';
    } else if (category === '다른 끝말잇기 웹게임') {
        // Mobile: Show only games
        gamesSection.classList.add('active');
        extrasView.classList.add('active');
        currentView = 'games';
    } else if (category === '알려지지 않은 끄투') {
        // Separate standalone page, independent of utilities/games
        unknownView.classList.add('active');
        currentView = 'unknown';
    } else if ((category === '게임 모드' || category === '특수 규칙') && encyclopediaView) {
        encyclopediaView.classList.add('active');
        currentView = 'encyclopedia';
    } else if (category === '끄투 운영' && operationView) {
        operationView.classList.add('active');
        currentView = 'operation';
    } else if (category === '끄투 생방송' && liveView) {
        // 처음 열 때(또는 받아온 지 10분이 지났을 때) live.js가 방송 목록을 받아옴
        liveView.classList.add('active');
        currentView = 'live';
        if (window.LiveView) window.LiveView.show();
    }

    // Save preference
    localStorage.setItem('selected-category', category);
}

categoryTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        switchView(tab.dataset.category);
    });
});

// ========== 좁은 화면의 메뉴 서랍 ==========
// 메뉴가 늘어나도 다 보이도록, 좁은 화면에서는 메뉴 탭을 왼쪽에서 나오는 서랍 안으로 옮김.
// (#app-wrapper 안에 두면 타임머신의 filter 때문에 position: fixed가 화면 기준이 아니게 되어서 body 쪽 서랍으로 뺌)
const navToggle = document.getElementById('navToggle');
const navDrawer = document.getElementById('navDrawer');
const navDrawerPanel = document.getElementById('navDrawerPanel');
const navDrawerBody = document.getElementById('navDrawerBody');
const tabsHome = document.createComment(' 넓은 화면에서 메뉴 탭이 놓이는 자리 ');
categoryTabsBar.parentNode.insertBefore(tabsHome, categoryTabsBar);

function isNavOpen() {
    return document.body.classList.contains('nav-open');
}

function setNavOpen(open) {
    if (open === isNavOpen()) return;
    document.body.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
        const target = categoryTabsBar.querySelector('.category-tab.active') || categoryTabsBar.querySelector('.category-tab');
        if (target) target.focus({ preventScroll: true });
    } else if (navDrawer.contains(document.activeElement)) {
        navToggle.focus({ preventScroll: true });
    }
}

function placeTabs() {
    if (narrowQuery.matches) {
        if (categoryTabsBar.parentNode !== navDrawerBody) navDrawerBody.appendChild(categoryTabsBar);
    } else {
        setNavOpen(false);
        if (categoryTabsBar.previousSibling !== tabsHome) tabsHome.parentNode.insertBefore(categoryTabsBar, tabsHome.nextSibling);
    }
    // 유틸리티·게임 탭을 보던 중에 화면 크기가 바뀌면 그 화면에 있는 탭으로 옮김
    if (currentCategory && fitCategoryToScreen(currentCategory) !== currentCategory) switchView(currentCategory);
    refreshTabsScroll();
}

placeTabs();
if (narrowQuery.addEventListener) narrowQuery.addEventListener('change', placeTabs);
else narrowQuery.addListener(placeTabs); // 옛 사파리

navToggle.addEventListener('click', () => setNavOpen(!isNavOpen()));
navDrawer.addEventListener('click', (e) => {
    if (e.target.closest('[data-nav-close]')) {
        setNavOpen(false);
        return;
    }
    // 서랍에서 메뉴를 고르면 닫고, 새 화면은 맨 위부터 보여줌
    const tab = e.target.closest('.category-tab');
    if (!tab) return;
    setNavOpen(false);
    if (tab.dataset.category) window.scrollTo(0, 0);
});

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isNavOpen()) return;
    setNavOpen(false);
    e.stopImmediatePropagation();
});

// 서랍을 왼쪽으로 밀면 닫힘
let navTouch = null;
navDrawerPanel.addEventListener('touchstart', (e) => {
    navTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
navDrawerPanel.addEventListener('touchmove', (e) => {
    if (!navTouch) return;
    const dx = e.touches[0].clientX - navTouch.x;
    const dy = e.touches[0].clientY - navTouch.y;
    if (dx < -50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        navTouch = null;
        setNavOpen(false);
    }
}, { passive: true });
navDrawerPanel.addEventListener('touchend', () => { navTouch = null; });

// Restore saved category or default
const savedCategory = localStorage.getItem('selected-category') || '끄투 서버';
switchView(savedCategory);
refreshTabsScroll();
// 웹 글꼴이 늦게 들어오면 탭 너비가 바뀌므로 한 번 더
if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
        centerTab(categoryTabsBar.querySelector('.category-tab.active'), false);
        refreshTabsScroll();
    });
}

// Initialize Time Machine after cards have been rendered
initTimeMachine();

// 유니버스: 메뉴의 유니버스 탭으로 열고, 유니버스의 로고·ESC·설정 창의 "목록으로 돌아가기"로 닫음
document.querySelectorAll('.category-tab[data-action="universe"]').forEach(tab => {
    tab.addEventListener('click', () => {
        if (window.UniverseView && !window.UniverseView.isOpen()) {
            setSettingsOpen(false);
            window.UniverseView.open();
        }
    });
});

// Initialize Site Announcement
if (window.announcement && window.announcement.visible) {
    const annId = 'announcement_closed';
    const isClosed = sessionStorage.getItem(annId);

    if (!isClosed) {
        const annDiv = document.createElement('div');
        annDiv.className = 'site-announcement';

        let contentHtml = `<span>${window.announcement.message}</span>`;
        if (window.announcement.link) {
            contentHtml = `<span>${window.announcement.message} <a href="${window.announcement.link}" target="_blank">바로가기</a></span>`;
        }

        annDiv.innerHTML = contentHtml + `<button class="close-announcement" aria-label="닫기" title="닫기">&times;</button>`;

        // Insert after site header
        const header = document.querySelector('.site-header');
        header.parentNode.insertBefore(annDiv, header.nextSibling);

        // Close event
        annDiv.querySelector('.close-announcement').addEventListener('click', () => {
            annDiv.style.transition = 'opacity 0.3s ease';
            annDiv.style.opacity = '0';
            setTimeout(() => {
                annDiv.remove();
            }, 300);
            sessionStorage.setItem(annId, 'true');
        });
    }
}
