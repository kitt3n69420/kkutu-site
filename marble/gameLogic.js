// 게임 핵심 로직 (상태 머신 및 Promise 기반 리팩토링)

// Node.js 서버 환경에서는 window/audioManager가 없으므로 no-op 스텁 생성
if (typeof window === 'undefined') {
    const noop = () => {};
    const noopAsync = () => Promise.resolve();
    global.window = {
        audioManager: {
            playSFX: noop,
            playBGM: noop,
            stopBGM: noop,
            playVoice: noop,
            playVoiceSequence: noopAsync,
            playMove: noop
        }
    };
}

// ─────────────────────────────────────────────────────────────
// 시드 기반 난수
// 같은 시드 → 어느 브라우저/서버에서 돌려도 같은 결과 (P2P 검증의 전제 조건)
// 게임 로직 안에서는 Math.random()을 쓰지 않는다.
// ─────────────────────────────────────────────────────────────

/** 문자열 시드를 128비트 상태(32비트 정수 4개)로 해싱 (cyrb128) */
function hashSeed(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
        k = str.charCodeAt(i);
        h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
        h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
        h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
        h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= (h2 ^ h3 ^ h4); h2 ^= h1; h3 ^= h1; h4 ^= h1;
    return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** 시드 기반 의사난수 생성기 (sfc32) */
class SeededRandom {
    constructor(seed) {
        this.seed = String(seed);
        [this.a, this.b, this.c, this.d] = hashSeed(this.seed);
    }

    /** [0, 1) 실수 */
    next() {
        let { a, b, c, d } = this;
        const t = (((a + b) | 0) + d) | 0;
        d = (d + 1) | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        c = (c + t) | 0;
        this.a = a; this.b = b; this.c = c; this.d = d;
        return (t >>> 0) / 4294967296;
    }

    /** [0, n) 정수 */
    int(n) {
        return Math.floor(this.next() * n);
    }

    /** 주사위 1개 (1~6) */
    dice() {
        return this.int(6) + 1;
    }

    /** 배열에서 하나 고르기 (빈 배열이면 undefined) */
    pick(array) {
        return array.length > 0 ? array[this.int(array.length)] : undefined;
    }

    /** 피셔-예이츠 셔플 (제자리) */
    shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = this.int(i + 1);
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }
}

/** 새 게임 시드 (128비트 hex) — 시드를 받지 않았을 때만 사용 */
function generateSeed() {
    const buf = new Uint32Array(4);
    globalThis.crypto.getRandomValues(buf);
    return Array.from(buf, n => n.toString(16).padStart(8, '0')).join('');
}

/**
 * 기본 난수 공급자: 게임 시드 + 이벤트 번호로 이벤트마다 독립된 난수열을 만든다.
 * 서버 버전/테스트에서는 이걸 그대로 쓰고, P2P에서는 commit-reveal로 만든 시드를
 * 돌려주는 함수로 교체한다. (Promise를 돌려줘도 됨)
 * @param {string} gameSeed
 * @returns {(eventNo: number, label: string) => SeededRandom | Promise<SeededRandom>}
 */
function createSeedRandomProvider(gameSeed) {
    return (eventNo) => new SeededRandom(`${gameSeed}:event:${eventNo}`);
}

// 플레이어/팀 색상 (client.js의 PLAYER_COLORS와 동기화 — 앞 4개는 싱글플레이 인게임 색)
// 표시용이라 게임 결과에는 영향 없음
const GAME_COLORS = ['#FF4500', '#2979FF', '#8BC34A', '#EC4899', '#FACC15', '#A855F7', '#14B8A6', '#94A3B8'];

/**
 * 받침에 맞는 조사 붙이기: josa('장문', '이', '가') → '장문이', josa('서버', '을', '를') → '서버를'
 * 받침이 ㄹ이면 '으로' 대신 '로'. 한글로 끝나지 않으면 '이(가)'처럼 둘 다 적는다.
 */
function josa(word, withBatchim, withoutBatchim) {
    const s = String(word);
    const read = JOSA_READINGS[s] || s;   // 영어 이름은 읽는 소리의 받침으로
    const code = read.charCodeAt(read.length - 1);
    if (!(code >= 0xAC00 && code <= 0xD7A3)) return `${s}${withBatchim}(${withoutBatchim})`;
    const jong = (code - 0xAC00) % 28;
    if (withBatchim === '으로') return s + (jong === 0 || jong === 8 ? '로' : '으로');
    return s + (jong === 0 ? withoutBatchim : withBatchim);
}

// 받침을 알 수 없는 영어 칸 이름의 읽는 소리 (끄투 게임모드 맵의 기술 칸) — josa('WebSocket', '을', '를') → 'WebSocket을'
const JOSA_READINGS = {
    'Node.js': '노드제이에스', 'PostgreSQL': '포스트그레스큐엘', 'Redis': '레디스',
    'WebSocket': '웹소켓', 'Express': '익스프레스', 'Passport': '패스포트', 'Docker': '도커',
    'DNS': '디엔에스', 'Cloudflare': '클라우드플레어'
};

/** 작은따옴표로 감싼 이름 + 조사: josaQ('골든카드', '을', '를') → "'골든카드'를" */
function josaQ(word, withBatchim, withoutBatchim) {
    const s = String(word);
    return `'${s}'${josa(s, withBatchim, withoutBatchim).slice(s.length)}`;
}

// ─────────────────────────────────────────────────────────────
// 맵: 칸 번호·가격·효과는 같고 칸 이름(과 카드 문구 일부)만 다르다.
//   label: 맵 이름 (맵 선택 목록에는 '이름 맵'), hint: 맵 선택 아래 설명
//   groups A~E: 서버 칸 그룹 (섞어서 필요한 만큼 씀), tourism: 관광지 5·25번, transport: 이동수단 15·28번
//   spaceTravel: 30번 칸(우주여행) 이름 — 도착하면 다음 턴에 원하는 칸으로 감
//   fixedTransport: 32번 이동수단 (30번 칸에서 이용료를 받음, 섞기에도 고정)
//   lastTourism: 39번 관광지(가장 비싼 칸) 이름. 없으면 tourism 후보에서 하나 더 뽑음
//   unit: 카드·안내 문구에서 땅을 부르는 말, domain: 구매·도메인 분배에서 땅을 부르는 말
//   tourismDomain, transportDomain: 관광지·이동수단 칸을 살 때 부르는 말 ("'Redis' 기술을 구매하시겠습니까?"). 없으면 domain
//   money: 돈 단위. 금액은 게임 안에서 늘 핑으로 계산하고, 보여 줄 때만 rate핑 = 1(name)로 바꾼다
//   cellInfo: 서버 칸 설명을 어디서 가져올지 — 'servers'(kkutu.site 서버 소개, 구매 창에만) / 'encyclopedia'(끄투 백과의
//     게임 모드 설명, 구매 창과 칸 정보) / 'map'(그 맵의 cellDesc에 적은 설명, 구매 창과 칸 정보), 없으면 설명 없음.
//     encyclopedia: 백과에서 이름으로 못 찾는 칸의 백과 항목 제목, cellDesc: { 칸 이름: 설명 }
//   longNames: 칸 이름이 아주 긴 맵 (창·목록·칸 정보를 긴 이름에 맞게 꾸밈)
//   voice: 칸 이름 음성 파일이 있는지
//   이름 항목: '이름' 또는 ['장문 전체', '줄임말'] — 칸 이름(cell.name)은 늘 전체라 기록·칸 정보·모든 창에 그대로 보이고,
//     줄임말은 보드 칸에만 쓴다 (cell.boardName). 줄임말의 '|'는 모바일 보드에서 줄을 바꾸는 자리
//   원래 글의 첫 8글자가 같은 두 항목은 한 판에 같이 나오지 않는다 (먼저 놓인 칸이 남음)
//
// 새 맵 추가하기 — 여기에 항목 하나를 넣으면 맵 선택 목록·방 규칙·P2P 규칙 검사·board-test.html에 바로 나온다.
//   그 밖에 맵에 맞게 고칠 곳 (모두 없어도 동작함):
//   - wildcards.js: 카드 이름·설명을 맵 키(예: mode: { ... })로 바꿈
//   - maps.css: html[data-map="맵키"] 블록으로 게임 화면 모양 (없으면 공통 기본 모양)
//   - ui.js SHORT_CELL_NAMES: 모바일 보드에서 칸에 안 들어가는 이름의 줄임말
//   - 위의 JOSA_READINGS: 한글로 끝나지 않는 칸 이름의 읽는 소리 (조사를 맞게 붙임)
//   - index.html의 게임 설명(맵 표)과 GUIDE.md
//   칸 0·10·20·38번(출발, 컴퓨터 금지, 끄투발전기금)과 와일드카드 칸 이름은 모든 맵이 같다.
// ─────────────────────────────────────────────────────────────
const GAME_MAPS = {
    free: {
        label: '프리서버',
        hint: '인터넷을 누비며 끄투 프리서버를 사고파는, 기본 맵입니다.',
        unit: '서버',
        domain: '도메인',
        money: { name: '핑', noun: '핑', rate: 1 },
        cellInfo: 'servers',
        groups: {
            A: ["DE LZB 끄투", "바로끄투", "티에프끄투", "라이트끄투", "스카이끄투", "개미끄투", "연끄투"],
            B: ["쯔투온라인", "레전드끄투", "끄투엔", "이름 없는 끄투", "철팽끄투", "행성끄투", "음악끄투", "카투", "호박파이 끄투", "차누끄투", "휴산끄투", "끄투게임", "파얼끄투"],
            C: ["마한끄투", "프로젝트 끄투", "플러스끄투", "트꾸", "끄투블루", "도토리끄투", "투데이끄투", "비트유끄투"],
            D: ["BF끄투", "분홍끄투", "끄투닷넷", "끄투클럽", "끄투한국", "알파끄투", "끄투닷컴"],
            E: ["끄투리오", "끄투코리아"]
        },
        tourism: ["말꼬리", "이끼", "파워 쿵쿵따", "토스 쿵쿵따", "마이워드", "캔디바 쿵쿵따", "한국 끝말잇기"],
        lastTourism: "끄투 온라인",
        // 15, 28번은 후보 3개 중 2개가 무작위로 배정됨
        transport: ["끄투미", "끄투닷사이트", "끄투커넥트"],
        spaceTravel: "끄투 서버 목록",
        fixedTransport: "free.kkutu.kr",
        voice: true
    },
    long: {
        label: '장문',
        hint: '끄투에서 사용하는 아주아주 긴 단어들로 진행하는 맵입니다.',
        unit: '장문',
        domain: '단어',
        money: { name: '점', noun: '점수', rate: 10 },   // 1점 = 10핑
        longNames: true,
        // 짧은 장문일수록 앞쪽(싼) 그룹, 긴 장문일수록 뒤쪽(비싼) 그룹
        groups: {
            A: [   // 가장 짧은 장문 (1~8번, 가장 싼 칸)
                ["나의히어로아카데미아", "나의|히어로"],
                ["동대문역사문화공원역", "동대문|역사"],
                ["마법소녀마도카마기카", "마법|소녀"],
                ["식샤를합시다3비긴즈", "식샤를|합시다"],
                ["장난을잘치는타카기양", "타카|기양"],
                ["개와가위는쓰기나름", "개와|가위"],
                ["기체크로마토그래피", "기체|크로마토"],
                ["까막바늘까치밥나무", "까막|바늘"],
                ["다이크로뮴산나트륨", "다이|크로뮴"],
                ["댕기머리탐정김영서", "댕기|머리"],
                ["면사포를쓰고픈남자", "면사|포를"],
                ["을종배당이자소득세", "을종|배당"],
                ["이멋진세계에축복을", "이멋진|세계"],
                ["이상한나라의앨리스", "이상한|나라"],
                ["트라이앵글포메이션", "트라이|앵글"]
            ],
            B: [
                ["트로피카나퓨어주스오렌지100퍼센트", "트로피|카나"],
                ["건전가정의례의정착및지원에관한법률", "건전|가정"],
                ["국제연합팔레스타인난민구제사업기관", "국제|연합"],
                ["아시아아프리카라틴아메리카문화회의", "문화|회의"],
                ["이소익스플로시브보디웨이트점프스쾃", "점프|스쾃"],
                ["이멋진세계에축복을판타스틱데이즈", "판타|스틱"],
                ["장곡사철조약사여래좌상부석조대좌", "장곡사|철조"],
                ["지독하게끌어안고지독하게키스하고", "지독|하게"],
                ["권선징악은옛적의옳으신말씀이니", "권선|징악"],
                ["늠름하게뛰어다니는하이드로펌프", "하이드로|펌프"],
                ["역시내청춘러브코메디는잘못됐다", "역시내|청춘"],
                ["리제로부터시작하는이세계생활", "리제로"],
                ["트라이메틸렌트라이나이트라민", "트라이|메틸렌"],
                ["다이오드트랜지스터논리회로", "논리|회로"],
                ["사이클로헥실설파민산나트륨", "사이클로|헥실"],
                ["소비에트사회주의공화국연방", "소비|에트"],
                ["스리랑카민주사회주의공화국", "스리|랑카"],
                ["자라투스트라는이렇게말했다", "자라투|스트라"],
                ["지금남편이무슨말을하는거지", "지금|남편이"],
                ["아픈것아아픈것아날아가라", "아픈|것아"],
                ["이윤율의경향적저하의법칙", "이윤|율의"],
                ["인간적인너무나인간적인것", "인간|적인"],
                ["터미네이터미래전쟁의시작", "터미|네이터"],
                ["값을매길수없는건희망뿐", "값을|매길"],
                ["관촉사석조미륵보살입상", "관촉사|석조"],
                ["기교소녀는상처받지않아", "기교|소녀"],
                ["기체크로마토질량분석법", "질량|분석법"],
                ["리액터그레이드지르코늄", "리액터"],
                ["법천사지광국사현묘탑비", "법천|사지"],
                ["상자는마가붙는물밑바닥", "물밑|바닥"],
                ["줘쟝화산암벽화문화경관", "줘쟝|화산"],
                ["키위맛쿠키의소중한열쇠", "키위맛|쿠키"],
                ["타르타르산안티모닐칼륨", "타르|타르산"]
            ],
            C: [
                ["이세계에서돌아온아저씨가부성스킬로파더콤아가씨들을헤롱헤롱", "이세계|아저씨"],
                ["터무니없는스킬로이세계방랑밥01돼지고기생강구이전설의마수", "이세계|방랑밥"],
                ["라이트노벨을읽는것도즐겁지만써보면더즐거울지도몰라요", "라이트|노벨"],
                ["사랑이다연심이다를단속하는나에게봄이찾아왔기에무질서", "사랑|이다"],
                ["가끔씩툭하고러시아어로부끄러워하는옆자리의아랴양", "가끔씩|툭하고"],
                ["가챠를돌려동료를늘리고최강의미소녀군단을만들자", "가챠를|돌려"],
                ["다른모든눈송이와아주비슷하게생긴단하나의눈송이", "다른|모든"],
                ["이억빚을진내게우주님이가르쳐준운이풀리는말버릇", "이억|빚을"],
                ["널오타쿠로만들어줄테니까날리얼충으로만들어줘", "오타쿠|리얼충"],
                ["다른사람과하는러브코미디는용서하지않을거니까", "다른|사람과"],
                ["드레스차림의내가높으신분들의가정교사가된사건", "드레스|차림"],
                ["로또400억에당첨되었지만이세계로이주한다", "로또|400억"],
                ["야한이야기라는개념이존재하지않는지루한세계", "야한|이야기"],
                ["기동전사건담엠에스브이알조니라이덴의귀환", "조니|라이덴"],
                ["이것이리얼여자캐릭터가생각대로그려지는책", "이것이|리얼"],
                ["이그지스트아카이브디아더사이드오브스카이", "이그|지스트"],
                ["나와그녀와그녀와그녀의건전하지못한관계", "나와|그녀와"],
                ["니코틴아마이드아데닌다이뉴클레오타이드", "NAD"],
                ["기동전사건담역습의샤아벨토치카칠드런", "역습의|샤아"]
            ],
            D: [
                ["티타임을위하여착한사람문성현열린사회와그적들눈사람속의검은항아리씨앗불목마른계절술먹고담배피우는엄마목련꽃그늘아래서", "티타임"],
                ["이제일하고싶지않습니다모험가따위그만두겠습니다이제와서잘해줄테니돌아오라고해도거절합니다저는절대일하지않습니다", "이제|일하고"],
                ["악역영애로환생실패해서진짜히로인이되어버렸습니다악역영애오빠와의가족엔딩을포기하고연인엔딩을목표로합니다", "악역|영애"],
                ["현역프로미소녀라이트노벨작가가알려드립니다라이트노벨을읽는것도즐겁지만써보면더즐거울지도몰라요", "현역|프로"],
                ["너따위가마왕을이길수있다고생각하지마라며용사파티에서추방되었으니왕도에서멋대로살고싶다", "너따위가"],
                ["사랑하긴했었나요스쳐가는인연이엇나요짧지않은우리함께했던시간들이자꾸내마음을가둬두네", "사랑|하긴"],
                ["인기라이트노벨작가인남고생이연하의클래스메이트이자성우인여자아이에게목을졸리고있다", "인기|라이트"],
                ["이세계에서펜션을시작했습니다세계유일의흑마녀입니다만이힘은고객님을위해쓰겠습니다", "이세계|펜션"],
                ["이하응초상일괄흑단령포본금관조복본와룡관학창의본흑건청포본복건심의본", "이하응"],
                ["이나즈마타타라스나지역에존재했을가능성이있는중대한역사사건분석자료", "이나|즈마"]
            ],
            E: [   // 가장 긴 장문 (36·37번, 가장 비싼 칸)
                ["국가보위에관한특별조치법제오조제사항에의한동원대상지역내의토지의수용사용에관한특별조치령에의하여수용사용된토지의정리에관한특별조치법", "국가|보위"],
                ["냠냠이와요추방당한아가씨의몬스터를먹을수록강해지는스킬은한끼에한레벨업하는전대미문의최강스킬이었습니다삼일만에인류최강이되었사와요", "냠냠이|와요"],
                ["이세상은이미내가구해부와권력을손에넣었고여기사나여마왕과성에서즐겁게살고있으니나말고다른용사는이제더이상이세계에오지마시길바랍니다", "이세상"],
                ["믿었던동료들에게던전오지에서살해당할뻔했지만기프트무한뽑기로레벨9999의동료들을손에넣어전파티멤버와세계에복수앤드참교육합니다", "믿었던"],
                ["약혼파기를노리고기억상실인척했더니냉담하던약혼자가기억을잃기전의넌나에게완전히푹빠져있었다는말도안되는거짓말을하기시작했다", "약혼|파기"]
            ]
        },
        tourism: ["이리듐", "기동돓", "기쁨", "다이디뮴"],   // 5, 25, 39번 (4개 중 3개)
        lastTourism: null,
        transport: ["끄투 단어사전", "끄코유틸"],
        spaceTravel: "끄투 헬퍼",
        fixedTransport: "끄투 헬퍼",
        voice: false   // 칸 이름 음성 파일이 없음
    },
    // 끄투 프리서버를 개발하며 게임모드를 하나씩 추가하는 맵 (개발·IDE 테마). 타일 이름은 게임모드,
    // 칸 설명은 끄투 백과(../data/encyclopedia.js)의 게임 모드 설명 — 제목이나 다른 이름으로 찾고, 못 찾는 이름은 encyclopedia에 적음
    mode: {
        label: '끄투 게임모드',
        hint: '끄투 프리서버를 개발하며 게임모드를 하나씩 추가해 나가는 맵입니다.',
        unit: '게임모드',
        domain: '모드',
        tourismDomain: '기술',     // 관광지·이동수단은 끄투가 쓰는 기술 (아래)
        transportDomain: '기술',
        money: { name: '핑', noun: '핑', rate: 1 },
        cellInfo: 'encyclopedia',
        groups: {
            A: ["스피드퀴즈", "대화", "일본어 끝말잇기", "영어 앞말잇기", "영어 그림퀴즈", "한국어 가온뎃말잇기", "워드스택", "모음퀴즈"],
            B: ["수학 대결", "영어 단어대결", "한국어 끄투", "훈민정음", "전체", "영어 솎솎", "영어 타자대결"],
            C: ["영어 끄투", "자유", "한국어 타자대결", "한국어 솎솎", "한국어 앞말잇기", "한국어 십자말풀이"],
            D: ["영어 끝말잇기", "자음퀴즈", "한국어 쿵쿵따", "그림퀴즈"],
            E: ["한국어 끝말잇기", "한국어 단어 대결"]
        },
        encyclopedia: { "워드스택": "한국어 워드스택" },   // 백과 항목 제목 (이름이 백과의 제목·다른 이름에 없을 때만)
        // 관광지·이동수단은 끄투가 쓰는 기술 (docs/operation의 운영 문서): 끄투는 Node.js로 돌고, 유저·단어·상점은 PostgreSQL,
        // 랭킹은 Redis에 저장해요 (관광지). 이동수단은 탈것에 빗댈 수 있는 것: 게임 서버·채널을 잇는 WebSocket,
        // 웹 서버 Express(급행), 소셜 로그인 Passport(여권), 저장소에 설정이 있는 Docker(컨테이너를 나르는 고래)
        // 30번은 DNS(도메인을 어느 서버로든 이어 줌 = 원하는 칸으로 감), 그 이용료를 받는 32번은 DNS를 맡는 Cloudflare
        tourism: ["PostgreSQL", "Redis"],   // 5, 25번 (둘 다 나오고 자리만 섞임)
        lastTourism: "Node.js",
        transport: ["WebSocket", "Express", "Passport", "Docker"],   // 15, 28번 (4개 중 2개)
        spaceTravel: "DNS",
        fixedTransport: "Cloudflare",   // DNS 칸을 쓰면 이 칸 주인에게 이용료
        voice: false
    },
    // 끄투 프리서버를 운영하며 온갖 일을 겪고 서버를 키우는 맵 ('키우기' 게임 테마). 타일은 서버를 키우는 일(업그레이드),
    // 돈은 명성 (100핑 = 1명성). 쉬운 일일수록 앞쪽(싼) 그룹, 어려운 일일수록 뒤쪽(비싼) 그룹
    grow: {
        label: '끄투 프리서버 키우기',
        hint: '끄투 프리서버를 운영하며 온갖 일을 겪고 서버를 키워 나가는 맵입니다.',
        unit: '업그레이드',
        domain: '업그레이드',
        money: { name: '명성', noun: '명성', rate: 100 },   // 1명성 = 100핑
        cellInfo: 'map',
        // 그룹은 그 일을 하기가 얼마나 어려운지(구현 난도, 드는 돈·사람)로 나눔 — 쉬울수록 앞쪽(싼) 그룹. 그룹 안은 쉬운 순
        groups: {
            // 글이나 데이터만 넣으면 되는 일
            A: ["공지 작성", "서버 목록 등록", "단어 추가", "친구 초대", "칭호 추가", "출석 이벤트", "버그 수정"],
            // 사람을 모으거나, 끄투에 이미 있는 기능(랭킹·상점)을 손보거나, 작은 기능을 붙이는 일
            B: ["운영자 고용", "단어팀 고용", "튜토리얼 제작", "랭킹 도입", "백업 시스템", "상점 오픈", "신고 기능"],
            // 꾸준히 시간·돈이 들거나 화면 전체를 손보는 일
            C: ["유튜브 홍보", "디자이너 고용", "시즌 이벤트", "개발자 고용", "24시간 운영", "UI 개편", "매크로 차단"],
            // 게임 서버 코드를 크게 고치거나 바깥 사람·플랫폼과 함께 해야 하는 일
            D: ["게임모드 추가", "모바일 지원", "끄투 대회 개최", "방송인 섭외", "서버 확장", "전용 앱 출시"],
            // 큰돈과 조직이 있어야 하는 일
            E: ["끄투 리그 출범", "TV 광고", "데이터센터 구축"]
        },
        // 칸 정보와 구매 창에 나오는 한 줄 설명 (cellInfo: 'map')
        cellDesc: {
            "단어 추가": "사전에 없는 단어를 넣어 달라는 요청을 하나씩 들어준다. 끄투 서버의 기본 중의 기본.",
            "공지 작성": "업데이트 소식과 규칙을 공지로 정리해 둔다. 끝까지 읽는 사람은 별로 없다.",
            "버그 수정": "유저가 제보한 버그를 고친다. 하나를 고치면 두 개가 생긴다.",
            "출석 이벤트": "매일 들어오면 보상을 준다. 출석만 찍고 나가는 사람도 함께 늘어난다.",
            "친구 초대": "친구를 데려오면 둘 다 보상을 받는다. 첫 유저는 대부분 운영자의 친구다.",
            "서버 목록 등록": "끄투 프리서버 목록에 내 서버를 올린다. 이제 모르는 사람도 들어온다.",
            "튜토리얼 제작": "처음 온 사람에게 게임 방법을 알려 준다. 건너뛰기 버튼이 제일 많이 눌린다.",
            "단어팀 고용": "단어 추가 요청을 맡아 줄 단어팀을 꾸린다. 이제 운영자가 혼자 사전을 뒤지지 않아도 된다.",
            "디자이너 고용": "로고와 화면을 다듬어 줄 디자이너를 데려온다. 서버가 갑자기 있어 보인다.",
            "상점 오픈": "스킨과 아이템을 파는 상점을 연다. 상점 가격으로 매일 논쟁이 벌어진다.",
            "칭호 추가": "업적을 달성하면 칭호를 준다. 칭호를 모으려고 밤새는 사람이 생긴다.",
            "랭킹 도입": "점수 순위를 보여 준다. 1등 자리를 두고 신경전이 시작된다.",
            "신고 기능": "비매너 유저를 신고할 수 있게 한다. 신고함이 매일 꽉 찬다.",
            "매크로 차단": "단어를 대신 쳐 주는 프로그램을 막는다. 매크로 제작자와의 숨바꼭질이 시작된다.",
            "게임모드 추가": "끝말잇기 말고도 즐길 거리를 늘린다. 새 모드가 나올 때마다 사람이 몰린다.",
            "개발자 고용": "같이 코드를 짤 개발자를 구한다. 업데이트가 두 배로 빨라진다(고 믿는다).",
            "운영자 고용": "채팅과 방을 관리할 운영자를 뽑는다. 모집 공지 하나에 지원서가 수십 장 온다.",
            "유튜브 홍보": "서버 플레이 영상을 유튜브에 올린다. 조회수에 따라 그날 접속자가 달라진다.",
            "백업 시스템": "데이터를 날마다 백업해 둔다. 보통은 한 번 날려 본 뒤에야 만든다.",
            "모바일 지원": "폰에서도 편하게 할 수 있게 화면을 고친다. 쉬는 시간마다 접속자가 늘어난다.",
            "시즌 이벤트": "방학과 명절마다 특별 이벤트를 연다. 이벤트가 끝나면 다음 이벤트는 언제냐고 묻는다.",
            "UI 개편": "화면을 새로 갈아엎는다. 첫 주에는 원래대로 돌려 달라는 글이 쏟아진다.",
            "서버 확장": "서버를 늘려 더 많은 사람을 받는다. '서버 터졌다'는 말이 줄어든다.",
            "24시간 운영": "밤에도 서버를 끄지 않는다. 새벽 3시에도 끝말잇기는 계속된다.",
            "끄투 대회 개최": "서버 이름을 건 대회를 연다. 우승자는 서버의 얼굴이 된다.",
            "방송인 섭외": "방송인이 내 서버에서 방송을 한다. 방송하는 동안 방이 꽉 찬다.",
            "전용 앱 출시": "앱 장터에 내 서버 앱을 올린다. 별점 리뷰 확인이 하루 일과가 된다.",
            "데이터센터 구축": "서버를 빌려 쓰지 않고 직접 데이터센터를 짓는다. 전기 요금 고지서가 무섭다.",
            "TV 광고": "내 끄투 서버가 TV에 나온다. 부모님도 끄투를 알게 된다.",
            "끄투 리그 출범": "시즌마다 순위를 다투는 정식 리그를 연다. 끄투가 스포츠가 된다."
        },
        // 관광지 = 유저가 모이는 커뮤니티 (출발을 지날수록 커지는 통행료가 커뮤니티가 커지는 것과 맞음), 39번은 명예의 전당
        tourism: ["디스코드 서버", "공식 카페", "오픈채팅방"],   // 5, 25번 (3개 중 2개)
        lastTourism: "명예의 전당",
        // 이동수단 = 사람을 서버로 실어 오는 유입 경로
        transport: ["유튜브 라이브", "검색 광고", "배너 광고", "서버 제휴"],   // 15, 28번 (4개 중 2개)
        // 30번 서버 이전(원하는 칸으로 옮겨 감), 그 이용료를 받는 32번은 호스팅 업체
        spaceTravel: "서버 이전",
        fixedTransport: "호스팅 업체",
        voice: false
    }
};

/** 땅이 주인 없는 상태(은행/공공재)로 돌아갈 때의 초기화 — 채널·할증·정전 모두 리셋 */
function releaseCell(cell) {
    cell.owner = null;
    cell.tollMultiplier = 1.0;
    if (cell.channels) cell.channels = { potato: 0, naengi: 0, darae: 0 };
    if (cell.powerOutage) cell.powerOutage = false;
}

class Player {
    constructor(id, name, startingMoney) {
        this.id = id;
        this.name = name;
        this.money = startingMoney;
        this.position = 0;
        this.properties = [];
        this.inJail = false;
        this.jailTurns = 0;
        this.isSpaceTraveling = false;
        this.isBankrupt = false;
        this.skipNextWildcard = false;
        this.inventory = { freePass: 0, goldenCard: 0, molcomMaster: 0 };
        this.transportOwnerBonus = false;
        this.isSurrendered = false;
        // 팀 관련 필드
        this.teamId = null;
        this.teamMemberIndex = 0;
        // 더블 모드 전용
        this.socketIds = null;       // [socketId0, socketId1]
        this.activeDoubleIndex = 0;  // 현재 조작 중인 멤버 인덱스
    }

    async pay(amount, game, isToll = false) {
        if (this.isBankrupt) return 0;
        if (!Number.isFinite(amount) || amount <= 0) return 0;
        if ((isToll && this.inventory.freePass > 0) || this.inventory.goldenCard > 0) {
            let itemUse = null;
            if (game.rules.beggarKing) {
                // 거지왕 룰에서는 아이템이 있으면 강제 사용 (돈을 잃지 않게 방어)
                itemUse = (isToll && this.inventory.freePass > 0) ? 'freePass' : 'goldenCard';
            } else {
                itemUse = await game.ui.promptItemUse(this, amount, isToll);
            }

            if (itemUse === 'freePass' && isToll && this.inventory.freePass > 0) {
                await game.ui.log(`[아이템] ${this.name}님이 ${josaQ(game.cardName('freePass'), '을', '를')} 사용하여 통행료 ${game.money(amount)}을 면제받았습니다!`);
                this.inventory.freePass--;
                return 0;
            } else if (itemUse === 'goldenCard' && this.inventory.goldenCard > 0) {
                await game.ui.log(`[아이템] ${this.name}님이 ${josaQ(game.cardName('goldenCard'), '을', '를')} 사용하여 ${game.money(amount)} 지불을 방어했습니다!`);
                this.inventory.goldenCard--;
                return 0;
            }
        }

        if (this.money >= amount) {
            this.money -= amount;
            if (game) {
                game.ui.playSFX('purchase');
                game.ui.updateStatus();
                game.ui.animateMoney(this, amount, 'minus');
            }
            return amount;
        }

        // 돈이 부족한 경우 (파산 위기)
        if (isToll) {
            return await game.handleBankruptcyOrTransfer(this, amount);
        } else {
            // 비 통행료 지불 시 (벌금 등) 자산 매각으로 충당 시도
            return await game.handleFinesWithSell(this, amount);
        }
    }

    receive(amount, game = null) {
        if (!Number.isFinite(amount) || amount <= 0) return;
        this.money += amount;
        if (game) {
            game.ui.playSFX('purchase');
            game.ui.updateStatus();
            game.ui.animateMoney(this, amount, 'plus');
        }
    }

    bankrupt(game) {
        this.isBankrupt = true;
        this.money = 0;
        this.properties.forEach(prop => releaseCell(prop));
        this.properties = [];
        if (game && game.ui) {
            game.ui.updateBoard();
            game.ui.updateTokens();
        }
    }
}

class Cell {
    constructor(index, name, type) {
        this.index = index;
        this.name = name;
        this.type = type;
    }
}

class PropertyCell extends Cell {
    constructor(index, name, type, price, toll) {
        super(index, name, type);
        this.price = price;
        this.baseToll = toll;
        this.owner = null;
        this.tollMultiplier = 1.0;
    }

    getTotalValue() {
        return this.price;
    }
}

class ServerCell extends PropertyCell {
    constructor(index, group, name, prices, tolls) {
        super(index, name, 'SERVER', prices.domain, tolls.domain);
        this.group = group;
        this.prices = prices;
        this.tolls = tolls;
        this.channels = { potato: 0, naengi: 0, darae: 0 };
        this.powerOutage = false;
    }

    getChannelCount() {
        return this.channels.potato + this.channels.naengi + this.channels.darae;
    }

    isFull() {
        return this.getChannelCount() >= 8;
    }

    calculateToll() {
        if (!this.owner) return 0;
        if (this.powerOutage) return 0;
        let totalToll = this.baseToll;
        if (this.channels.potato === 1) totalToll += this.tolls.potato1;
        else if (this.channels.potato === 2) totalToll += this.tolls.potato2;
        if (this.channels.naengi > 0) totalToll += (this.tolls.naengi * this.channels.naengi);
        if (this.channels.darae > 0) totalToll += (this.tolls.darae * this.channels.darae);
        return Math.round(totalToll * this.tollMultiplier);
    }

    getTotalValue() {
        let val = this.price;
        val += this.channels.potato * this.prices.potato;
        val += this.channels.naengi * this.prices.naengi;
        val += this.channels.darae * this.prices.darae;
        return val;
    }
}

// 와일드카드 이름·설명은 wildcards.js에 모여 있음 (브라우저: 먼저 불러온 전역 WILDCARD_TEXT, Node: require)
const CARD_TEXT = typeof WILDCARD_TEXT !== 'undefined' ? WILDCARD_TEXT : require('./wildcards.js');

/** 카드 글자 하나 고르기: 그 맵 이름(long, mode)으로 적힌 값이 있으면 그것, 없으면 기본값(프리서버 맵). 표에 없는 ID는 ID 그대로 */
function wildcardText(id, map, field) {
    const t = CARD_TEXT[id];
    if (!t) return field === 'name' ? id : '';
    const own = map && map !== 'free' && GAME_MAPS[map] ? t[map] : null;
    return (own && own[field]) || t[field] || (field === 'name' ? id : '');
}

/** 핑 금액 → 맵 단위의 수 (장문 맵: 10핑 = 1점, 정수로 반올림) */
function moneyValue(amount, map) {
    const rate = (GAME_MAPS[map] || GAME_MAPS.free).money.rate;
    return rate === 1 ? amount : Math.round(amount / rate);
}

/** 핑 금액 → 화면 글자. sep이면 천 단위 쉼표 (예: 장문 맵 15000 → "1,500점") */
function formatMoney(amount, map, sep) {
    const v = moneyValue(amount, map);
    return (sep ? v.toLocaleString() : String(v)) + (GAME_MAPS[map] || GAME_MAPS.free).money.name;
}

/** 단어 + 조사 한 개 ('을'·'이'·'은'·'과'·'으로' 등, 받침 있는 쪽·없는 쪽 어느 것으로 적어도 됨). 모르는 조사는 그대로 붙임 */
function withParticle(word, particle) {
    const pair = { 을: '를', 를: '를', 이: '가', 가: '가', 은: '는', 는: '는', 과: '와', 와: '와', 으로: '로', 로: '로' }[particle];
    const withBatchim = { 를: '을', 가: '이', 는: '은', 와: '과', 로: '으로' }[particle] || particle;
    return pair ? josa(word, withBatchim, pair) : word + particle;
}

// ─────────────────────────────────────────────────────────────
// 와일드카드 금액 (핑) — 카드 효과와 카드 설명이 이 값을 같이 쓴다. 금액을 바꾸려면 여기만 고치면 된다.
//   설명(wildcards.js)에는 {darae}·{amount:을}처럼 적으면 그 맵 단위로 바뀌어 나온다
//   (1000핑 → 프리서버 맵 "1000핑", 장문 맵 "100점", 끄투 프리서버 키우기 맵 "10명성")
//   darae·naengi·potato: 채널 하나당 (내 서버 칸의 채널 수만큼 냄), amount: 한 번에 주고받는 돈, perPip: 주사위 합 1당
// ─────────────────────────────────────────────────────────────
const CARD_AMOUNTS = {
    repair: { darae: 2000, naengi: 1500, potato: 1000 },
    serverFee: { darae: 1500, naengi: 1000, potato: 600 },
    hireAdmin: { darae: 1000, naengi: 600, potato: 300 },
    first: { amount: 2000 },      // 다른 사람마다 받음
    oddEven: { perPip: 500 },     // 맞히면 주사위 합 × 이 값을 받고, 틀리면 냄
    splurge: { amount: 2000 },
    lostBet: { amount: 2000 },
    rating: { amount: 5000 },
    heaven: { amount: 10000 },
    ad: { amount: 1000 },
    donation: { amount: 2000 },
    event: { amount: 3000 },
    champion: { amount: 5000 }
};

/** 채널 비용 카드: 내 서버 칸의 채널 수 × 채널 하나당 금액 (CARD_AMOUNTS의 darae·naengi·potato) */
function channelFee(player, fee) {
    let cost = 0;
    player.properties.forEach(prop => {
        if (prop instanceof ServerCell) {
            cost += prop.channels.darae * fee.darae + prop.channels.naengi * fee.naengi + prop.channels.potato * fee.potato;
        }
    });
    return cost;
}

class WildcardDeck {
    constructor() {
        this.cards = [
            { id: 'gambling', action: async (g, p) => { const rng = await g.nextRandom('gambling'); await g.movePlayerTo(p, rng.int(40)); } },
            {
                id: 'randomTrip', action: async (g, p) => {
                    const rng = await g.nextRandom('dice');
                    const dice1 = rng.dice();
                    const dice2 = rng.dice();
                    const diceSum = dice1 + dice2;

                    await g.ui.showDiceAnimation(dice1, dice2);

                    await g.ui.log(`[${g.cardName('randomTrip')}] 주사위 합: ${diceSum}`);
                    if (diceSum === 7) await g.movePlayerTo(p, g.getBoardPos(39), true);
                    else if (diceSum <= 6) await g.movePlayerTo(p, g.getBoardPos(5), true);
                    else await g.movePlayerTo(p, g.getBoardPos(25), true);
                }
            },
            {
                id: 'teleport', action: async (g, p) => {
                    // c.index는 원래 인덱스라 보드 섞기 후 배열 위치와 다름 → indexOf로 보드 위치 수집
                    const wildcardBoardPositions = [];
                    g.board.forEach((c, i) => { if (c.type === 'WILDCARD') wildcardBoardPositions.push(i); });

                    let nextIdx = p.position + 1;
                    while (g.board[nextIdx % 40].type !== 'WILDCARD') nextIdx++;
                    const nextW = nextIdx % 40;

                    let prevIdx = p.position - 1;
                    if (prevIdx < 0) prevIdx += 40;
                    while (g.board[prevIdx].type !== 'WILDCARD') {
                        prevIdx--;
                        if (prevIdx < 0) prevIdx += 40;
                    }
                    const prevW = prevIdx;

                    const otherWildcards = wildcardBoardPositions.filter(w => w !== nextW && w !== prevW && w !== p.position);
                    const randomW = otherWildcards.length > 0
                        ? (await g.nextRandom('teleport')).pick(otherWildcards)
                        : undefined;

                    const options = [
                        { value: prevW, label: `이전 와일드카드 (${prevW}번째 칸)` },
                        { value: nextW, label: `다음 와일드카드 (${nextW}번째 칸)` }
                    ];
                    if (randomW !== undefined) {
                        options.push({ value: randomW, label: `랜덤 와일드카드 (${randomW}번째 칸)` });
                    }

                    g.ui.playVoice('selectwheretogo');
                    const selection = await g.ui.promptSelect(g.cardName('teleport'), "이동할 와일드카드 칸을 선택하세요.", options, true);
                    const dest = parseInt(selection);

                    if (isNaN(dest)) {
                        await g.ui.log(`${p.name}님이 ${josaQ(g.cardName('teleport'), '을', '를')} 취소했습니다.`);
                        return;
                    }

                    await g.ui.log(`${p.name}님이 ${dest}번째 칸 와일드카드로 순간이동합니다!`);
                    p.skipNextWildcard = true;
                    const isForward = dest !== prevW;
                    await g.movePlayerTo(p, dest, true, true, false, isForward);
                }
            },
            { id: 'doubleDown', action: async (g, p) => { g.globalDoubleToll++; g.ui.updateStatus(); await g.ui.log(`[글로벌 효과] 다음 통행료는 ${Math.pow(2, g.globalDoubleToll)}배가 됩니다! (현재 중첩 ${g.globalDoubleToll}회)`); } },
            {
                id: 'hack', action: async (g, p) => {
                    const tag = g.cardName('hack');
                    const opponentServers = g.board.filter(c =>
                        c instanceof ServerCell && c.owner && c.owner !== p && !c.owner.isBankrupt &&
                        !(g.gameMode === 'team' && c.owner.teamId !== null && c.owner.teamId === p.teamId)
                    );
                    if (opponentServers.length === 0) {
                        await g.ui.log(`[${tag}] 고를 수 있는 상대 ${josa(g.unit, '이', '가')} 없습니다.`);
                        return;
                    }

                    await g.ui.log(`[${tag}] 보드에서 상대 ${josa(g.unit, '을', '를')} 클릭하세요.`);
                    const targetBoardIdx = await new Promise(resolve => {
                        g.ui.enableHackingSelection(opponentServers, resolve);
                    });

                    if (targetBoardIdx === 'skip' || targetBoardIdx === null) {
                        await g.ui.log(`[${tag}] 시간이 초과되었거나 취소되었습니다.`);
                        return;
                    }

                    const server = g.board[targetBoardIdx];
                    if (!server || !server.owner || server.owner === p) {
                        await g.ui.log(`[${tag}] 유효하지 않은 대상입니다.`);
                        return;
                    }
                    const prevOwner = server.owner;
                    prevOwner.properties = prevOwner.properties.filter(prop => prop !== server);
                    releaseCell(server);
                    await g.ui.log(`[${tag}] ${prevOwner.name}님의 '${server.name}' ${josa(g.unit, '이', '가')} 주인 없는 땅이 되었습니다!`);
                    g.ui.updateBoard();
                    g.ui.updateStatus();
                }
            },
            {
                id: 'shutdown', action: async (g, p) => {
                    const servers = p.properties.filter(prop => prop instanceof ServerCell).sort((a, b) => b.getTotalValue() - a.getTotalValue());
                    if (servers.length > 0) {
                        const server = servers[0];
                        const sellPrice = g.roundMoney(server.getTotalValue() / 2);
                        await g.ui.log(`[${g.cardName('shutdown')}] ${server.name} ${josa(g.unit, '을', '를')} 반값(${g.money(sellPrice)})에 팝니다.`);
                        p.receive(sellPrice, g);
                        releaseCell(server);
                        p.properties = p.properties.filter(prop => prop !== server);
                        g.ui.updateBoard();
                    } else {
                        await g.ui.log(`[${g.cardName('shutdown')}] 팔 ${josa(g.unit, '이', '가')} 없습니다.`);
                    }
                }
            },
            {
                id: 'repair', action: async (g, p) => {
                    const cost = channelFee(p, CARD_AMOUNTS.repair);
                    await g.ui.log(`[${g.cardName('repair')}] 채널 비용으로 ${g.money(cost)}을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            {
                id: 'serverFee', action: async (g, p) => {
                    const cost = channelFee(p, CARD_AMOUNTS.serverFee);
                    await g.ui.log(`[${g.cardName('serverFee')}] 채널 비용으로 ${g.money(cost)}을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            {
                id: 'hireAdmin', action: async (g, p) => {
                    const cost = channelFee(p, CARD_AMOUNTS.hireAdmin);
                    await g.ui.log(`[${g.cardName('hireAdmin')}] 채널 비용으로 ${g.money(cost)}을 청구합니다.`);
                    if (cost > 0) {
                        const paid = await p.pay(cost, g);
                        if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); }
                    }
                }
            },
            { id: 'molcom', action: async (g, p) => { p.inventory.molcomMaster++; await g.ui.log(`[획득] '${g.cardName('molcom')}' 획득!`); } },
            {
                id: 'first', action: async (g, p) => {
                    for (let op of g.players) {
                        if (op !== p && !op.isBankrupt &&
                            !(g.gameMode === 'team' && op.teamId !== null && op.teamId === p.teamId)) {
                            const paid = await op.pay(CARD_AMOUNTS.first.amount, g);
                            // 파산해서 남은 잔액이 있어도 받는 사람에게 전달
                            if (paid > 0) p.receive(paid, g);
                        }
                    }
                }
            },
            {
                id: 'oddEven', action: async (g, p) => {
                    const prediction = await g.ui.promptOddEvenPrediction();
                    // 예측을 받은 "뒤에" 난수를 요청해야 함 (P2P에서 미리 알 수 없게)
                    const rng = await g.nextRandom('dice');
                    const dice1 = rng.dice();
                    const dice2 = rng.dice();
                    const diceSum = dice1 + dice2;

                    await g.ui.showDiceAnimation(dice1, dice2);

                    const isEven = (diceSum % 2 === 0);
                    const betEven = (prediction === 'even');
                    const stake = diceSum * CARD_AMOUNTS.oddEven.perPip;

                    if (isEven === betEven) {
                        await g.ui.log(`주사위 합: ${diceSum}. 예측 성공! ${g.money(stake)} 획득.`); p.receive(stake, g);
                    }
                    else {
                        await g.ui.log(`주사위 합: ${diceSum}. 예측 실패! ${g.money(stake)} 잃음.`); await p.pay(stake, g);
                    }
                }
            },
            { id: 'splurge', action: async (g, p) => { const paid = await p.pay(CARD_AMOUNTS.splurge.amount, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { id: 'lostBet', action: async (g, p) => { const paid = await p.pay(CARD_AMOUNTS.lostBet.amount, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { id: 'rating', action: async (g, p) => { const paid = await p.pay(CARD_AMOUNTS.rating.amount, g); if (g.rules.publicGoods) { g.fundAmount += paid; g.ui.updateBoard(); } } },
            { id: 'heaven', action: async (g, p) => p.receive(CARD_AMOUNTS.heaven.amount, g) },
            { id: 'ad', action: async (g, p) => p.receive(CARD_AMOUNTS.ad.amount, g) },
            { id: 'donation', action: async (g, p) => p.receive(CARD_AMOUNTS.donation.amount, g) },
            { id: 'event', action: async (g, p) => p.receive(CARD_AMOUNTS.event.amount, g) },
            { id: 'champion', action: async (g, p) => p.receive(CARD_AMOUNTS.champion.amount, g) },
            { id: 'maintenance', action: async (g, p) => await g.movePlayer(p, -2) },
            { id: 'sleeping', action: async (g, p) => await g.movePlayer(p, -3) },
            {
                id: 'exam', action: async (g, p) => {
                    const jailPos = g.getBoardPos(10);
                    p.position = jailPos;
                    p.inJail = true;
                    p.jailTurns = 0;
                    g.ui.playSFX('fail');
                    g.ui.playVoice('computerblocked');
                    await g.ui.log("컴퓨터 금지 칸으로 강제 이동됨!");
                    g.ui.updateTokens();
                }
            },
            {
                id: 'lap', action: async (g, p) => {
                    const origPos = p.position;
                    const fundPos = g.getBoardPos(20);
                    const stepsToFund = (fundPos - origPos + 40) % 40;
                    const stepsBack = (origPos - fundPos + 40) % 40;

                    await g.ui.log(`[${g.cardName('lap')}] 한 바퀴를 돌아 기금을 회수합니다!`);
                    await g.movePlayer(p, stepsToFund, 100);

                    if (!p.isBankrupt) {
                        p.skipNextWildcard = true;
                        await g.movePlayer(p, stepsBack, 100);
                    }
                }
            },
            {
                id: 'linkA', action: async (g, p) => {
                    await g.ui.log(`[${g.cardName('linkA')}] ${josa(g.board[g.getBoardPos(15)].name, '을', '를')} 거쳐 ${g.board[g.getBoardPos(3)].name} 칸으로 갑니다.`);
                    await g.movePlayerTo(p, g.getBoardPos(15), true, true, true);
                    if (!p.isBankrupt) await g.movePlayerTo(p, g.getBoardPos(3), true, true, false);
                }
            },
            {
                id: 'linkB', action: async (g, p) => {
                    await g.ui.log(`[${g.cardName('linkB')}] ${josa(g.board[g.getBoardPos(28)].name, '을', '를')} 거쳐 ${g.board[g.getBoardPos(1)].name} 칸으로 갑니다.`);
                    await g.movePlayerTo(p, g.getBoardPos(28), true, true, true);
                    if (!p.isBankrupt) await g.movePlayerTo(p, g.getBoardPos(1), true, true, false);
                }
            },
            {
                id: 'yummy', action: async (g, p) => {
                    await g.ui.log(`[기금 획득] 누적된 기금 ${g.money(g.fundAmount)} 획득!`);
                    p.receive(g.fundAmount, g);
                    g.fundAmount = 0;
                    g.ui.updateBoard();
                }
            },
            {
                id: 'upgrade', action: async (g, p) => {
                    const upgradeableServers = p.properties.filter(prop =>
                        prop instanceof ServerCell && !prop.isFull()
                    );

                    if (upgradeableServers.length > 0) {
                        const decision = await g.ui.promptSelectServerToBuild(p, upgradeableServers);
                        if (decision !== 'cancel') {
                            const s = upgradeableServers[decision];

                            const channelOptions = [];
                            if (s.channels.darae < 3) channelOptions.push({ value: 'darae', label: `다래 채널 (${g.money(s.prices.darae)}, ${s.channels.darae}/3)` });
                            if (s.channels.naengi < 3) channelOptions.push({ value: 'naengi', label: `냉이 채널 (${g.money(s.prices.naengi)}, ${s.channels.naengi}/3)` });
                            if (s.channels.potato < 2) channelOptions.push({ value: 'potato', label: `감자 채널 (${g.money(s.prices.potato)}, ${s.channels.potato}/2)` });

                            const type = channelOptions.length > 0
                                ? await g.ui.promptSelect(`'${s.name}' 채널 선택`, '설치할 채널 종류를 선택하세요.', channelOptions)
                                : '';
                            const cost = type ? s.prices[type] : 0;

                            if (type) {
                                const maxPerType = { darae: 3, naengi: 3, potato: 2 };
                                if (s.channels[type] >= maxPerType[type] || s.isFull()) {
                                    await g.ui.log(`[${g.cardName('upgrade')}] 채널 한계를 초과했습니다.`);
                                } else {
                                    await p.pay(cost, g);
                                    if (!p.isBankrupt) {
                                        s.channels[type]++;
                                        await g.ui.log(`[${g.cardName('upgrade')}] '${s.name}' ${g.unit}에 ${type} 채널 설치 완료!`);
                                        g.ui.updateBoard();
                                        g.ui.updateStatus();
                                    }
                                }
                            }
                        } else {
                            await g.ui.log(`[${g.cardName('upgrade')}] 취소되었습니다.`);
                        }
                    } else {
                        await g.ui.log(`[${g.cardName('upgrade')}] 채널을 추가할 수 있는 ${josa(g.unit, '이', '가')} 없습니다.`);
                    }
                }
            },
            { id: 'legend', action: async (g, p) => await g.movePlayerTo(p, g.getBoardPos(39), true) },
            { id: 'home', action: async (g, p) => { await g.movePlayerTo(p, 0, true, true); await g.ui.log(`출발지로 돌아가 ${g.money(5000)}을 받았습니다.`); } },
            { id: 'freePass', action: async (g, p) => { p.inventory.freePass++; await g.ui.log(`[획득] '${g.cardName('freePass')}' 획득!`); } },
            { id: 'fakePass', action: async (g, p) => { await g.ui.log(`[획득] '${g.cardName('fakePass')}' 획득!`); } },
            { id: 'goldenCard', action: async (g, p) => { p.inventory.goldenCard++; await g.ui.log(`[획득] '${g.cardName('goldenCard')}' 획득!`); } },
            { id: 'popular', action: async (g, p) => await g.movePlayer(p, 2) },
            { id: 'ddos', action: async (g, p) => await g.movePlayer(p, 3) },
            {
                id: 'doubleHalf', action: async (g, p) => {
                    const owned = p.properties.filter(c => c instanceof PropertyCell);
                    if (owned.length < 2) {
                        await g.ui.log(`[${g.cardName('doubleHalf')}] 자신의 소유 땅이 2개 미만이라 효과 없음.`);
                        return;
                    }
                    const options1 = owned.map((c, i) => ({ value: i.toString(), label: c.name }));
                    const selection1 = await g.ui.promptSelect(`${g.cardName('doubleHalf')} ①`, "통행료를 2배로 만들 땅을 선택하세요.", options1);
                    const idx1 = parseInt(selection1);
                    if (isNaN(idx1)) return;
                    const cell1 = owned[idx1];
                    const remaining = owned.filter((_, i) => i !== idx1);
                    const options2 = remaining.map((c, i) => ({ value: i.toString(), label: c.name }));
                    const selection2 = await g.ui.promptSelect(`${g.cardName('doubleHalf')} ②`, "통행료를 절반으로 만들 땅을 선택하세요.", options2);
                    const idx2 = parseInt(selection2);
                    if (isNaN(idx2)) return;
                    const cell2 = remaining[idx2];
                    cell1.tollMultiplier = Math.round(cell1.tollMultiplier * 2 * 100) / 100;
                    cell2.tollMultiplier = Math.round(cell2.tollMultiplier * 0.5 * 100) / 100;
                    await g.ui.log(`[${g.cardName('doubleHalf')}] '${cell1.name}' 통행료 ${cell1.tollMultiplier}배, '${cell2.name}' 통행료 ${cell2.tollMultiplier}배로 변경!`);
                    g.ui.updateBoard();
                }
            },
            {
                id: 'hotTime', action: async (g, p) => {
                    // hotTimeTurns = 남은 바퀴 수. 카드를 뽑은 사람의 차례를 떠날 때마다 1바퀴씩 줄어든다.
                    g.hotTimeTurns = 3;
                    g.hotTimeAnchor = p.id;
                    g.hotTimeFirstTransition = true;
                    g.ui.updateStatus();
                    await g.ui.log(`[${g.cardName('hotTime')}] 다음 플레이어부터 3바퀴간 모든 통행료가 2배가 됩니다!`);
                }
            },
            {
                id: 'outage', action: async (g, p) => {
                    const myServers = p.properties.filter(prop => prop instanceof ServerCell && !prop.powerOutage);
                    if (myServers.length === 0) {
                        await g.ui.log(`[${g.cardName('outage')}] 고를 수 있는 ${josa(g.unit, '이', '가')} 없습니다.`);
                        return;
                    }
                    const server = (await g.nextRandom('outage')).pick(myServers);
                    server.powerOutage = true;
                    await g.ui.log(`[${g.cardName('outage')}] '${server.name}' ${g.unit}의 통행료가 누군가 방문할 때까지 무료입니다.`);
                    g.ui.updateBoard();
                }
            },
            {
                id: 'speculator', action: async (g, p) => {
                    const emptyLands = g.board.filter(c => c instanceof PropertyCell && !c.owner);
                    if (emptyLands.length === 0) {
                        await g.ui.log(`[${g.cardName('speculator')}] 구입 가능한 빈 땅이 없습니다.`);
                        return;
                    }
                    const land = (await g.nextRandom('speculator')).pick(emptyLands);
                    const buyPrice = land.price * 2;
                    await g.ui.log(`[${g.cardName('speculator')}] '${land.name}' 땅이 선택되었습니다! 2배 가격(${g.money(buyPrice)})에 구입 가능합니다.`);
                    if (p.money < buyPrice) {
                        await g.ui.log(`[${g.cardName('speculator')}] 자금이 부족하여 구입할 수 없습니다.`);
                        return;
                    }
                    const confirmed = await g.ui.confirm(`'${land.name}'을(를) ${g.money(buyPrice)}(2배 가격)에 구입하시겠습니까?`);
                    if (confirmed) {
                        p.money -= buyPrice;
                        g.ui.animateMoney(p, buyPrice, 'minus');
                        land.owner = p;
                        land.tollMultiplier = 1.0;
                        p.properties.push(land);
                        g.ui.playSFX('purchase');
                        g.ui.playVoice('purchasecomplete');
                        await g.ui.log(`[${g.cardName('speculator')}] '${land.name}' 구입 완료! (${g.money(buyPrice)} 지불)`);
                        g.ui.updateBoard();
                        g.ui.updateStatus();
                        g.checkAndDeclareMonopolyWin(p);
                    } else {
                        await g.ui.log(`[${g.cardName('speculator')}] 구입을 포기했습니다.`);
                    }
                }
            }
        ];
        // 덱 순서를 미리 섞어두지 않는다. P2P에서는 모든 참가자가 상태를 갖고 있으므로
        // 순서가 미리 정해져 있으면 개발자도구로 다음 카드를 엿볼 수 있기 때문.
        // 대신 뽑는 순간 "이번 바퀴에 아직 안 나온 카드" 중에서 무작위로 고른다.
        // cards 배열 앞쪽 undrawnCount개 = 아직 안 나온 카드, 뒤쪽 = 이번 바퀴에 이미 나온 카드
        this.undrawnCount = this.cards.length;
    }

    async draw(game, player) {
        if (this.cards.length === 0) {
            console.error("Wildcard deck is empty! Reshuffling default cards.");
            // 원래는 이 상황이 발생하면 안 됩니다. 비상용으로 재생성 로직이 필요할 수 있습니다.
            return;
        }

        // 한 바퀴를 다 돌았으면 전체를 다시 후보로 (= 덱 다시 섞기)
        if (this.undrawnCount <= 0 || this.undrawnCount > this.cards.length) {
            this.undrawnCount = this.cards.length;
        }
        const rng = await game.nextRandom('wildcard');
        const [card] = this.cards.splice(rng.int(this.undrawnCount), 1);
        this.undrawnCount--;
        console.log(`[Wildcard] Player ${player.name} drew: ${card.id}`);

        try {
            if (WildcardDeck.ITEM_CARDS.includes(card.id)) {
                game.ui.playSFX('specialcard');
            } else if (WildcardDeck.BAD_CARDS.includes(card.id)) {
                game.ui.playSFX('fail');
            } else {
                game.ui.playSFX('normalcard');
            }

            const title = game.cardName(card.id);
            await game.ui.showWildcard(player.id, player.name, title, game.cardDesc(card.id));

            // 골든카드: 현금 지불 카드는 pay()에서 막고, 그 외 나쁜 카드(이동·매각·정전)는 여기서 막는다.
            // 거지왕 룰에서는 골든카드가 파산을 방해하므로 있으면 강제 사용.
            if (WildcardDeck.BLOCKABLE.includes(card.id) && player.inventory.goldenCard > 0) {
                const use = game.rules.beggarKing
                    ? true
                    : await game.ui.confirm(`'${title}' 카드 효과를 ${josaQ(game.cardName('goldenCard'), '으로', '로')} 막으시겠습니까?`);
                if (use) {
                    player.inventory.goldenCard--;
                    await game.ui.log(`[아이템] ${player.name}님이 ${josaQ(game.cardName('goldenCard'), '을', '를')} 사용하여 '${title}' 효과를 막았습니다!`);
                    game.ui.updateStatus();
                    return;
                }
            }
            await card.action(game, player);
        } catch (error) {
            console.error(`Error executing wildcard '${card.id}':`, error);
        } finally {
            this.cards.push(card);
        }
    }
}

class KkutuMarbleGame {
    /**
     * @param {object} [options]
     * @param {string} [options.seed] 게임 시드. 같은 시드 + 같은 행동 순서 → 항상 같은 결과. 없으면 새로 생성.
     * @param {(eventNo: number, label: string) => SeededRandom | Promise<SeededRandom>} [options.randomProvider]
     *        게임 중 난수 이벤트마다 호출. P2P에서는 commit-reveal 결과를 돌려주는 함수로 교체.
     */
    constructor(ui, playerCount = 2, startMoney = 35000, rule = 'instant', playerNames = [], rules = {}, gameMode = 'solo', teamAssignments = null, options = {}) {
        this.ui = ui;
        this.players = [];
        this.gameMode = gameMode;

        // 난수: 보드 배치(공개 정보)는 시드에서 바로 뽑고,
        // 게임 중 랜덤(주사위·카드 등)은 이벤트마다 공급자에게 새로 요청한다.
        this.seed = options.seed != null ? String(options.seed) : generateSeed();
        this.setupRandom = new SeededRandom(`${this.seed}:setup`);
        this.randomProvider = options.randomProvider || createSeedRandomProvider(this.seed);
        this.randomEventCount = 0;

        // 이름 목록이 없으면 기본 이름 생성
        if (playerNames.length === 0) {
            for (let i = 0; i < playerCount; i++) playerNames.push(`플레이어 ${i + 1}`);
        }

        for (let i = 0; i < playerCount; i++) {
            const p = new Player(i, playerNames[i], startMoney);
            if (gameMode === 'team' && teamAssignments && teamAssignments[i]) {
                p.teamId = teamAssignments[i].teamId;
                p.teamMemberIndex = teamAssignments[i].teamMemberIndex;
            }
            this.players.push(p);
        }

        this.currentPlayerIndex = 0;
        this.fundAmount = 0;
        this.fundTax = 2000;
        this.globalDoubleToll = 0;
        this.deck = new WildcardDeck();
        // 맵: 'free'(프리서버) | 'long'(장문) | 'mode'(끄투 게임모드) | 'grow'(끄투 프리서버 키우기) — 보드 이름을 만들기 전에 정해야 함
        this.map = GAME_MAPS[rules && rules.map] ? rules.map : 'free';
        this.board = this.initBoard();
        this.rule = rule;
        this.rules = { landBuyout: false, lineMonopoly: false, publicGoods: false, beggarKing: false, serverShuffle: false, slightlyRandom: false, timeLimit: 0, turnLimit: 0, ...rules, map: this.map };
        // 도메인 분배와 라인 독점은 함께 쓸 수 없다 (분배가 우선)
        if (rule === 'draft') this.rules.lineMonopoly = false;
        this.gameEnded = false;
        this.hotTimeTurns = 0;          // 핫타임 남은 바퀴 수
        this.hotTimeAnchor = -1;        // 핫타임 카드를 뽑은 플레이어(이 사람의 차례를 지나갈 때마다 1바퀴)
        this.hotTimeFirstTransition = false;

        // 시간·턴 제한 (0 = 무제한). 끝나면 돈이 가장 많은 쪽이 승리 (declareLimitWinner)
        //   시간: 다 되면 다음 차례인 사람부터 마지막 한 바퀴 / 턴: 모두가 그 횟수만큼 차례를 돌면 끝
        this.timeLimit = (Number(this.rules.timeLimit) || 0) * 60;   // 초
        this.turnLimit = Number(this.rules.turnLimit) || 0;           // 한 사람당 차례 수
        this.round = 1;                 // 지금 몇 번째 바퀴인지 (1번 플레이어 차례가 돌아올 때마다 +1)
        this.clockReports = this.players.map(() => 0);   // 플레이어마다 마지막으로 알린 경과 시간(초, reportClock)
        this.clockBase = -1;            // 본 게임이 시작된 시각 (분배 시간은 빼고 셈). -1: 아직
        this.finalLapFrom = -1;         // 시간이 다 돼 마지막 바퀴를 시작한 자리. 이 자리 차례가 다시 오면 끝
        this.turnFresh = true;          // 이번 차례의 시간 확인을 아직 안 함 (checkTimeLimit)

        if (this.rules.slightlyRandom) this.applySlightlyRandom();
        if (this.rules.serverShuffle) this.applyServerShuffle();

        this.draftQueue = [];
        this.draftDirection = 1;
        this.draftIndex = 0;
        this.draftTurnsUsed = [];
        this.draftMaxTurns = 0;
        this.onGameEnd = null;
        this.isProcessingDice = false;
        this.awaitingEndTurn = false;
    }

    /**
     * 게임 중 난수 이벤트 1회(주사위 굴림, 카드 뽑기 등)에 쓸 난수열을 받는다.
     * 모든 참가자가 같은 코드를 같은 순서로 실행하므로 eventNo가 곧 동기화 기준이 된다.
     * 결과를 미리 알면 안 되는 선택(홀짝 예측 등)은 반드시 이 호출 "전에" 받아야 한다.
     * @param {string} label 이벤트 이름 ('dice', 'wildcard' 등) — P2P 표시/디버그용
     * @returns {Promise<SeededRandom>}
     */
    async nextRandom(label) {
        const eventNo = this.randomEventCount++;
        return await this.randomProvider(eventNo, label);
    }

    initBoard() {
        const rng = this.setupRandom;
        const map = GAME_MAPS[this.map];
        // 섞는 순서(A~E, 관광지, 이동수단)는 바꾸면 안 됨 — 같은 시드에서 프리서버 맵 배치가 예전과 같게
        const groups = {};
        ['A', 'B', 'C', 'D', 'E'].forEach(g => { groups[g] = rng.shuffle(map.groups[g].slice()); });
        groups.X = rng.shuffle(map.tourism.slice());
        groups.T = rng.shuffle(map.transport.slice());

        // 섞인 후보 뒤에서부터 하나씩. 원래 글의 첫 8글자가 이미 나온 것과 같으면 건너뜀
        const usedPrefixes = new Set();
        const take = (groupName) => {
            const pool = groups[groupName];
            while (pool.length > 0) {
                const item = pool.pop();
                const [name, short] = Array.isArray(item) ? item : [item, null];
                const prefix = name.replace(/\s+/g, '').slice(0, 8);
                if (usedPrefixes.has(prefix)) continue;
                usedPrefixes.add(prefix);
                return { name, boardName: short };
            }
            throw new Error(`${map.label} 맵 ${groupName} 그룹의 이름이 모자랍니다.`);
        };
        const named = (cell, entry) => {
            if (entry.boardName) cell.boardName = entry.boardName;  // 보드 칸에만 쓰는 줄임말 ('|'은 모바일 보드 줄바꿈)
            if (!map.voice) cell.noVoice = true;
            return cell;
        };

        const createServer = (idx, groupName, pArr) => {
            const [dP, dT, dC, nC, pC, dTl, nTl, p1Tl, p2Tl] = pArr.map(x => x * 100);
            const entry = take(groupName);
            return named(new ServerCell(idx, groupName, entry.name,
                { domain: dP, darae: dC, naengi: nC, potato: pC },
                { domain: dT, darae: dTl, naengi: nTl, potato1: p1Tl, potato2: p2Tl }), entry);
        };
        const createTourism = (idx, p, t) => { const e = take('X'); return named(new PropertyCell(idx, e.name, 'TOURISM', p * 100, t * 100), e); };
        const createTransport = (idx, p, t) => { const e = take('T'); return named(new PropertyCell(idx, e.name, 'TRANSPORT', p, t), e); };

        const board = new Array(40);
        board[0] = new Cell(0, "출발", 'START');
        board[1] = createServer(1, 'A', [5, 1, 25, 15, 5, 25, 9, 2, 5]);
        board[2] = new Cell(2, "와일드카드", 'WILDCARD');
        board[3] = createServer(3, 'A', [8, 2, 25, 15, 5, 45, 18, 3, 7]);
        board[4] = createServer(4, 'A', [8, 2, 25, 15, 5, 45, 18, 3, 7]);
        board[5] = createTourism(5, 20, 30);
        board[6] = createServer(6, 'A', [10, 3, 25, 15, 5, 55, 27, 4, 9]);
        board[7] = new Cell(7, "와일드카드", 'WILDCARD');
        board[8] = createServer(8, 'A', [10, 3, 25, 15, 5, 55, 27, 4, 9]);
        board[9] = createServer(9, 'B', [12, 4, 25, 15, 5, 60, 30, 4, 10]);
        board[10] = new Cell(10, "컴퓨터 금지", 'JAIL');
        board[11] = createServer(11, 'B', [14, 5, 50, 30, 10, 75, 45, 6, 15]);
        board[12] = new Cell(12, "와일드카드", 'WILDCARD');
        board[13] = createServer(13, 'B', [16, 5, 50, 30, 10, 90, 50, 6, 18]);
        board[14] = createServer(14, 'B', [16, 5, 50, 30, 10, 90, 50, 6, 18]);
        board[15] = createTransport(15, 2000, 3000);
        board[16] = createServer(16, 'B', [18, 6, 50, 30, 10, 95, 55, 7, 20]);
        board[17] = new Cell(17, "와일드카드", 'WILDCARD');
        board[18] = createServer(18, 'B', [18, 6, 50, 30, 10, 95, 55, 7, 20]);
        board[19] = createServer(19, 'C', [20, 6, 50, 30, 10, 100, 60, 8, 22]);
        board[20] = new Cell(20, "끄투발전기금 수령", 'FUND_RECV');
        board[21] = createServer(21, 'C', [22, 7, 75, 40, 15, 105, 70, 9, 25]);
        board[22] = new Cell(22, "와일드카드", 'WILDCARD');
        board[23] = createServer(23, 'C', [24, 7, 75, 45, 15, 110, 75, 10, 30]);
        board[24] = createServer(24, 'C', [24, 7, 75, 45, 15, 110, 75, 10, 30]);
        board[25] = createTourism(25, 50, 60);
        board[26] = createServer(26, 'C', [26, 8, 75, 45, 15, 115, 80, 11, 33]);
        board[27] = createServer(27, 'C', [26, 8, 75, 45, 15, 115, 80, 11, 33]);
        board[28] = createTransport(28, 3000, 2000);
        board[29] = createServer(29, 'D', [28, 8, 75, 45, 15, 120, 85, 12, 36]);
        board[30] = named(new Cell(30, map.spaceTravel, 'SPACE_TRAVEL'), {});
        board[31] = createServer(31, 'D', [30, 9, 100, 60, 20, 125, 90, 13, 39]);
        board[32] = named(new PropertyCell(32, map.fixedTransport, 'TRANSPORT', 4500, 4000), {});   // 30번 칸과 짝 (섞기에도 고정)
        board[33] = createServer(33, 'D', [32, 9, 100, 60, 20, 140, 100, 15, 45]);
        board[34] = createServer(34, 'D', [32, 9, 100, 60, 20, 140, 100, 15, 45]);
        board[35] = new Cell(35, "와일드카드", 'WILDCARD');
        board[36] = createServer(36, 'E', [35, 10, 100, 60, 20, 150, 110, 17, 50]);
        board[37] = createServer(37, 'E', [35, 10, 100, 60, 20, 150, 110, 17, 50]);
        board[38] = new Cell(38, "끄투 발전 기금 수납처", 'FUND_PAY');
        board[39] = map.lastTourism
            ? named(new PropertyCell(39, map.lastTourism, 'TOURISM', 15000, 30000), {})
            : createTourism(39, 150, 300);
        return board;
    }

    /** 화면에 보이는 카드 이름 (wildcards.js). id는 맵과 관계없는 카드 ID ('hack', 'freePass' 등) */
    cardName(id) {
        return wildcardText(id, this.map, 'name');
    }

    /** 카드의 다른 글자 (wildcards.js) — 예: cardText('hack', 'guide')는 해킹 카드로 칸을 고를 때의 안내 */
    cardText(id, field) {
        return wildcardText(id, this.map, field);
    }

    /**
     * 카드 설명 (wildcards.js)의 {자리}를 채운다. 뒤에 ':조사'를 붙이면 받침에 맞는 조사도 붙임 ({15:을}, {amount:이})
     *   {39}: 원래 39번 칸 이름, {darae}·{amount} 등: 그 카드의 CARD_AMOUNTS 금액을 맵 단위로 ("2000핑" / "200점" / "20명성"),
     *   {money}: 돈 이름 (핑 / 점수 / 명성), {unit}: 숫자 뒤에 붙는 돈 단위 (핑 / 점 / 명성)
     */
    cardDesc(id) {
        const amounts = CARD_AMOUNTS[id] || {};
        const money = GAME_MAPS[this.map].money;
        return wildcardText(id, this.map, 'desc').replace(/\{(\w+)(?::([^}]+))?\}/g, (whole, key, particle) => {
            let word;
            if (/^\d+$/.test(key)) {
                const cell = this.board[this.getBoardPos(Number(key))];
                if (!cell) return whole;
                word = cell.name;
            } else if (Object.prototype.hasOwnProperty.call(amounts, key)) word = this.money(amounts[key]);
            else if (key === 'money') word = money.noun;
            else if (key === 'unit') word = money.name;
            else return whole;
            return particle ? withParticle(word, particle) : word;
        });
    }

    /** 카드·안내 문구에서 땅을 부르는 말 (프리서버 맵: 서버, 장문 맵: 장문, 끄투 게임모드 맵: 게임모드) */
    get unit() {
        return GAME_MAPS[this.map].unit;
    }

    /** 구매·분배에서 땅을 부르는 말 (프리서버 맵: 도메인, 장문 맵: 단어, 끄투 게임모드 맵: 모드) */
    get domain() {
        return GAME_MAPS[this.map].domain;
    }

    /** 그 칸을 살 때 부르는 말: 관광지·이동수단은 맵의 tourismDomain·transportDomain (끄투 게임모드 맵: 기술), 없거나 서버 칸이면 domain */
    domainOf(cell) {
        const map = GAME_MAPS[this.map];
        if (cell && cell.type === 'TOURISM' && map.tourismDomain) return map.tourismDomain;
        if (cell && cell.type === 'TRANSPORT' && map.transportDomain) return map.transportDomain;
        return map.domain;
    }

    /** 30번 칸(우주여행) 이름 (프리서버 맵: 끄투 서버 목록, 장문 맵: 끄투 헬퍼, 끄투 게임모드 맵: DNS, 키우기 맵: 서버 이전) */
    get spaceTravelName() {
        return GAME_MAPS[this.map].spaceTravel;
    }

    /** 돈 단위 이름 (프리서버 맵: 핑, 장문 맵: 점, 키우기 맵: 명성) */
    get moneyName() {
        return GAME_MAPS[this.map].money.name;
    }

    /** 핑 금액을 화면 글자로: money(15000) → "15000핑" / 장문 맵 "1500점". sep이면 천 단위 쉼표 */
    money(amount, sep) {
        return formatMoney(amount, this.map, sep);
    }

    /** 단위 없이 수만: 보드 칸 가격처럼 단위를 따로 꾸밀 때 */
    moneyNum(amount, sep) {
        const v = moneyValue(amount, this.map);
        return sep ? v.toLocaleString() : String(v);
    }

    /** 화면에 입력한 금액(맵 단위) → 핑. 소수는 버림 (예전 parseInt와 같음) */
    moneyFromInput(value) {
        return Math.trunc(Number(value) || 0) * GAME_MAPS[this.map].money.rate;
    }

    /**
     * 배율·반값으로 계산한 금액을 맵 단위로 반올림: 장문 맵은 10핑(1점) 단위라 점수에 소수가 생기지 않음.
     * 프리서버 맵은 그대로 (기존 계산과 같음)
     */
    roundMoney(amount) {
        const rate = GAME_MAPS[this.map].money.rate;
        return rate === 1 ? amount : Math.round(amount / rate) * rate;
    }

    getBoardPos(originalIndex) {
        return this.board.findIndex(c => c.index === originalIndex);
    }

    applyServerShuffle() {
        const rng = this.setupRandom;
        const shuffleAtPositions = (positions) => {
            const cells = positions.map(i => this.board[i]);
            rng.shuffle(cells);
            positions.forEach((pos, i) => this.board[pos] = cells[i]);
        };
        const serverPos = [], tourismPos = [], transportPos = [];
        this.board.forEach((cell, i) => {
            if (cell instanceof ServerCell) serverPos.push(i);
            else if (cell.type === 'TOURISM') tourismPos.push(i);
            else if (cell.type === 'TRANSPORT' && cell.index !== 32) transportPos.push(i); // 32번(달달소·끄투 헬퍼·Cloudflare)은 고정
        });
        shuffleAtPositions(serverPos);
        shuffleAtPositions(tourismPos);
        shuffleAtPositions(transportPos);

        // 기존 FUND_PAY(납부처)를 와일드카드로, 랜덤 와일드카드 2곳을 납부처로 교체
        const fundPayPos = this.getBoardPos(38);
        const fundPayOrigIdx = this.board[fundPayPos].index;
        this.board[fundPayPos] = new Cell(fundPayOrigIdx, "와일드카드", 'WILDCARD');

        const wildcardPositions = [];
        this.board.forEach((cell, i) => { if (cell.type === 'WILDCARD') wildcardPositions.push(i); });
        rng.shuffle(wildcardPositions);
        wildcardPositions.slice(0, 2).forEach(pos => {
            const origIdx = this.board[pos].index;
            this.board[pos] = new Cell(origIdx, "끄투 발전 기금 수납처", 'FUND_PAY');
        });
    }

    applySlightlyRandom() {
        const rng = this.setupRandom;
        const shuffleAtPositions = (positions) => {
            const cells = positions.map(i => this.board[i]);
            rng.shuffle(cells);
            positions.forEach((pos, i) => this.board[pos] = cells[i]);
        };
        [[1, 9], [11, 19], [21, 29], [31, 39]].forEach(([start, end]) => {
            for (let offset = start; offset <= end; offset += 3) {
                const chunk = [];
                for (let i = offset; i < offset + 3 && i <= end; i++) chunk.push(i);
                shuffleAtPositions(chunk);
            }
        });
        shuffleAtPositions([10, 20, 30]);
    }

    /**
     * 라인 독점 대상 묶음. 칸 번호가 아니라 "현재 보드 위치" 기준이라
     * 서버 셔플 후에도 화면에 보이는 한 변(1~9, 11~19, 21~29, 31~39)과 일치한다.
     * 마지막 묶음은 관광지·이동수단 전체.
     */
    getMonopolyGroups() {
        const groups = [[1, 9], [11, 19], [21, 29], [31, 39]].map(([s, e]) => {
            const cells = [];
            for (let i = s; i <= e; i++) if (this.board[i] instanceof PropertyCell) cells.push(this.board[i]);
            return cells;
        });
        groups.push(this.board.filter(c => c.type === 'TOURISM' || c.type === 'TRANSPORT'));
        return groups.filter(g => g.length > 0);
    }

    /** 소유권이 바뀐 직후 호출 — 독점이 완성되는 순간 바로 승리 처리 */
    checkAndDeclareMonopolyWin(player) {
        if (!this.rules.lineMonopoly || this.gameEnded || !player || player.isBankrupt) return false;
        const isTeam = this.gameMode === 'team' && player.teamId !== null;
        for (const cells of this.getMonopolyGroups()) {
            if (isTeam) {
                // 팀전: 같은 팀이 라인 전체를 소유하면 (혼자 다 가져도) 팀 승리
                if (cells.every(c => c.owner && c.owner.teamId === player.teamId)) {
                    const teamPlayers = this.players.filter(p => !p.isBankrupt && p.teamId === player.teamId);
                    this.declareTeamWinner(teamPlayers, player.teamId, '라인 독점');
                    return true;
                }
            } else if (cells.every(c => c.owner === player)) {
                this.declareWinner(player, '라인 독점');
                return true;
            }
        }
        return false;
    }

    /** 거지왕: 팀전이면 팀 단위 승리 */
    declareBeggarKing(player) {
        if (this.gameMode === 'team' && player.teamId !== null) {
            this.declareTeamWinner(this.players.filter(p => p.teamId === player.teamId), player.teamId, '거지왕');
        } else {
            this.declareWinner(player, '거지왕');
        }
    }

    /** 전원 파산: 승자 없음 */
    declareAllBankrupt() {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('fail');
        this.ui.log(`\n모든 플레이어가 파산했습니다. 게임이 종료됩니다.`);
        this.ui.hideControls();
        this.ui.showWinner('전원 파산', '#94A3B8', '모든 플레이어가 파산하여 승자 없이 게임이 종료되었습니다.');
        if (this.onGameEnd) this.onGameEnd(null, '전원 파산');
    }

    // ── 시간·턴 제한 ──
    // 시계는 사람마다 따로라 게임 결과에 바로 쓰지 않는다. P2P 구동기(peerGame.js)가 차례 선택
    // (주사위·턴 넘기기·분배)마다 그 선택을 한 사람의 시계로 잰 경과 시간을 서명된 선택에 담아 보내고,
    // 모두가 같은 순서로 reportClock → gameClock을 계산하므로 결과가 같다.

    /** 플레이어(자리)가 알린 경과 시간(초). 줄어드는 값은 무시 */
    reportClock(playerIndex, sec) {
        if (!(playerIndex >= 0 && playerIndex < this.clockReports.length)) return;
        if (!Number.isInteger(sec) || sec < 0) return;
        this.clockReports[playerIndex] = Math.max(this.clockReports[playerIndex], Math.min(sec, 1e7));
    }

    /**
     * 모두가 같은 값으로 보는 경과 시간(초): 살아 있는 플레이어가 알린 시간 중 두 번째로 큰 값.
     * 가장 큰 값을 빼므로 한 사람이 시계를 앞당겨 보내도 게임이 일찍 끝나지 않는다.
     * 차례의 첫 선택 때 재므로 바로 앞 사람이 턴을 넘긴 시각이 들어가 실제 시간과 거의 같다.
     */
    gameClock() {
        const t = this.players.filter(p => !p.isBankrupt).map(p => this.clockReports[p.id]).sort((a, b) => b - a);
        return t.length > 1 ? t[1] : (t[0] || 0);
    }

    /** 본 게임에서 흐른 시간(초, 분배 시간 제외) */
    playedSeconds() {
        return this.clockBase < 0 ? 0 : Math.max(0, this.gameClock() - this.clockBase);
    }

    /** 끝날 때 견주는 돈 이름에 조사: '핑이' / '점수가' / '명성이' */
    get moneySubject() {
        return josa(GAME_MAPS[this.map].money.noun, '이', '가');
    }

    /** 제한으로 끝날 때 이기는 쪽: '핑이 가장 많은 사람이' (팀전은 '팀이', 거지왕 룰은 '가장 적은') */
    get limitWinnerText() {
        return `${this.moneySubject} ${this.rules.beggarKing ? '가장 적은' : '가장 많은'} ${this.gameMode === 'team' ? '팀이' : '사람이'}`;
    }

    /**
     * 차례마다 첫 선택(주사위 굴리기·채널 건설) 뒤에 한 번 (peerGame.js _drive).
     * 첫 차례에서 본 게임 시작 시각을 정하고, 제한 시간이 지났으면 지금 플레이어부터 마지막 한 바퀴를 시작한다.
     */
    checkTimeLimit() {
        if (!this.turnFresh || this.gameEnded) return;
        this.turnFresh = false;
        if (this.clockBase < 0) this.clockBase = this.gameClock();
        if (!this.timeLimit || this.finalLapFrom >= 0 || this.playedSeconds() < this.timeLimit) return;
        this.finalLapFrom = this.currentPlayerIndex;
        const p = this.players[this.currentPlayerIndex];
        this.ui.playSFX('specialcard');
        this.ui.log(`[시간 제한] ${this.timeLimit / 60}분이 지났습니다! ${p.name}님부터 마지막 한 바퀴를 돌고, ${this.limitWinnerText} 승리합니다.`);
        this.ui.updateStatus();
    }

    /**
     * 시간·턴 제한으로 끝: 남은 플레이어(팀전은 팀원 합계) 중 가진 돈이 가장 많은 쪽이 승리.
     * 거지왕 룰이면 거꾸로 가장 적은 쪽. 돈이 같으면 땅·채널 값을 더한 총자산으로 가리고, 그것도 같으면 공동 승리.
     * @param {'time'|'turn'} kind
     */
    declareLimitWinner(kind) {
        if (this.gameEnded) return;
        this.gameEnded = true;
        const reason = kind === 'time' ? '시간 종료' : '턴 종료';
        const beggar = !!this.rules.beggarKing;
        const worth = p => p.money + p.properties.reduce((s, c) => s + c.getTotalValue(), 0);
        const alive = this.players.filter(p => !p.isBankrupt);
        let sides;
        if (this.gameMode === 'team') {
            const byTeam = new Map();
            alive.forEach(p => { if (!byTeam.has(p.teamId)) byTeam.set(p.teamId, []); byTeam.get(p.teamId).push(p); });
            sides = [...byTeam.entries()].map(([teamId, ps]) => ({
                players: ps, color: GAME_COLORS[teamId % GAME_COLORS.length],
                money: ps.reduce((s, p) => s + p.money, 0), worth: ps.reduce((s, p) => s + worth(p), 0)
            }));
        } else {
            sides = alive.map(p => ({ players: [p], color: GAME_COLORS[p.id % GAME_COLORS.length], money: p.money, worth: worth(p) }));
        }
        const order = beggar ? 1 : -1;   // 보통은 많은 순, 거지왕은 적은 순
        sides.sort((a, b) => order * ((a.money - b.money) || (a.worth - b.worth)));
        const top = sides.filter(s => s.money === sides[0].money && s.worth === sides[0].worth);
        const sideName = s => s.players.map(p => p.name).join(' & ');
        const winnerName = top.map(sideName).join(', ');

        this.ui.stopBGM();
        this.ui.playSFX('winner');
        const most = beggar ? '가장 적은' : '가장 많은';
        this.ui.log(`\n게임 종료! [${reason}] ${this.moneySubject} ${most} ${winnerName}님이 ${top.length > 1 ? '공동 ' : ''}승리했습니다!`);
        let rank = 0;
        const ranks = sides.map((s, i) => {
            if (i === 0 || s.money !== sides[i - 1].money || s.worth !== sides[i - 1].worth) rank = i + 1;
            return { rank, name: sideName(s), money: this.money(s.money, true), color: s.color };
        });
        this.ui.log(`최종 순위: ${ranks.map(r => `${r.rank}위 ${r.name} ${r.money}`).join(' · ')}`);
        this.ui.hideControls();
        const what = kind === 'time' ? '제한 시간이 지나 마지막 바퀴까지 돌았어요.' : `모두 ${this.turnLimit}턴씩 차례를 돌았어요.`;
        this.ui.showWinner(winnerName, top[0].color, null, {
            title: top.length > 1 ? `${winnerName} 공동 승리!` : null,
            sub: `${what} ${this.limitWinnerText} 승리해요.`,
            ranks
        });
        if (this.onGameEnd) this.onGameEnd(top[0].players[0], reason);
    }

    declareWinner(player, reason = '') {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('winner');
        const reasonText = reason ? ` [${reason}]` : '';
        this.ui.log(`\n게임 종료! ${player.name}님이 승리했습니다!${reasonText}`);
        this.ui.hideControls();
        this.ui.showWinner(player.name, GAME_COLORS[player.id % GAME_COLORS.length]);
        
        if (this.onGameEnd) {
            this.onGameEnd(player, reason);
        }
    }

    async start() {
        this.ui.updateBoard();
        this.ui.updateTokens();
        this.ui.updateStatus();

        if (this.rule === 'draft') {
            this.ui.playBGM('bgm');
            // 분배 대상은 서버 칸만 (관광지·이동수단 같은 특수 칸은 제외).
            // 사람마다 쓸 수 있는 턴은 (서버 수 / 인원, 올림) + 2 — 패스도 1턴으로 센다.
            // 턴이 모두 소진되거나 서버가 다 분배되면 끝나며, 남은 칸은 주인 없는 공공재로 남는다.
            const serverCount = this.board.filter(c => c instanceof ServerCell).length;
            this.draftMaxTurns = Math.ceil(serverCount / this.players.length) + 2;
            this.draftTurnsUsed = this.players.map(() => 0);
            await this.ui.log(`${this.domain} 분배 룰 시작: ${this.unit} 칸을 하나씩 가져가세요. (특수 칸 제외, 각자 최대 ${this.draftMaxTurns}턴 / 패스도 1턴)`);
            this.draftQueue = this.players.map((_, i) => i);
            this.draftIndex = 0;
            this.draftDirection = 1;
            this.processDraftTurn();
        } else {
            this.ui.playBGM('bgm');
            await this.ui.log(`게임이 시작되었습니다. ${this.players[0].name}의 턴입니다.`);
            this.logLimits();
            this.ui.playVoice('dice');
            this.ui.enableRollDice();
        }
    }

    /** 본 게임을 시작할 때 시간·턴 제한 안내 (분배 시간은 제한 시간에 들지 않음) */
    logLimits() {
        const parts = [];
        if (this.timeLimit) parts.push(`시간 제한 ${this.timeLimit / 60}분: 시간이 다 되면 다음 차례인 사람부터 마지막 한 바퀴를 돌고 끝납니다.`);
        if (this.turnLimit) parts.push(`턴 제한 ${this.turnLimit}턴: 모두 ${this.turnLimit}턴씩 차례를 돌면 끝납니다.`);
        if (!parts.length) return;
        this.ui.log(`[제한] ${parts.join(' ')} 끝날 때 ${this.limitWinnerText} 승리합니다.`);
    }

    async processDraftTurn() {
        const hasFree = this.board.some(c => c instanceof ServerCell && !c.owner);
        const turnsLeft = (idx) => this.draftMaxTurns - this.draftTurnsUsed[idx];

        // 턴을 다 쓴 사람은 건너뛴다 (스네이크 순서를 한 바퀴 이상 훑어도 없으면 분배 종료)
        let guard = this.draftQueue.length * 2 + 2;
        while (hasFree && turnsLeft(this.draftQueue[this.draftIndex]) <= 0 && guard-- > 0) {
            this.stepDraftIndex();
        }

        if (!hasFree || turnsLeft(this.draftQueue[this.draftIndex]) <= 0) {
            const leftover = this.board.filter(c => c instanceof ServerCell && !c.owner).length;
            await this.ui.log(leftover > 0
                ? `분배가 끝났습니다. 남은 ${this.unit} ${leftover}곳은 공공재(주인 없는 땅)로 남습니다. 본 게임을 시작합니다.`
                : `모든 ${josa(this.unit, '이', '가')} 분배되었습니다. 본 게임을 시작합니다.`);
            this.currentPlayerIndex = 0;
            this.ui.updateStatus();
            this.logLimits();
            this.ui.playVoice('dice');
            this.ui.enableRollDice();
            return;
        }

        this.currentPlayerIndex = this.draftQueue[this.draftIndex];
        const p = this.players[this.currentPlayerIndex];
        this.ui.updateStatus();
        await this.ui.log(`${p.name}의 분배 턴입니다. (남은 턴 ${turnsLeft(this.currentPlayerIndex)}) 가져갈 ${josa(this.unit, '을', '를')} 클릭하거나 패스하세요.`);

        this.ui.enableDraftMode(async (cellIdx) => {
            this.draftTurnsUsed[this.currentPlayerIndex]++;   // 선택·패스 모두 1턴 소모
            if (cellIdx === 'skip' || typeof cellIdx !== 'number') {
                this.nextDraftTurn();
                return;
            }
            const safeIdx = Math.floor(cellIdx);
            if (safeIdx < 0 || safeIdx >= 40) { this.nextDraftTurn(); return; }
            const cell = this.board[safeIdx];
            if (cell instanceof ServerCell && !cell.owner) {
                // 도메인 분배 모드에서는 무료로 제공
                cell.owner = p;
                cell.tollMultiplier = 1.0;
                p.properties.push(cell);
                await this.ui.log(`${p.name}님이 '${cell.name}' ${josa(this.domain, '을', '를')} 선택했습니다.`);
                this.ui.updateBoard();
                this.ui.updateStatus();
                if (!this.checkAndDeclareMonopolyWin(p)) this.nextDraftTurn();
            } else {
                this.nextDraftTurn();
            }
        });
    }

    /** 스네이크 순서로 한 칸 이동 (양 끝 사람은 연속 2번) */
    stepDraftIndex() {
        this.draftIndex += this.draftDirection;
        if (this.draftIndex >= this.draftQueue.length) {
            this.draftIndex = this.draftQueue.length - 1;
            this.draftDirection = -1;
        } else if (this.draftIndex < 0) {
            this.draftIndex = 0;
            this.draftDirection = 1;
        }
    }

    nextDraftTurn() {
        this.stepDraftIndex();
        this.processDraftTurn();
    }

    async skipDraft() {
        if (this.isProcessingDice) return;
        this.isProcessingDice = true;
        try {
            await this.ui.log(`${this.players[this.currentPlayerIndex].name}님이 선택을 패스했습니다.`);
            this.draftTurnsUsed[this.currentPlayerIndex]++;
            this.nextDraftTurn();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async handleDiceRoll() {
        if (this.isProcessingDice || this.awaitingEndTurn || this.gameEnded) return;
        this.isProcessingDice = true;
        try {
            await this._handleDiceRollInner();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async _handleDiceRollInner() {
        const p = this.players[this.currentPlayerIndex];

        if (p.inJail) {
            if (p.inventory.molcomMaster > 0) {
                const use = await this.ui.confirm(`'${this.cardName('molcom')}' 아이템을 사용하여 탈출하시겠습니까?`);
                if (use) {
                    await this.ui.log(`[아이템] ${p.name}님이 ${josaQ(this.cardName('molcom'), '으로', '로')} 컴퓨터 금지에서 즉시 탈출합니다!`);
                    p.inventory.molcomMaster--;
                    p.inJail = false;
                    p.jailTurns = 0;
                }
            }
            if (p.inJail) {
                const rng = await this.nextRandom('dice');
                const d1 = rng.dice();
                const d2 = rng.dice();
                await this.ui.showDiceAnimation(d1, d2);

                await this.ui.log(`[컴퓨터 금지] 주사위: ${d1}, ${d2}`);
                if (d1 === d2) {
                    await this.ui.log(`더블! 탈출합니다.`);
                    p.inJail = false;
                    p.jailTurns = 0;
                    await this.movePlayer(p, d1 + d2);
                    this.checkEndTurn(false);
                } else {
                    p.jailTurns++;
                    if (p.jailTurns >= 3) {
                        await this.ui.log(`3턴 경과. 다음 턴부터 정상 이동합니다.`);
                        p.inJail = false;
                        p.jailTurns = 0;
                    } else {
                        await this.ui.log(`탈출 실패. (남은 턴: ${3 - p.jailTurns})`);
                    }
                    this.checkEndTurn(false);
                }
                return;
            }
        }

        if (p.isSpaceTraveling) {
            await this.ui.log(`가고 싶은 칸을 클릭하세요.`);
            const handleSpaceSelection = async (targetIdx) => {
                p.isSpaceTraveling = false;
                // null = 타임아웃: 이동 없이 턴 종료
                if (targetIdx === null) {
                    await this.ui.log(`[우주여행] 시간 초과. 이동 없이 턴을 종료합니다.`);
                    if (!this.gameEnded) {
                        if (p.isBankrupt) this.nextTurn();
                        else this.checkEndTurn(false);
                    }
                    return;
                }
                const safeIdx = Math.floor(Number(targetIdx));
                const targetCell = this.board[safeIdx];
                if (!Number.isFinite(safeIdx) || safeIdx < 0 || safeIdx >= 40
                    || !targetCell || targetCell.type === 'JAIL' || targetCell.type === 'SPACE_TRAVEL') {
                    if (!this.gameEnded) {
                        if (p.isBankrupt) this.nextTurn();
                        else this.checkEndTurn(false);
                    }
                    return;
                }
                await this.movePlayerTo(p, safeIdx, false);
                this.checkEndTurn(false);
            };
            // await를 추가해야 isProcessingDice가 우주여행 선택 완료 전에 해제되지 않음
            await this.ui.enableSpaceTravelSelection(handleSpaceSelection);
            return;
        }

        const rng = await this.nextRandom('dice');
        const dice1 = rng.dice();
        const dice2 = rng.dice();
        const isDouble = (dice1 === dice2);

        await this.ui.showDiceAnimation(dice1, dice2);

        const sum = dice1 + dice2;

        await this.ui.log(`주사위 굴림: ${dice1}, ${dice2} (합: ${sum})${isDouble ? ' [더블!]' : ''}`);

        let moveSteps = sum;
        if (p.transportOwnerBonus) {
            p.transportOwnerBonus = false;
            const diff = Math.abs(dice1 - dice2);
            const bodyHtml = `
                <div style="text-align:center; padding: 4px 0 10px;">
                    <div style="font-size:22px; margin-bottom:6px;">${dice1} &nbsp;+&nbsp; ${dice2}</div>
                    <div style="font-size:14px; color:#333;">
                        합: <strong style="color:#111;">+${sum}칸</strong>
                        ${diff > 0 ? `&nbsp;&nbsp;|&nbsp;&nbsp; 차: <strong style="color:#111;">${diff}칸</strong>` : '&nbsp;&nbsp;(더블 — 차 없음)'}
                    </div>
                    <div style="font-size:12px; color:#777; margin-top:8px;">앞(+) 또는 뒤(−) 방향과 칸수를 선택하세요.</div>
                </div>
            `;
            const buttons = [
                { text: `▲ 앞으로 +${sum}칸 (합)`, primary: true, value: `f${sum}` },
                { text: `▼ 뒤로  −${sum}칸 (합)`, primary: false, value: `b${sum}` },
            ];
            if (diff > 0) {
                buttons.push({ text: `▲ 앞으로 +${diff}칸 (차)`, primary: false, value: `f${diff}` });
                buttons.push({ text: `▼ 뒤로  −${diff}칸 (차)`, primary: false, value: `b${diff}` });
            }
            const choice = await this.ui.showModal("이동수단 보너스", bodyHtml, buttons);
            const isBackward = choice.startsWith('b');
            moveSteps = parseInt(choice.slice(1)) * (isBackward ? -1 : 1);
            await this.ui.log(`[이동수단 보너스] ${isBackward ? '뒤로' : '앞으로'} ${Math.abs(moveSteps)}칸 이동!`);
        }

        await this.movePlayer(p, moveSteps);

        this.checkEndTurn(isDouble && !p.inJail && !p.isBankrupt && !p.isSpaceTraveling);
    }

    async movePlayer(player, steps, animDelay = 200) {
        const startPos = player.position;
        const dir = steps > 0 ? 1 : -1;
        const absSteps = Math.abs(steps);
        
        // 이동 애니메이션 시작 알림 (연출은 UI 담당)
        this.ui.showMove({
            playerIndex: player.id,
            startPos: startPos,
            steps: steps,
            isTeleport: false
        });

        let currentPos = startPos;
        for (let i = 1; i <= absSteps; i++) {
            currentPos = (currentPos + dir + 40) % 40;
            player.position = currentPos;
            
            // 주사위 굴림 등으로 인한 이동 중 출발지 통과 처리
            if (currentPos === 0 && dir > 0) {
                await this.ui.log(`${player.name}님이 출발지를 지나가며 출석 보상 ${this.money(5000)}을 받습니다.`);
                player.receive(5000, this);
                await this.applySurchargeOnPassStart(player);
            }
            
            // 애니메이션 속도에 맞춘 연출 대기 — 결과에는 영향 없음 (리플레이/테스트에서는 0초)
            await this.ui.wait(animDelay);
        }
        
        // 최종 상태 동기화
        this.ui.updateTokens();
        this.ui.updateStatus();
        
        // 실제 도착지 로직 처리를 위해 movePlayerTo 호출 (isTeleport=false로 애니메이션 중복 방지)
        await this.movePlayerTo(player, currentPos, false, false);
    }

    async movePlayerTo(player, position, checkStart = false, isTeleport = true, isPassing = false, isForward = true) {
        if (isTeleport) {
            const startPos = player.position;
            const stepsCount = isForward
                ? (position - startPos + 40) % 40
                : (startPos - position + 40) % 40;
            const dir = isForward ? 1 : -1;

            // 텔레포트(고속 이동) 애니메이션 알림 (연출은 UI 담당)
            this.ui.showMove({
                playerIndex: player.id,
                startPos: startPos,
                targetPos: position,
                isTeleport: true,
                isForward: isForward
            });

            let currentPos = startPos;
            for (let i = 0; i < stepsCount; i++) {
                currentPos = (currentPos + dir + 40) % 40;
                player.position = currentPos;
                
                if (checkStart && isForward && currentPos === 0) {
                    await this.ui.log(`${player.name}님이 출발지를 지나가며 출석 보상 ${this.money(5000)}을 받습니다.`);
                    player.receive(5000, this);
                    await this.applySurchargeOnPassStart(player);
                }
                
                // 텔레포트 애니메이션 속도 (0.1초) — 연출 대기
                await this.ui.wait(100);
            }
            
            player.position = position;
            this.ui.updateTokens();
            this.ui.updateStatus();
        }
        this.ui.updateStatus();

        const cell = this.board[position];
        if (!cell) {
            console.error(`Invalid board position: ${position}`);
            return;
        }
        await this.ui.log(`${player.name}님이 '${cell.name}'에 도착했습니다.`);
        if (!cell.noVoice) {   // 장문 맵 칸 이름은 음성 파일이 없음
            const voiceKey = cell.name.replace(/[^가-힣a-zA-Z0-9]/g, '');
            this.ui.playVoiceSequence([`servers/${voiceKey}`]);
        }
        await this.handleLanding(player, cell, isPassing);
    }

    async handleLanding(player, cell, isPassing = false) {
        if (cell instanceof PropertyCell) {
            if (cell.owner && cell.owner !== player) {
                // 팀전 모드: 같은 팀 땅이면 통행료 면제
                if (this.gameMode === 'team' &&
                    cell.owner.teamId !== null &&
                    cell.owner.teamId === player.teamId) {
                    await this.ui.log(`[팀전] ${player.name}님이 팀원 ${cell.owner.name}님의 땅에 도착했습니다. 통행료 면제!`);
                    if (cell instanceof ServerCell && cell.powerOutage) {
                        cell.powerOutage = false;
                        this.ui.updateBoard();
                    }
                    return;
                }

                // 정전 효과: 통행료 면제 (buyout은 가능하게 처리하기 위해 여기서 return하지 않고 toll=0으로 설정)
                let isPowerOutage = false;
                if (cell instanceof ServerCell && cell.powerOutage) {
                    isPowerOutage = true;
                }

                // 상대방 땅
                let toll = cell.baseToll;
                let surchargeNote = '';
                if (isPowerOutage) {
                    toll = 0;
                } else if (cell instanceof ServerCell) {
                    toll = cell.calculateToll();
                } else {
                    const multiplier = cell.tollMultiplier || 1.0;
                    toll = Math.round(toll * multiplier);
                    if (multiplier > 1.0) surchargeNote = ` (${multiplier.toFixed(1)}배 할증)`;
                }
                toll = this.roundMoney(toll);   // 장문 맵: 1점 단위 (뒤의 2배들은 단위를 유지함)
                if (this.globalDoubleToll > 0) {
                    const multiplier = Math.pow(2, this.globalDoubleToll);
                    toll *= multiplier;
                    await this.ui.log(`[${this.cardName('doubleDown')}] 통행료가 ${multiplier}배로 부과됩니다!`);
                    this.globalDoubleToll = 0;
                    this.ui.updateStatus();
                }
                if (this.hotTimeTurns > 0) {
                    toll *= 2;
                    await this.ui.log(`[${this.cardName('hotTime')}] 통행료 2배 적용! (남은 ${this.hotTimeTurns}턴)`);
                }

                this.ui.playVoice('payfee');
                if (isPowerOutage) {
                    await this.ui.log(`[${this.cardName('outage')}] '${cell.name}'의 통행료는 ${this.money(0)}입니다.`);
                } else {
                    await this.ui.log(`${player.name}님이 ${cell.owner.name}님에게 통행료 ${this.money(toll)}을 지불해야 합니다.${surchargeNote}`);
                }

                const nominalToll = cell instanceof ServerCell
                    ? (() => {
                        let t = cell.baseToll;
                        if (cell.channels.potato === 1) t += cell.tolls.potato1;
                        else if (cell.channels.potato === 2) t += cell.tolls.potato2;
                        t += cell.tolls.naengi * cell.channels.naengi;
                        t += cell.tolls.darae * cell.channels.darae;
                        return t;
                    })()
                    : cell.baseToll;
                const buyoutCost = this.roundMoney(Math.round(nominalToll * (cell.tollMultiplier + 1.5)));
                const canAffordBuyout = player.money >= buyoutCost;
                const action = await this.ui.promptTollOrBuyout(player, cell, toll, buyoutCost, this.rules.landBuyout && canAffordBuyout);

                if (action === 'buyout' && this.rules.landBuyout && player.money >= buyoutCost) {
                    const previousOwner = cell.owner;
                    player.money -= buyoutCost;
                    this.ui.animateMoney(player, buyoutCost, 'minus');
                    previousOwner.receive(buyoutCost, this);
                    previousOwner.properties = previousOwner.properties.filter(p => p !== cell);
                    cell.owner = player;
                    cell.tollMultiplier = 1.0;
                    // 인수해도 정전 상태는 유지 (사용자 요청)
                    player.properties.push(cell);
                    this.ui.playSFX('purchase');
                    this.ui.playVoice('purchasecomplete');
                    await this.ui.log(`${player.name}님이 '${cell.name}'을(를) ${this.money(buyoutCost)}에 인수했습니다!`);
                    this.ui.updateBoard();
                    this.ui.updateStatus();
                    if (this.checkAndDeclareMonopolyWin(player)) return;
                } else {
                    const tollOwner = cell.owner;
                    const paid = await player.pay(toll, this, true);
                    // 파산해서 남은 잔액만 낸 경우에도 채권자가 받는다 (돈이 사라지지 않게)
                    if (paid > 0) tollOwner.receive(paid, this);
                    // 통행료 지불(0원 포함) 시 정전 해제
                    if (isPowerOutage) {
                        await this.ui.log(`[해제] '${cell.name}'의 '${this.cardName('outage')}' 효과가 풀렸습니다.`);
                        cell.powerOutage = false;
                        this.ui.updateBoard();
                    }
                }

            } else if (!cell.owner || cell.owner === player) {
                // 정전 효과 해제: 주인이 자기 서버에 도착해도 해제
                if (cell instanceof ServerCell && cell.powerOutage) {
                    await this.ui.log(`[해제] '${cell.name}'의 '${this.cardName('outage')}' 효과가 풀렸습니다!`);
                    cell.powerOutage = false;
                    this.ui.updateBoard();
                }

                if (isPassing && !cell.owner) {
                    await this.ui.log(`주인이 없어 통행료 없이 지나갑니다.`);
                    return;
                }

                // 빈 땅 또는 내 땅 (채널 구매 모달 띄우기)
                const isOwned = cell.owner === player;
                const canBuyChannels = cell instanceof ServerCell;

                if (!isOwned && player.money < cell.price) {
                    await this.ui.log(`자본이 부족하여 ${this.domainOf(cell)} 구매를 건너뜁니다.`);
                    return;
                }

                if (isOwned && cell instanceof ServerCell && cell.isFull()) {
                    await this.ui.log(`이 ${josa(this.unit, '은', '는')} 이미 모든 채널이 설치되어 있습니다.`);
                    return;
                }

                if (canBuyChannels || (!isOwned && cell.price > 0)) {
                    const result = await this.ui.promptPurchase(player, cell, isOwned);
                    if (result.buy) {
                        if (!isOwned) {
                            this.ui.playSFX('purchase');
                            this.ui.playVoice('purchasecomplete');
                            player.money -= cell.price;
                            this.ui.animateMoney(player, cell.price, 'minus');
                            cell.owner = player;
                            cell.tollMultiplier = 1.0;
                            player.properties.push(cell);
                            await this.ui.log(`'${cell.name}' ${this.domainOf(cell)} 구매 완료.`);
                            this.ui.updateBoard();
                            this.ui.updateStatus();
                            // 독점은 도메인을 사는 순간 완성되므로 채널 설치 결과와 상관없이 바로 판정
                            if (this.checkAndDeclareMonopolyWin(player)) return;
                        }
                        if (canBuyChannels) {
                            // 음수·소수 입력 방지 (클라이언트 우회 익스플로잇 차단)
                            const addDarae = Math.max(0, Math.floor(result.darae || 0));
                            const addNaengi = Math.max(0, Math.floor(result.naengi || 0));
                            const addPotato = Math.max(0, Math.floor(result.potato || 0));
                            let totalCost = addDarae * cell.prices.darae + addNaengi * cell.prices.naengi + addPotato * cell.prices.potato;
                            if (totalCost > 0) {
                                const newDarae = cell.channels.darae + addDarae;
                                const newNaengi = cell.channels.naengi + addNaengi;
                                const newPotato = cell.channels.potato + addPotato;
                                if (newDarae > 3 || newNaengi > 3 || newPotato > 2 || newDarae + newNaengi + newPotato > 8) {
                                    await this.ui.log("채널 개수 한계를 초과했습니다.");
                                    return;
                                }
                                // 서버에서 직접 잔액 검증 (클라이언트 우회 방지)
                                if (totalCost > player.money) {
                                    await this.ui.log(`[구매 오류] 채널 설치 잔액 부족 (필요: ${this.money(totalCost)}, 보유: ${this.money(player.money)})`);
                                    return;
                                }
                                this.ui.playSFX('purchase');
                                this.ui.playVoice('installcomplete');
                                player.money -= totalCost;
                                this.ui.animateMoney(player, totalCost, 'minus');
                                cell.channels.darae = newDarae;
                                cell.channels.naengi = newNaengi;
                                cell.channels.potato = newPotato;
                                await this.ui.log(`   + 채널 설치 완료 (${this.money(totalCost)} 소모)`);
                            }
                        }
                        this.ui.updateBoard();
                        this.ui.updateStatus();
                        if (this.checkAndDeclareMonopolyWin(player)) return;
                    }
                }
                if (cell.owner === player && cell.type === 'TRANSPORT') {
                    player.transportOwnerBonus = true;
                    await this.ui.log(`[이동수단] '${cell.name}'의 주인입니다! 다음 턴에 주사위 합 또는 차만큼 앞뒤로 이동할 수 있습니다.`);
                }
            }
        } else {
            switch (cell.type) {
                case 'WILDCARD':
                    if (player.skipNextWildcard) {
                        player.skipNextWildcard = false;
                        await this.ui.log(`와일드카드 효과로 카드를 다시 뽑지 않습니다.`);
                    } else {
                        this.ui.playVoice('wildcard');
                        await this.deck.draw(this, player);
                    }
                    break;
                case 'JAIL':
                    this.ui.playSFX('fail');
                    await this.ui.wait(1000);
                    this.ui.playVoice('computerblocked');
                    await this.ui.log(`컴퓨터 금지 구역에 갇혔습니다!`);
                    player.inJail = true;
                    player.jailTurns = 0;
                    break;
                case 'SPACE_TRAVEL': {
                    const spaceTargetCell = this.board[this.getBoardPos(32)];
                    const spaceOwnerIsTeammate = this.gameMode === 'team' &&
                        spaceTargetCell.owner &&
                        spaceTargetCell.owner !== player &&
                        spaceTargetCell.owner.teamId === player.teamId;
                    if (spaceTargetCell.owner && spaceTargetCell.owner !== player && !spaceOwnerIsTeammate) {
                        await this.ui.log(`${cell.name}! ${spaceTargetCell.name} 소유자 ${spaceTargetCell.owner.name}님에게 ${this.money(2000)}을 지불합니다.`);
                        const spaceOwner = spaceTargetCell.owner;
                        const spacePaid = await player.pay(2000, this, false);
                        if (spacePaid > 0) spaceOwner.receive(spacePaid, this);
                    } else {
                        await this.ui.log(`${cell.name} 칸! 이용료 없음.`);
                    }

                    if (!player.isBankrupt) {
                        player.isSpaceTraveling = true;
                        await this.ui.log(`다음 턴에 원하는 칸으로 이동할 수 있습니다!`);
                    }
                    break;
                }
                case 'FUND_RECV':
                    if (this.fundAmount > 0) {
                        this.ui.playVoice('gigum_get');
                        await this.ui.log(`모인 끄투 발전기금 ${this.money(this.fundAmount)}을 받습니다!`);
                        player.receive(this.fundAmount, this);
                        this.fundAmount = 0;
                        this.ui.updateBoard();
                    }
                    break;
                case 'FUND_PAY': {
                    this.ui.playVoice('gigum_pay');
                    await this.ui.log(`끄투 발전기금에 ${this.money(this.fundTax)}을 기부합니다.`);
                    const actualPaid = await player.pay(this.fundTax, this, false);
                    this.fundAmount += actualPaid;
                    this.fundTax += 2000;
                    this.ui.updateBoard();
                    break;
                }
            }
        }
    }
    async openBuildManager() {
        if (this.isProcessingDice || this.gameEnded) return;
        this.isProcessingDice = true;
        try {
            await this._openBuildManagerInner();
        } finally {
            this.isProcessingDice = false;
        }
    }

    async _openBuildManagerInner() {
        const p = this.players[this.currentPlayerIndex];
        const servers = p.properties.filter(prop =>
            prop instanceof ServerCell && !prop.isFull()
        );
        if (servers.length === 0) {
            await this.ui.alert(`건설할 수 있는 ${josa(this.unit, '이', '가')} 없습니다.`);
            return;
        }

        const decision = await this.ui.promptSelectServerToBuild(p, servers);
        if (decision !== 'cancel') {
            const cell = servers[decision];
            const result = await this.ui.promptPurchase(p, cell, true);
            if (result.buy) {
                // 음수·소수 입력 방지 (클라이언트 우회 익스플로잇 차단)
                const addDarae = Math.max(0, Math.floor(result.darae || 0));
                const addNaengi = Math.max(0, Math.floor(result.naengi || 0));
                const addPotato = Math.max(0, Math.floor(result.potato || 0));
                let totalCost = addDarae * cell.prices.darae + addNaengi * cell.prices.naengi + addPotato * cell.prices.potato;
                if (totalCost > p.money) {
                    await this.ui.alert("잔액이 부족합니다.");
                    return;
                }
                if (totalCost > 0) {
                    const newDarae = cell.channels.darae + addDarae;
                    const newNaengi = cell.channels.naengi + addNaengi;
                    const newPotato = cell.channels.potato + addPotato;
                    if (newDarae > 3 || newNaengi > 3 || newPotato > 2 || newDarae + newNaengi + newPotato > 8) {
                        await this.ui.alert("채널 개수 한계를 초과했습니다.");
                        return;
                    }
                    p.money -= totalCost;
                    this.ui.animateMoney(p, totalCost, 'minus');
                    cell.channels.darae = newDarae;
                    cell.channels.naengi = newNaengi;
                    cell.channels.potato = newPotato;
                    await this.ui.log(`'${cell.name}'에 채널 설치 완료 (${this.money(totalCost)} 소모)`);
                    this.ui.updateBoard();
                    this.ui.updateStatus();
                }
            }
        }
    }

    async applySurchargeOnPassStart(player) {
        // 32번 이동수단 칸는 할증 제외
        const affected = player.properties.filter(p =>
            p.type === 'TOURISM' || (p.type === 'TRANSPORT' && p.index !== 32)
        );
        if (affected.length === 0) return;
        affected.forEach(p => {
            p.tollMultiplier = Math.round((p.tollMultiplier + 0.1) * 10) / 10;
        });
        const maxMult = Math.max(...affected.map(p => p.tollMultiplier));
        await this.ui.log(`[출발 통과] ${player.name}님의 관광지·이동수단 통행료에 +10% 할증! (현재 최대 ${maxMult.toFixed(1)}배)`);
        this.ui.updateBoard();
        this.ui.updateStatus();
    }

    // 턴 진행 없이 생존 조건만 확인. 비현재 플레이어 접속 끊김 시 사용.
    checkSurvivalWin() {
        if (this.gameEnded) return false;
        const alivePlayers = this.players.filter(p => !p.isBankrupt);

        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return true;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return true;
            }
        } else if (alivePlayers.length === 1) {
            this.declareWinner(alivePlayers[0]);
            return true;
        }

        return false;
    }

    checkEndTurn(hasDouble) {
        if (this.gameEnded) return;
        const alivePlayers = this.players.filter(p => !p.isBankrupt);

        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return;
            }
        } else {
            if (alivePlayers.length === 1) {
                this.declareWinner(alivePlayers[0]);
                return;
            }
        }

        const currentPlayer = this.players[this.currentPlayerIndex];
        if (currentPlayer && currentPlayer.isBankrupt) {
            this.nextTurn();
            return;
        }

        if (hasDouble) {
            this.awaitingEndTurn = false;
            this.ui.log(`더블! 한 번 더 주사위를 굴립니다.`);
            this.ui.enableRollDice();
        } else {
            this.awaitingEndTurn = true;
            this.ui.enableEndTurn();
        }
    }

    declareTeamWinner(teamPlayers, teamId, reason = '팀 승리') {
        if (this.gameEnded) return;
        this.gameEnded = true;
        this.ui.stopBGM();
        this.ui.playSFX('winner');
        const teamName = teamPlayers.map(p => p.name).join(' & ');
        const teamColor = GAME_COLORS[teamId % GAME_COLORS.length];
        const reasonText = reason && reason !== '팀 승리' ? ` [${reason}]` : '';
        this.ui.log(`\n게임 종료! 팀 [${teamName}]이 승리했습니다!${reasonText}`);
        this.ui.hideControls();
        this.ui.showWinner(teamName, teamColor);
        if (this.onGameEnd) {
            this.onGameEnd(teamPlayers[0], reason);
        }
    }

    nextTurn() {
        this.awaitingEndTurn = false;

        // 더블 모드: 현재 팀의 activeDoubleIndex 토글
        if (this.gameMode === 'double') {
            const currentPlayer = this.players[this.currentPlayerIndex];
            if (currentPlayer && !currentPlayer.isBankrupt && currentPlayer.socketIds) {
                const next = 1 - currentPlayer.activeDoubleIndex;
                // 다음 멤버가 연결 끊긴 상태면 그대로 유지
                if (currentPlayer.socketIds[next] !== null) {
                    currentPlayer.activeDoubleIndex = next;
                }
            }
        }

        // 살아있는 플레이어/팀 확인 및 승리 조건 체크
        const alivePlayers = this.players.filter(p => !p.isBankrupt);
        if (alivePlayers.length === 0) {
            this.declareAllBankrupt();
            return;
        }

        if (this.gameMode === 'team') {
            const aliveTeamIds = new Set(alivePlayers.map(p => p.teamId));
            if (aliveTeamIds.size === 1) {
                const winnerTeamId = [...aliveTeamIds][0];
                const teamPlayers = alivePlayers.filter(p => p.teamId === winnerTeamId);
                this.declareTeamWinner(teamPlayers, winnerTeamId);
                return;
            }
        } else if (alivePlayers.length === 1) {
            this.declareWinner(alivePlayers[0]);
            return;
        }

        let lapDone = false, newRound = false;
        do {
            // 핫타임: 카드를 뽑은 사람의 자리를 지나갈 때마다 1바퀴 (그 사람이 파산해도 자리는 그대로 센다)
            // 카드를 뽑은 직후 첫 전환은 "다음 플레이어부터" 시작이므로 세지 않는다.
            if (this.hotTimeTurns > 0 && this.currentPlayerIndex === this.hotTimeAnchor) {
                if (this.hotTimeFirstTransition) this.hotTimeFirstTransition = false;
                else this.hotTimeTurns--;
            }
            this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
            // 바퀴·마지막 바퀴도 자리로 센다 (그 자리 사람이 파산했어도 지나가면 셈)
            if (this.currentPlayerIndex === 0) { this.round++; newRound = true; }
            if (this.currentPlayerIndex === this.finalLapFrom) lapDone = true;
        } while (this.players[this.currentPlayerIndex].isBankrupt);
        this.turnFresh = true;

        // 시간 제한: 마지막 바퀴를 시작한 자리로 돌아옴 / 턴 제한: 모두 정해진 턴을 다 돎
        if (lapDone) { this.declareLimitWinner('time'); return; }
        if (this.turnLimit && this.round > this.turnLimit) { this.declareLimitWinner('turn'); return; }
        if (newRound && this.turnLimit && this.round === this.turnLimit) {
            this.ui.log(`[턴 제한] 마지막 턴입니다 (${this.round}/${this.turnLimit}턴). 이번 바퀴가 끝나면 ${this.limitWinnerText} 승리합니다.`);
        }

        this.ui.playVoice('dice');
        this.ui.updateStatus();
        this.ui.enableRollDice();
    }

    // 팀전: 팀원에게 지원 요청
    async askTeammateSupport(player, debt) {
        const shortfall = debt - player.money;
        if (shortfall <= 0) return;

        const eligibleTeammates = this.players.filter(p =>
            !p.isBankrupt &&
            p.teamId === player.teamId &&
            p.id !== player.id &&
            p.money > 0
        );
        if (eligibleTeammates.length === 0) return;

        for (const teammate of eligibleTeammates) {
            if (player.money >= debt) break;
            if (teammate.isBankrupt || teammate.money <= 0) continue;

            const remaining = debt - player.money;
            const maxSend = Math.min(teammate.money, remaining);

            await this.ui.log(`[팀전] ${player.name}님에게 지불금 ${this.money(remaining)}이 부족합니다. 팀원 ${teammate.name}님에게 지원을 요청합니다.`);

            const amount = await this.ui.promptTeammateSupport(teammate, player, remaining, maxSend);
            const safeAmount = Math.min(Math.max(0, Math.floor(amount || 0)), maxSend);

            if (safeAmount > 0) {
                teammate.money -= safeAmount;
                this.ui.animateMoney(teammate, safeAmount, 'minus');
                player.money += safeAmount;
                this.ui.animateMoney(player, safeAmount, 'plus');
                this.ui.updateStatus();
                await this.ui.log(`[팀전] ${teammate.name}님이 ${player.name}님에게 ${this.money(safeAmount)}을 지원했습니다.`);
            }
        }
    }

    // 파산 위기 시 자산 처리
    async handleBankruptcyOrTransfer(player, debt) {
        const currentCell = this.board[player.position];
        const creditor = (currentCell instanceof PropertyCell && currentCell.owner && currentCell.owner !== player)
            ? currentCell.owner : null;

        // 팀전: 자산 매각 전 팀원에게 지원 요청
        if (this.gameMode === 'team' && player.money < debt) {
            await this.askTeammateSupport(player, debt);
        }

        // 양도로 차감 가능한 남은 채무 (채권자에게 자산 양도 시 통행료에서 차감)
        let remainingDebt = debt;

        if (player.money < remainingDebt && player.properties.length > 0) {
            this.ui.playSFX('fail');
        }
        while (player.money < remainingDebt && player.properties.length > 0) {
            const decision = await this.ui.promptDebtAction(player, remainingDebt, creditor);

            if (decision.action === 'skip') {
                // 더블 모드: active 멤버 접속 끊김 → 생존 팀원 소켓으로 다음 이터레이션에서 재프롬프트
                continue;
            } else if (decision.action === 'surrender') {
                player.isSurrendered = true;
                const allProps = [...player.properties];
                // 서렌: 채권자와 무관하게 자산은 전부 은행에 매각, 현금도 은행으로 회수 (채권자에게 가는 것 없음)
                for (const prop of allProps) {
                    releaseCell(prop);
                    await this.ui.log(`[서렌] '${prop.name}'을(를) 은행에 매각했습니다.`);
                }
                player.properties = [];
                if (player.money > 0) {
                    await this.ui.log(`[서렌] 남은 현금 ${this.money(player.money)}은 은행으로 회수됩니다.`);
                }
                player.money = 0;
                this.ui.updateBoard();
                this.ui.updateStatus();
                break;
            } else if (decision.action === 'sell_channel') {
                const cell = decision.cell;
                const type = decision.channelType;
                if (!['potato', 'naengi', 'darae'].includes(type) || !(cell instanceof ServerCell) || cell.channels[type] <= 0 || cell.owner !== player) {
                    await this.ui.log(`[오류] 유효하지 않은 채널 매각 요청입니다.`);
                    continue;
                }
                cell.channels[type]--;
                const refund = cell.prices[type];
                player.receive(refund, this);
                await this.ui.log(`[채널 매각] ${cell.name}의 ${type} 채널을 팔아 ${this.money(refund)}을 마련했습니다.`);
            } else if (decision.action === 'transfer_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.properties = player.properties.filter(p => p !== cell);
                if (creditor) {
                    // 자산 가치를 남은 통행료에서 차감. 초과분은 플레이어에게 잔돈으로 반환
                    cell.owner = creditor;
                    cell.tollMultiplier = 1.0;
                    creditor.properties.push(cell);
                    this.ui.updateBoard();
                    if (this.checkAndDeclareMonopolyWin(creditor)) return 0;
                    if (value >= remainingDebt) {
                        const change = value - remainingDebt;
                        remainingDebt = 0;
                        if (change > 0) {
                            player.receive(change, this);
                            await this.ui.log(`[양도] ${cell.name}를(을) ${creditor.name}님에게 양도했습니다. 통행료 완납, 잔돈 ${this.money(change)} 반환.`);
                        } else {
                            await this.ui.log(`[양도] ${cell.name}를(을) ${this.money(value)} 가치로 ${creditor.name}님에게 양도하여 통행료를 완납했습니다.`);
                        }
                        this.ui.updateBoard();
                        this.ui.updateStatus();
                        break;
                    } else {
                        remainingDebt -= value;
                        await this.ui.log(`[양도] ${cell.name}를(을) ${this.money(value)} 가치로 ${creditor.name}님에게 양도했습니다. (남은 통행료: ${this.money(remainingDebt)})`);
                    }
                } else {
                    player.receive(value, this);
                    releaseCell(cell);
                    await this.ui.log(`[양도] ${cell.name}를(을) 은행에 매각했습니다 (${this.money(value)}).`);
                }
            } else if (decision.action === 'sell_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.receive(value, this);
                player.properties = player.properties.filter(p => p !== cell);
                releaseCell(cell);
                await this.ui.log(`[은행 매각] ${cell.name}를(을) 은행에 매각하여 ${this.money(value)}을 마련했습니다.`);
            }
            this.ui.updateBoard();
            this.ui.updateStatus();
        }

        if (player.money < remainingDebt) {
            if (player.isBankrupt) return 0; // 외부(접속 끊김 등)에서 이미 처리됨
            this.ui.playSFX('bankrupt');
            this.ui.playVoice('bankrupt');
            await this.ui.log(`${player.name}님이 파산했습니다.`);
            const remainingMoney = player.money;
            player.bankrupt(this);
            this.ui.updateTokens();
            this.ui.updateBoard();
            if (this.rules.beggarKing && !player.isSurrendered) this.declareBeggarKing(player);
            return remainingMoney;
        } else {
            player.money -= remainingDebt;
            return remainingDebt;
        }
    }

    async handleFinesWithSell(player, debt) {
        // 팀전: 벌금·카드 비용도 통행료처럼 팀원 지원을 먼저 요청
        if (this.gameMode === 'team' && player.money < debt) {
            await this.askTeammateSupport(player, debt);
        }
        // 통행료가 아닌 벌금(은행에 지불)일 때는 양도가 안 되고 매각만 가능
        while (player.money < debt && player.properties.length > 0) {
            const decision = await this.ui.promptSellAction(player, debt);
            if (decision.action === 'skip') {
                continue;
            } else if (decision.action === 'sell_channel') {
                const cell = decision.cell;
                const type = decision.channelType;
                if (!['potato', 'naengi', 'darae'].includes(type) || !(cell instanceof ServerCell) || cell.channels[type] <= 0 || cell.owner !== player) {
                    await this.ui.log(`[오류] 유효하지 않은 채널 매각 요청입니다.`);
                    continue;
                }
                cell.channels[type]--;
                const refund = cell.prices[type];
                player.receive(refund, this);
                await this.ui.log(`[채널 매각] ${cell.name}의 ${type} 채널을 팔아 ${this.money(refund)}을 마련했습니다.`);
            } else if (decision.action === 'sell_domain') {
                const cell = decision.cell;
                if (!player.properties.includes(cell)) { continue; }
                const value = cell.getTotalValue();
                player.receive(value, this);
                player.properties = player.properties.filter(p => p !== cell);
                releaseCell(cell);
                await this.ui.log(`[은행 매각] ${cell.name}를(을) 은행에 매각하여 ${this.money(value)}을 마련했습니다.`);
            }
            this.ui.updateBoard();
            this.ui.updateStatus();
        }
        if (player.money < debt) {
            if (player.isBankrupt) return 0; // 외부(접속 끊김 등)에서 이미 처리됨
            this.ui.playSFX('bankrupt');
            this.ui.playVoice('bankrupt');
            await this.ui.log(`${player.name}님이 파산했습니다.`);
            const remainingMoney = player.money;
            player.bankrupt(this);
            this.ui.updateTokens();
            this.ui.updateBoard();
            if (this.rules.beggarKing && !player.isSurrendered) this.declareBeggarKing(player);
            return remainingMoney;
        } else {
            player.money -= debt;
            return debt;
        }
    }
}

// 카드 ID 묶음 (이름·설명은 wildcards.js)
// 골든카드로 막을 수 있는 나쁜 카드 (현금 지불 카드는 Player.pay에서 처리)
WildcardDeck.BLOCKABLE = ['shutdown', 'maintenance', 'sleeping', 'exam', 'outage'];
// 뽑을 때 효과음: 아이템 카드 / 나쁜 카드 / 나머지
WildcardDeck.ITEM_CARDS = ['freePass', 'fakePass', 'goldenCard', 'molcom'];
WildcardDeck.BAD_CARDS = ['shutdown', 'repair', 'serverFee', 'hireAdmin', 'splurge', 'lostBet', 'rating', 'maintenance', 'sleeping', 'exam', 'outage'];

const GAME_LOGIC_EXPORTS = { GAME_MAPS, CARD_AMOUNTS, josa, wildcardText, formatMoney, KkutuMarbleGame, Player, Cell, ServerCell, PropertyCell, WildcardDeck, SeededRandom, createSeedRandomProvider, GAME_COLORS };
if (typeof module !== 'undefined' && module.exports) {
    module.exports = GAME_LOGIC_EXPORTS;
} else if (typeof window !== 'undefined') {
    window.GameLogic = GAME_LOGIC_EXPORTS;
}
