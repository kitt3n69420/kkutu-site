// 서버 설명 데이터: kkutu.site(C:\kkutusite\data\servers.js)에서 가져옴 — 갱신할 때는 serversData 배열만 바꾸면 됨
const serversData = [
    {
        name: '끄투 온라인',
        color: '#1ebb55',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kkutu',
                tags: [
                    '공식',
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2014.5,
                endYear: 2017,
                operator: '쪼리핑',
                description: `글자로 놀자, 끄투 온라인!

모든 것이 시작된 쪼리핑님의 원조 끄투예요. 전성기 때는 몇천 명의 사람이 있었지만 운영의 어려움 등으로 끄투가 오픈소스화 되었고, 그래서 지금처럼 여러 프리 서버가 생겼답니다.`,
                relatedLinks: [
                    { name: '샌드박스', url: 'https://cafe.naver.com/sdbx' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/daldalso-809809541385682964' },
                    { name: '개발자 블로그', url: 'https://m.blog.naver.com/PostList.naver?blogId=dosel1005&tab=1' },
                    { name: '깃허브 저장소', url: 'https://github.com/jjoriping/kkutu' }
                ]
            },
            {
                id: 'kkutuonline',
                color: '#F3D368',
                tags: [
                    '공식',
                    '끄투3',
                    '24시간'
                ],
                url: 'https://kkutu.kr',
                url2: '#',
                bulletin: false, // 소개 페이지라 업데이트 로그를 찾지 않음
                startYear: 2025.5,
                endYear: null,
                operator: '쪼리핑',
                description: `글자로 놀자! 끄투 온라인

원조 끄투 개발자, 쪼리핑님이 직접 개발하신 새로운 버전의 끄투 공식 서버예요. 이전 버전인 끄투 2와는 시스템적으로 많이 달라요.`,
                relatedLinks: [
                    { name: '공식 라운지', url: 'https://game.naver.com/lounge/kkutu/home' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/daldalso-809809541385682964' },
                    { name: '공식 블로그', url: 'https://daldal.so/w/JJoriping/%EB%81%84%ED%88%AC' },
                    { name: '전적 검색 사이트', url: 'https://morae.me/' }
                ]
            }
        ]
    },
    {
        name: '끄투닷컴',
        color: '#ff5555',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kkutucom',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2021.5,
                operator: 'SkyLightHQ',
                description: 'SkyLightHQ님이 운영했던 끄투 프리서버예요. 2017년 3월부터 2021년 4월 10일까지 서비스했어요.',
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.gg/gDgWvGM' },
                    { name: '깃허브 저장소', url: 'https://github.com/SkyLightQP/KKuTuDotCom' }
                ]
            }
        ]
    },
    {
        name: '끄투리오',
        color: '#55AA55',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kkuturio_2017_1',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2017.5,
                operator: '이진성',
                description: '이진성님이 2017년 2월 16일에 오픈한 초창기 끄투리오 서버예요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/ljs970624/KKuTu/tree/master/Server/lib/Web/lang' }
                ]
            },
            {
                id: 'kkuturio_2017_2',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2017.5,
                operator: '호박파이',
                description: '호박파이님이 2017년 10월 16일에 오픈한 끄투리오 서버예요. 이후 끄투한국(호류 운영)과 합쳐졌어요.',
                relatedLinks: []
            },
            {
                id: 'kkuturio_2019',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2019.5,
                endYear: 2021,
                operator: '호류',
                description: '호류님이 끄투한국을 끄투리오로 이름을 바꾸어 2019년 9월 8일에 오픈한 서버예요. 2021년 김도훈님의 끄투리오로 통합되었어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/pink-flower/KKuTu/tree/production' }
                ]
            },
            {
                id: 'kkuturio_2021',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2021,
                endYear: 2022,
                operator: '김도훈',
                description: '김도훈님이 2021년 4월 24일에 오픈한 끄투리오 서버예요. 2021년 12월 6일에 끄투닷넷과 통합되었으며, 2022년 5월 25일에 대표자가 변경되었어요.',
                relatedLinks: []
            },
            {
                id: 'kkutuiokdh',
                tags: [
                    '대형',
                    '24시간',
                    '뜻추가',
                    '우리말샘'
                ],
                url: 'https://kkutu.io/',
                url2: '#',
                bulletin: false, // 소개 페이지라 업데이트 로그를 찾지 않음
                startYear: 2022,
                endYear: null,
                operator: '김도훈',
                description: `글자로 놀자! 끄투리오\n\n2022년 5월 25일 대표가 김도훈님이 된 이후로 운영되고 있는 서버로, 끄투코리아 다음으로 많이 들어오는 서버예요.
`,
                relatedLinks: [
                    { name: '공식 카페', url: 'https://cafe.naver.com/kkutuio' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/kkutuio-395143193114705920' },
                    { name: '단어사전', url: 'https://kkutu.io/wordsheet' },
                    { name: '리오위키', url: 'https://kkutu.wiki/w/%EB%8C%80%EB%AC%B8' }
                ]
            }
        ]
    },
    {
        name: '끄투코리아',
        color: '#e5456d',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kkutukorea',
                tags: [
                    '대형',
                    '24시간',
                    '뜻추가'
                ],
                url: 'https://kkutu.co.kr',
                url2: '#',
                bulletin: false, // 소개 페이지라 업데이트 로그를 찾지 않음
                startYear: 2017,
                endYear: null,
                description: `기상천외한 끝말잇기를 웹게임으로! 끄투코리아

끄투코리아는 명실상부 가장 유명한 끄투 프리서버예요. 끄투하러 가자고 하면 거의 항상 끄투코리아를 하자는 뜻이고, 스트리머들이 끄투를 한다고 하면 거의 이곳을 찾을 만큼 인지도 1위 서버예요.`,
                relatedLinks: [
                    { name: '공식 카페', url: 'https://cafe.naver.com/kkutukorea' },
                    { name: '공식 라운지', url: 'https://game.naver.com/lounge/KKuTu_Korea/home' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/JP8SNa7' },
                    { name: '끄코위키', url: 'https://kkukowiki.kr/w/%EB%8C%80%EB%AC%B8' },
                    { name: '단어 검색 사이트', url: 'https://kkutu.info/' },
                    { name: '깃허브 저장소', url: 'https://github.com/RevelabsKR' }
                ]
            }
        ]
    },
    {
        name: '끄투한국',
        color: '#ff0000',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kkutukorea_old1',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2018,
                operator: '호류',
                description: '호류님이 2017년 2월 19일에 오픈한 서버예요. 이 서버는 같은 해 11월, 다른 버전의 끄투한국으로 이어졌어요.',
                relatedLinks: []
            },
            {
                id: 'kkutukorea_old2',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2018,
                endYear: 2019.5,
                operator: '호류',
                description: '호류님이 이전의 끄투한국과 호박파이 끄투리오를 통합하여 2017년 11월 17일에 오픈한 서버예요. 이후 2019년 9월 8일 끄투리오로 이름이 다시 변경되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '쯔투온라인',
        color: '#e4c99a',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'jjutuonline',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2018,
                description: '마치 약을 거하게 빤 듯한 서버였어요. 2017년 후반에 서비스가 종료되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '카투',
        color: '#4891ff',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kkatu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2017.5,
                operator: 'dalca',
                description: 'dalca님이 개발 및 운영했던 서버로, 2017년 전반에 서비스가 종료되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '호박파이 끄투',
        color: '#ffb366',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'pumpkinpiekkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2017.5,
                operator: '호박파이',
                description: '호박파이님이 2017년 2월 20일에 오픈한 서버로, 2017년 10월 16일 끄투리오에 통합되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: 'KT on IIDX',
        color: '#baffc9',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'ktoniidx',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017,
                endYear: 2017.5,
                operator: 'geonu',
                description: 'geonu님이 운영하셨던 서버로, 2017년 3월 7일에 서비스가 종료되었어요. 다른 서버와는 다른 고퀄리티의 사운드를 가지고 있었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '멘트온라인',
        color: '#bae1ff',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'mentonline',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2018.5,
                description: '2017년 6월 15일에 오픈한 프리서버예요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '비트유끄투',
        color: '#007bff',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'bitukkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2020,
                operator: 'Minesna',
                description: 'Minesna님이 개발 및 운영했던 서버로, 2017년 후반에 오픈해서 2020년 전반까지 운영되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '이름없는끄투',
        color: '#00ffff',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'namelesskkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2020,
                operator: '정현수',
                description: '정현수님이 운영했던 서버예요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/wjdgustn/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '프로젝트 끄투',
        color: '#9933ff',
        textColor: '#ffffff',
        instances: [
            {
                id: 'projectkkutu',
                tags: [
                    '언노운워드'
                ],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2021.5,
                operator: '코코냐',
                description: '코코냐님이 2017년 8월에 오픈한 서버로, 데이터베이스 오류로 인해 운영이 종료되었어요. 언노운워드가 처음 만들어진 서버예요.',
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.com/invite/XXkuYNG' },
                    { name: '깃허브 저장소', url: 'https://github.com/PrjKKuTu/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '해티 온라인',
        color: '#ff9999',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'hatyonline',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.5,
                endYear: 2017.9,
                description: '2017년 7월경 오픈한 서버로, 2017년 11월에 끄투닷넷으로 명칭을 변경했어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/hatty163/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '라이트끄투',
        color: '#ffff99',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'lightkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.7,
                endYear: 2019,
                operator: '성호준',
                description: '성호준님이 개발 및 운영하셨으며, 2017년 9월에 오픈한 서버로, 2019년에 끄투닷넷과 함께 알파끄투로 통합되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '끄투닷넷',
        color: '#3366cc',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kkutudotnet_2017',
                name: '끄투닷넷 (2017)',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2017.9,
                endYear: 2019,
                description: '2017년 11월에 오픈한 끄투닷넷 서버예요. 해티 온라인에서 명칭을 변경한 것이며, 이후 알파끄투로 통합되었어요.',
                relatedLinks: []
            },
            {
                id: 'kkutudotnet_2020',
                textColor: '#ffffff',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2020,
                endYear: 2021.5,
                operator: '김도훈',
                description: `내 작은 글자 놀이터, 끄투닷넷!

2020년에 알파끄투에서 끄투닷넷으로 이름이 바뀌게 되었는데, 당시 공동 대표 4분이 서비스 운영을 접은 뒤, 끄투닷넷으로 이름이 바뀐 거에요. 가루끄투, 모리끄투가 이곳으로 합쳐졌으며 이후 2021년 12월 6일 끄투리오에 통합되었어요.`,
                relatedLinks: []
            }
        ]
    },
    {
        name: '가루끄투',
        color: '#f0f0f0',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'garukkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2018,
                endYear: 2020,
                operator: '씽이 외',
                description: '2018년에 오픈한 서버로, 다양한 주제가 있었던 서버예요. 이후 2020년 끄투닷넷으로 통합되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '모리끄투',
        color: '#ccffcc',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'morikkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2018,
                endYear: 2020,
                operator: '볕뉘',
                description: '볕뉘님이 개발 및 운영하신 2018년에 오픈한 서버로, 끄투에 그림퀴즈 모드 PR을 올린 서버이기도 해요. 이후 2020년 끄투닷넷으로 통합되었어요.',
                relatedLinks: [
                    { name: '당시 디스코드(구)', url: 'https://discord.gg/PHVPE9s' }
                ]
            }
        ]
    },
    {
        name: '투데이끄투',
        color: '#ffffaa',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'todaykkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2018,
                endYear: 2020,
                operator: '무언가',
                description: '무언가님이 운영했던 서버예요. 레벨업이 빡센 대신 경험치를 많이 줬었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: 'BF끄투',
        color: '#008cdc',
        textColor: '#ffffff',
        instances: [
            {
                id: 'bfkkutuold',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2018,
                endYear: 2023.5,
                description: `새로운 끄투의 시작

매우 다양한 기능을 가지고 있었고, 상당히 인원이 많았던 프리서버였어요. 클랜 시스템 및 내부 대회도 자주 있었어요.`,
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.com/invite/scPVHcE' }
                ]
            },
            {
                id: 'bfkkutu',
                tags: [
                    '24시간'
                ],
                url: 'https://bfkkutu.kr/',
                url2: '#',
                startYear: 2024,
                endYear: null,
                description: `새로운 끄투의 시작

매우 다양한 기능을 가지고 있었고, 전성기 때에는 상당히 인원이 많았던 프리서버였어요. 한국어 끄투 같은 특이한 모드도 있었죠. 하지만 안타깝게도 서버의 소스코드가 날아가면서 지금은 겨우 이름만 남은 상태예요. 현재의 BF끄투는 소스코드를 아예 새로 작성한 것이랍니다.`,
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.com/invite/scPVHcE' },
                    { name: '깃허브 저장소', url: 'https://github.com/bfkkutu/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '몬박끄투',
        color: '#c2a679',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'monbakkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2018.5,
                endYear: 2019,
                operator: 'monbox',
                description: '디스코드 @monbox님이 운영하신 끄투 프리서버예요. 주소는 kkutumb.ml였고, 2018년 8월에 운영을 시작했어요. 2019년 1월 25일에 소스 코드가 유실되어 서비스를 폐쇄했어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '알파끄투',
        color: '#ffcc99',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'alphakkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2019,
                endYear: 2020,
                description: '2019년에 라이트끄투와 끄투닷넷이 통합되어 만들어진 서버예요. 이후 2020년에 이름이 다시 끄투닷넷으로 바뀌었어요.',
                relatedLinks: [
                    { name: '깃허브 저장소(2019, 올드)', url: 'https://github.com/AlphaKKuTu-old/main' }
                ]
            }
        ]
    },
    {
        name: '분홍끄투',
        color: '#ffb6d9',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'pinkkkutu',
                tags: [
                    '24시간',
                    '언노운워드'
                ],
                url: '#',
                url2: '#',
                startYear: 2020,
                endYear: 2024,
                operator: '분홍꽃',
                description: `오늘도 즐거운 분홍끄투!

분홍꽃님이 2020년부터 2024년 4월 20일까지 운영하신 웹 게임 끄투 프리서버예요. DB가 굉장히 넓었으며 서비스 종료 전에는 한국어 자유 끝말잇기, 한국어 자유 등의 게임모드들이 인기가 많았어요. 최대 400명까지 수용 가능한 규모였답니다.`,
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/pinkleaves/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '행성끄투',
        color: '#5d3fd3',
        textColor: '#ffffff',
        instances: [
            {
                id: 'planetkkutu',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2019.8,
                endYear: 2023.5,
                operator: 'yeokyoomin',
                description: `yeokyoomin님이 2019년 말부터 운영하신 끄투 프리서버예요.

2022년 초중반에는 서버가 잠시 닫혀 있었고, 2023년에 끄투클럽이 행성끄투를 흡수하면서 끄튜브로 이어졌어요.`,
                relatedLinks: []
            }
        ]
    },
    {
        name: '끄투블루',
        color: '#0070c0',
        textColor: '#ffffff',
        instances: [
            {
                id: 'kainnykkutu',
                name: '케이니끄투',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2020.4,
                endYear: 2020.5,
                operator: 'KAINNY5669',
                description: 'KAINNY5669님이 2020년 8월에 오픈한 끄투블루의 전작이에요. 곧 같은 해 9월쯤 끄투블루로 이름이 바뀌었어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/KAINNY5669/KKuTu' }
                ]
            },
            {
                id: 'kkutublue',
                tags: [
                    '24시간'
                ],
                url: 'https://copy-bid-676628.framer.app/',
                url2: '#',
                bulletin: false, // 소개 페이지라 업데이트 로그를 찾지 않음
                startYear: 2020.5,
                endYear: 2023.5,
                operator: '문창영',
                description: `글자로 놀자! 끄투블루

끄투블루는 2020년 8월 23일 서비스를 시작한 끄투 프리 서버예요. 게임물관리위원회에서 전체이용가 등듭 판정을 받았던 정식 심의 서버이기도 하답니다. 2023년 6월 3일에 아쉽게도 서비스를 종료했어요. 지금은 메인페이지는 연결되지만 접속이 안돼요.`,
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.gg/Twnrnhf' },
                    { name: '개발자 유튜브', url: 'https://www.youtube.com/channel/UCz0G1bvJ_0PAkFl0uN50DkA' }
                ]
            }
        ]
    },
    {
        name: '도토리끄투',
        color: '#55ff55',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'dokku',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2020,
                endYear: 2021,
                operator: '도토리',
                description: '도토리님이 2020년부터 운영하신 끄투 서버예요. 도토리 디자인을 사용해서 디자인이 원조 끄투와 상당히 다르며, 원신이나 블루 아카이브 같은 게임 관련 주제의 단어가 매우 많았던 것이 특징이에요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/DotoriKKuTu/KKuTu' }
                ]
            },
            {
                id: 'kkutudotplus',
                name: '끄투닷플러스',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021,
                endYear: 2024,
                operator: '도토리',
                description: `글자에 즐거움을 더하다, 끄투닷플러스

도토리님이 도토리끄투에 이어 2021년부터 2024년까지 운영하신 사이트예요. '도토리 디자인'이 확립된 끄투 서버기도 해요.`,
                relatedLinks: [
                    { name: '깃허브 저장소(올드)', url: 'https://github.com/KKuTuDotPlus-old/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '끄투클럽',
        color: '#ffff55',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'skykkutu_watts011',
                name: '스카이끄투',
                tags: [],
                color: '#91edff',
                url: '#',
                url2: '#',
                startYear: 2021.2,
                endYear: 2022.4,
                operator: 'watts011',
                description: 'watts011님이 2021년 3월에 처음 만드신 서버로, 2022년 초중반에 끄투클럽으로 이름이 바뀌었어요. (깃허브 저장소상의 소유자는 sky-kiwi로 표기되어 있어요.)',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/sky-kiwi/KKuTu' }
                ]
            },
            {
                id: 'kkutuclub_watts011',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2022.4,
                endYear: 2023.5,
                operator: 'watts011',
                description: 'watts011님이 스카이끄투에서 이름을 바꿔 2022년 초중반부터 2023년까지 운영하신 끄투클럽 서버예요. 2023년에 행성끄투를 흡수하면서 끄튜브가 되었어요.',
                relatedLinks: []
            },
            {
                id: 'kkutube_watts011',
                name: '끄튜브',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2023.5,
                endYear: 2024.2,
                operator: 'watts011',
                description: 'watts011님이 2023년에 끄투클럽이 행성끄투를 흡수하면서 만든 서버예요. 2024년에 행성끄투로 이름이 다시 바뀌었어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/kkutube/KKuTu' }
                ]
            },
            {
                id: 'planetkkutu_watts011',
                name: '행성끄투',
                tags: [],
                color: '#5d3fd3',
                textColor: '#ffffff',
                url: '#',
                url2: '#',
                startYear: 2024.2,
                endYear: 2024.5,
                operator: 'watts011',
                description: 'watts011님이 끄튜브에서 이름을 다시 행성끄투로 바꿔 운영하셨지만, 2024년 5월경 서버가 닫혔어요.',
                relatedLinks: []
            },
            /*
            {
                id: 'kkutun_watts011',
                name: '끄투엔',
                tags: [
                    '24시간',
                    '뜻추가',
                    '우리말샘',
                    '언노운워드'
                    ],
                url: 'https://kkutu.xyz/',
                url2: '#',
                startYear: 2027,
                endYear: null,
                operator: 'watts011',
                description: '글자로 놀자! 끄투엔\n\nwatts011님이 이전 운영자로부터 운영권을 넘겨 받아서 운영 중인 서버에요.',
                relatedLinks: []
            }
            */
        ]
    },
    {
        name: '바로끄투 (구. 랜덤스튜디오 끄투)',
        color: '#507080',
        textColor: '#ffffff',
        instances: [
            {
                id: 'randomstudio',
                name: '랜덤스튜디오 끄투',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021,
                endYear: 2022,
                operator: '제 2의 끄투',
                description: '제 2의 끄투님이 운영하셨던 서버로, 2021년경에 존재했어요. 이후 바로끄투로 이어졌어요.',
                relatedLinks: []
            },
            {
                id: 'barokkutu',
                name: '바로끄투',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2022,
                endYear: 2025,
                operator: '제 2의 끄투',
                description: '"제 2의 끄투"라는 분이 운영하던 프리서버고, 2022년 후반기부터 2025년 초반까지 운영했던 프리 서버예요. 운영자를 선출하는 방식이 특이했어요.',
                relatedLinks: []
            },
            {
                id: 'barokkutunew',
                name: '바로끄투',
                tags: [],
                url: 'http://admin.barokkutu.kro.kr/',
                url2: 'http://barokkutu.kro.kr/',
                startYear: 2026,
                endYear: 2026.5,
                operator: '제 2의 끄투',
                description: '새로 시작한 우리들의 끄투\n\n"제 2의 끄투"라는 분이 운영했던 프리서버예요. 최근에 잠시 문을 열었었고, 일반 끄투와 디자인이 조금 달랐어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '트꾸',
        color: '#efff00',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'tukku',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021,
                endYear: 2021.5,
                operator: '키뮤',
                description: `끄투에서 한 걸음 더 나아가면 트꾸!

키뮤님이 만드신 끄투 프리서버로, 독특한 디자인과 컨텐츠, 다양한 단어가 있었던 서버예요. 2021년 전반기에 서버가 생겼지만 같은 해 10월부터 서비를 연 기록이 없어요..`,
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/Kimu-Nowchira/TuKKu-Public' }
                ]
            }
        ]
    },
    {
        name: '끄투닷사이트',
        color: '#7840e8',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kkutusite',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021.5,
                endYear: 2023.5,
                operator: 'lkke',
                description: '이 사이트도 원래 끄투 프리서버의 주소였다는 사실, 아시나요? lkke님이 운영하시던 끄투 서버였고, 리턴, 랜덤턴, 랜덤미션 등의 규칙이 있었답니다.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '물개끄투',
        color: '#6699cc',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'otterkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2022.5,
                endYear: 2023,
                operator: 'ganada9',
                description: 'ganada9님이 운영한 것으로 추정되는 끄투 프리서버예요. 2022년 하반기부터 2023년 상반기까지 운영한 것으로 추정돼요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/ganada9/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '레전드끄투',
        color: '#52E6F2',
        textColor: '#ffffff',
        instances: [
            {
                id: 'legendkkutu_old',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021.5,
                endYear: 2022.5,
                operator: '정희정',
                description: '2021년 8월 10일에 최초로 오픈했던 초기 레전드끄투 서버예요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/legendkkutu/KKuTu' }
                ]
            },
            {
                id: 'legendkkutu_26_old',
                tags: [
                    '뜻추가',
                    '언노운워드',
                    '우리말샘'
                ],
                url: 'https://legendkkutu.xyz/',
                url2: 'https://legendkkutu.kr/',
                startYear: 2026,
                endYear: 2026.5,
                operator: '정희정',
                description: `글자로 놀자! 레전드끄투

오랫동안 자고 있다가 최근에 다시 운영을 시작했던 서버예요. 다양한 게임모드와 넓은 단어 범위를 가지고 있었지만, 컴퓨터 초기화 중 데이터베이스가 소실되어서 복구 불능 상태가 되었어요.`,
                relatedLinks: [
                    { name: '개발자 유튜브', url: 'https://www.youtube.com/@%EC%A0%95%ED%9D%AC%EC%A0%95-p6o' },
                    { name: '단어장', url: 'https://legendkkutu.kr/wordsearch' },
                    { name: '깃허브 저장소', url: 'https://github.com/jhj1228/KKuTu' }
                ]
            },
            {
                id: 'legendkkutu_26',
                tags: [
                    '뜻추가',
                    '우리말샘'
                ],
                url: 'https://legendkkutu.xyz',
                url2: 'https://legendkkutu.kr/',
                bulletin: 'https://legendkkutu.xyz/kkutu_bulletin.html',
                startYear: 2026.5,
                endYear: null,
                operator: '정희정',
                description: `글자로 놀자! 레전드끄투

정희정님이 이전에 운영하던 레전드끄투의 소스 코드를 복구하여 운영중인 서버에요. 다양한 게임모드와 넓은 단어 범위를 가지고 있어요.`,
                relatedLinks: [
                    { name: '개발자 유튜브', url: 'https://www.youtube.com/@%EC%A0%95%ED%9D%AC%EC%A0%95-p6o' },
                    { name: '깃허브 저장소', url: 'https://github.com/jhj1228/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '음악끄투',
        color: '#a7e0ff',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'music_kkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2021.5,
                endYear: 2024,
                operator: '성재현',
                description: `음악과 글자로 놀자, 음악끄투!

성재현님이 운영하셨던 프리서버예요. 루크님도 서버 운영에 참여하셨어요. 2021년 후반기에 서비스를 시작해서 2024년 전반기에 서비스를 종료했어요.`,
                relatedLinks: [
                    { name: '카재 게임즈(읽기전용)', url: 'https://discord.com/invite/GTU5mEpwRG' },
                    { name: '깃허브 저장소', url: 'https://github.com/kartjaehyun/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '마한끄투',
        color: '#3E4BD1',
        textColor: '#ffffff',
        instances: [
            {
                id: 'oldmahankkutu',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2023,
                endYear: 2023.5,
                operator: '마한',
                description: `글자로 놀자! 마한끄투

마한님이 운영하셨던 끄투 프리서버예요. 23년 상반기에 운영을 시작해서 같은 해 하반기에 운영을 종료했다가, 다시 24년부터 운영을 시작했어요.`,
                relatedLinks: [
                    { name: '공식 카페', url: 'https://cafe.naver.com/mahankkutu' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/dMJqrjHWHr' },
                    { name: '공식 카카오톡 채널', url: 'https://pf.kakao.com/_vWpLG/friend?api_ver=1.1&kakao_agent=sdk%2F2.7.4%20os%2Fjavascript%20sdk_type%2Fjavascript%20lang%2Fko-KR%20device%2FWin32%20origin%2Fhttps%253A%252F%252Fmahan.kr&app_key=811e94d979044d9868baf25c49a29e51&referer=https%3A%2F%2Fmahan.kr%2F' }
                ]
            },
            {
                id: 'mahankkutu',
                tags: [
                    '24시간',
                    '언노운워드'
                ],
                url: 'https://mahan.kr/',
                url2: '#',
                bulletin: false, // 소개 페이지라 업데이트 로그를 찾지 않음
                startYear: 2024,
                endYear: null,
                operator: '마한',
                description: `글자로 놀자! 마한끄투

마한님이 운영 중인 끄투 프리서버예요. 언노운 워드 규칙으로 유명하고, 자유 모드, 모음퀴즈 모드같이 재밌는 모드가 많고 압도적인 양의 주제의 단어도 많이 추가되어 있어요.`,
                relatedLinks: [
                    { name: '공식 카페', url: 'https://cafe.naver.com/mahankkutu' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/dMJqrjHWHr' },
                    { name: '공식 카카오톡 채널', url: 'https://pf.kakao.com/_vWpLG/friend?api_ver=1.1&kakao_agent=sdk%2F2.7.4%20os%2Fjavascript%20sdk_type%2Fjavascript%20lang%2Fko-KR%20device%2FWin32%20origin%2Fhttps%253A%252F%252Fmahan.kr&app_key=811e94d979044d9868baf25c49a29e51&referer=https%3A%2F%2Fmahan.kr%2F' },
                    { name: '깃허브 저장소', url: 'https://github.com/githubmahan/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '철팽끄투',
        color: '#593ed1',
        textColor: '#ffffff',
        instances: [
            {
                id: 'chulpaengkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2023.5,
                endYear: 2025.5,
                operator: '철팽',
                description: `교통으로 즐기는 철팽끄투!

철팽끄투는 철팽님이 운영하셨던 끄투로, 교통 중심의 단어가 매우 많았어요. 현재는 마한끄투에 통합되었어요.`,
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/CheolPang/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '플러스끄투',
        color: '#600bb4',
        textColor: '#ffffff',
        instances: [
            {
                id: 'pluskkutu',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2023.5,
                endYear: 2025,
                operator: '모렘미',
                description: `모든 것이 플러스, 플러스끄투!

모렘미님이 운영하신 끄투 프리서버예요. 2023년 11월경 오픈 베타를 거쳐 2024년 2월 23일에 정식 출시되었어요. 다른 끄투와 전혀 다른, 세련된 UI와 시스템을 가지고 있었으며, 2025년 5월 6일에 서비스 종료되어 끄투리오와 통합되었어요.`,
                relatedLinks: []
            }
        ]
    },
    {
        name: 'ZEP 끄투',
        color: '#5555ff',
        textColor: '#ffffff',
        instances: [
            {
                id: 'zepkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2023.5,
                endYear: 2024,
                description: 'ZEP오목(현 오목랜드)에서 이용할 수 있던 끄투 서버예요. 2023년 여름에서 2024년까지 서비스했어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '개미끄투',
        color: '#8aff8a',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'antu_old',
                tags: [
                    '24시간'
                ],
                url: '#',
                url2: '#',
                startYear: 2024,
                endYear: 2026,
                operator: '아이앤트',
                description: `글자로 놀자! 개미끄투

아이앤트님이 운영하시는 끄투 프리서버였어요. 24시간 운영이었어요.`,
                relatedLinks: [
                    { name: '개발자 블로그', url: 'https://blog.naver.com/vio08' }
                ]
            },
            {
                id: 'antu',
                tags: [
                    
                ],
                url: 'https://antu.kro.kr/',
                url2: '#',
                startYear: 2026.5,
                endYear: 2027,
                operator: '아이앤트',
                description: `글자로 놀자! 개미끄투

아이앤트님이 운영 중이신 끄투 프리서버예요. 이전 서버에서 개편 후 재오픈되었어요.`,
                relatedLinks: [
                    { name: '개발자 블로그', url: 'https://blog.naver.com/vio08' }
                ]
            }
        ]
    },
    {
        name: '북유럽끄투',
        color: '#A2D2FF',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'nekkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2024,
                endYear: 2024.5,
                operator: 'AHE',
                description: 'AHE님이 운영하셨던 끄투 프리서버예요. 2023년 12월 30일에 오픈했었으며 2024년 7월 1일에 서비스를 종료했어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/aslhanball/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '월드끄투',
        color: '#aaaaaa',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'worldkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2024,
                endYear: 2025,
                operator: '고구마',
                description: `세상의 끄투, 월드끄투!

고구마님이 운영하신 끄투 프리서버예요. 2024년 3월 19일부터 2025년 1월 20일까지 운영되었어요.`,
                relatedLinks: [
                    { name: '공식 카페', url: 'https://cafe.naver.com/wordkkutu' },
                    { name: '공식 유튜브', url: 'https://www.youtube.com/watch?v=cvYzv-6rCTc' },
                    { name: '공식 디스코드', url: 'https://discord.com/invite/DyyUVnnHTH' }
                ]
            }
        ]
    },
    {
        name: '끄투엔',
        color: '#5D9DF4',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kkutun',
                tags: [
                    '24시간',
                    '뜻추가',
                    '우리말샘',
                    '언노운워드'
                ],
                url: 'https://kkutu-n.xyz',
                url2: '#',
                bulletin: 'https://kkutu-n.xyz/kkutu_bulletin.html',
                startYear: 2025.5,
                endYear: 2027,
                description: `글자로 놀자! 끄투엔

야옹이님이 운영하시는 끄투 프리서버예요. 현재 끄투 프리서버 중 가장 많은 게임모드와 특수규칙이 있어요.`,
                relatedLinks: [
                    { name: '공식 디스코드', url: 'https://discord.com/invite/aEAVmrtU4w' },
                    { name: '깃허브 저장소', url: 'https://github.com/kitt3n69420/KKuTu' }
                ]
            }
        ]
    },
    {
        name: '요거트끄투',
        color: '#fff2b2',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'yogurtkkutu',
                tags: [],
                url: '#',
                url2: '#',
                startYear: 2025.5,
                endYear: 2026,
                description: '2025년 말에 오픈했던 것으로 알려진 끄투 프리서버예요. 2026년 초에 서비스가 종료되었어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: 'DE LZB 끄투',
        color: '#ffdd8a',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'delzb',
                tags: [
                    '24시간',
                    '언노운워드',
                    '뜻추가',
                    '우리말샘'
                ],
                url: 'https://delzb.app',
                url2: 'https://kkutu.delzb.app/',
                startYear: 2026,
                endYear: 2026.5,
                operator: 'minjun1177',
                description: `글자로 놀자! DE LZB 끄투

minjun1177님이 운영하시는 끄투 서버였어요. 모스부호로 입력, 포네틱 입력 등 아마추어 무선 관련 규칙들이 있었고, 24시간 운영이었어요. 현재는 서버 도메인만 있고, 서버는 운영하지 않고 있어요.`,
                relatedLinks: [
                    { name: '개발자 블로그', url: 'https://daldal.so/w/minjun/delzbkkutu' }
                ]
            }
        ]
    },
    {
        name: '차누끄투',
        color: '#9d33fa',
        textColor: '#ffffff',
        instances: [
            {
                id: 'chankkutu',
                tags: [
                ],
                url: 'https://chanukkutu.kro.kr:13245/',
                url2: '#',
                startYear: 2026,
                endYear: 2026.5,
                operator: '차누',
                description: '차누님이 운영하시는 서버예요. 다른 끄투와 달리 모던한 디자인을 사용하고 있었지만, 랜섬웨어로 인해 서비스가 종료되었다가, 어떤 이유로 현 차누끄투와 병행 운영 상태에요.',
                relatedLinks: [
                   
                ]
            },
             {
                id: 'chankkutunew',
                tags: [
                    '24시간',
                    '뜻추가',
                    '우리말샘',
                    '언노운워드'
                ],
                url: 'http://chanukkutu.kro.kr/',
                url2: 'http://chankkutu.kro.kr/',
                bulletin: 'https://chanukkutu.kro.kr/kkutu_bulletin.html',
                startYear: 2026.5,
                endYear: null,
                operator: '차누',
                description: '차누님이 이전의 서버가 랜섬웨어로 인해 종료된 이후 새로 운영을 시작하신 서버예요. 레전드끄투 기반으로 만든 서버예요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/Chanhooyoo1/ChanuKKuTu' },
                    { name: '공식 디스코드 서버', url: 'https://discord.gg/n4rtX7ytuY' },
                    {name: '공식 카페', url: "https://cafe.naver.com/chanukkutu"}
                ]
            }
        ]
    },
    {
        name: '티에프끄투',
        color: '#23dbf3',
        textColor: '#ffffff',
        instances: [
            {
                id: 'tfkkutu',
                tags: [
                    '뜻추가',
                    '우리말샘'
                ],
                url: 'https://tfkkutu.site/',
                url2: 'http://tfkkutu.kro.kr/',
                startYear: 2026,
                endYear: 2027,
                operator: '티에프지이',
                description: '이카리 신지! 티에프끄투\n\n티에프지이님이 운영을 시작한 서버예요. 운영자님이 이카리 신지를 정말 좋아하시는 모양이에요. 현재는 사실상 서버를 열지 않고 있어요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/tgfwgeg/TFKKuTu' }
                ]
            }
        ]
    },
    {
        name: '지우개끄투',
        color: '#0033cc',
        textColor: '#ffffff',
        instances: [
            {
                id: 'eraserkkutu',
                tags: [],
                url: 'http://eraserkkutu.kro.kr/',
                url2: '#',
                startYear: 2026.5,
                endYear: 2027,
                operator: '지우개',
                description: '지우개님이 운영 중이셨던 끄투 프리서버예요. 별로 서버를 열지 않았어요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '김치끄투',
        color: '#ff8b25',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kimchikkutu',
                tags: [],
                url: 'http://kimchik.kro.kr/',
                url2: '#',
                startYear: 2026.5,
                endYear: 2027,
                operator: 'jplth1124',
                description: 'jplth1124님이 2026년 후반에 운영했던 끄투 프리서버에요. 소스코드 손상으로 인해 서버를 열 수 없는 상황이 되었어요.',
                relatedLinks: [
                ]
            }
        ]
    },
    {
        name: '끄투게임',
        color: '#ffa200',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'kkutugame',
                tags: ['24시간', '우리말샘'],
                url: 'https://kkutugame.kr/',
                url2: 'https://kkutugame.kro.kr/',
                startYear: 2026.5,
                endYear: 2027,
                operator: 'OP_Noob',
                description: 'OP_Noob님이 만든 프리서버에요.',
                relatedLinks: [
                    { name: '깃허브 저장소', url: 'https://github.com/sksjskdke9293/kkutu-game' },
                    { name: '공식 디스코드', url: 'https://discord.gg/4kqdpZhzUs' }
                ]
            }
        ]
    },
    {
        name: '파얼끄투',
        color: '#679847',
        textColor: '#ffffff',
        instances: [
            {
                id: 'parkeolrukkutu',
                tags: ['24시간', '언노운워드','우리말샘', '뜻추가'],
                url: 'https://kkutu.parkeolru.com/',
                url2: 'https://testserver.kkutu.pe.kr/',
                startYear: 2026.5,
                endYear: 2027,
                operator: '박얼루',
                description: '박얼루님이 운영 중이신 끄투 프리서버에요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '뭐노끄투',
        color: '#68d76f',
        textColor: '#1a1a1a',
        instances: [
            {
                id: 'whatthekkutu',
                tags: ['우리말샘'],
                url: 'http://whatthekkutu.kro.kr/',
                url2: '#',
                startYear: 2026.5,
                endYear: null,
                operator: 'juakus81',
                description: 'juakus81님이 운영 중인 끄투 프리서버예요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '제온끄투',
        color: '#2b6cb0',
        textColor: '#ffffff',
        instances: [
            {
                id: 'zeonkkutu',
                tags: ['24시간'],
                url: 'https://zkt.kro.kr/home',
                url2: '#',
                bulletin: 'https://zkt.kro.kr/kkutu_bulletin.html',
                startYear: 2026.5,
                endYear: null,
                operator: 'lugid12431',
                description: 'lugid12431님이 운영 중인 끄투 프리서버예요. 자체 디자인을 사용하고, 러시아어(!)와 아랍어(?!) 끝말잇기를 지원해요.',
                relatedLinks: []
            }
        ]
    },
    {
        name: '연끄투',
        color: '#0c9aff',
        textColor: '#ffffff',
        instances: [
            {
                id: 'yeonkkutu',
                tags: ['뜻추가'],
                url: 'https://yeonkkutu.tailc51124.ts.net/',
                url2: '#',
                startYear: 2026.5,
                endYear: null,
                operator: 'yeon',
                description: 'yeon님이 2026년 말부터 운영 중인 끄투 프리서버예요. 무려 팀을 12개(!)를 고를 수 있고, 핵 옵션이 있어요.',
                relatedLinks: [ { name: '개발자 유튜브', url: 'https://www.youtube.com/@yeon2016' },
                    {name: "단어사전", url: "https://yeonkkutu.tailc51124.ts.net/dictionary.html" }
                 ]
            }
        ]
    }
];

// 인스턴스가 여러 개인 서버(그룹)에서, 현재 운영 중이 아닌(=최신이 아닌) 인스턴스의
// 이름 뒤에 구별용 라벨을 붙임: 우선 연도(반기 단위)로 구별하고, 같은 그룹 내에서
// 이름+연도까지 겹치는 경우에만 운영자 이름도 덧붙임
function formatYearLabel(year) {
    if (year == null) return '';
    const y = Math.floor(year);
    const half = year % 1 === 0 ? '전반' : '후반';
    return `${y}년 ${half}`;
}

// 모두 보기(언젠가) 모드에서 같은 그룹의 여러 인스턴스가 동시에 보일 때, 자체 색이
// 지정되지 않아 그룹 기본색을 그대로 쓰는 이전 인스턴스들끼리 색이 겹치지 않도록
// hue를 살짝씩 틀어줌
function hexToHsl(hex) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16) / 255;
    const g = parseInt(h.substring(2, 4), 16) / 255;
    const b = parseInt(h.substring(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let hue, sat;
    const light = (max + min) / 2;
    if (max === min) {
        hue = sat = 0;
    } else {
        const d = max - min;
        sat = light > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: hue = (g - b) / d + (g < b ? 6 : 0); break;
            case g: hue = (b - r) / d + 2; break;
            default: hue = (r - g) / d + 4; break;
        }
        hue /= 6;
    }
    return { h: hue * 360, s: sat, l: light };
}

function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    let r, g, b;
    if (s === 0) {
        r = g = b = l;
    } else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
    }
    const toHex = v => Math.round(v * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function shiftHue(hex, degrees) {
    const { h, s, l } = hexToHsl(hex);
    return hslToHex(h + degrees, s, l);
}

window.servers = [];
serversData.forEach(group => {
    const latestInst = group.instances.find(inst => inst.endYear == null)
        || group.instances.reduce((a, b) => (b.startYear > a.startYear ? b : a));

    // 최신이 아닌 인스턴스들 중 (기본 이름 + 연도 라벨)이 겹치는 경우를 미리 집계
    const labelCounts = {};
    group.instances.forEach(inst => {
        if (inst === latestInst) return;
        const key = (inst.name || group.name) + '|' + formatYearLabel(inst.startYear);
        labelCounts[key] = (labelCounts[key] || 0) + 1;
    });

    // 자체 색이 없어 그룹 기본색을 그대로 물려받는, 최신이 아닌 인스턴스들에게만
    // 순서대로 hue 오프셋을 배정 (자체 색을 지정한 인스턴스는 그대로 둠).
    // 반시계 방향(파랑 -> 노랑 -> 빨강, 즉 hue 감소 방향)으로만 10도씩 틀어줌
    const hueOffsetByInst = new Map();
    group.instances
        .filter(inst => inst !== latestInst && !inst.color)
        .sort((a, b) => (b.startYear || 0) - (a.startYear || 0))
        .forEach((inst, i) => {
            hueOffsetByInst.set(inst, -(i + 1) * 10);
        });

    group.instances.forEach(inst => {
        const baseName = inst.name || group.name;
        let displayName = baseName;
        if (inst !== latestInst) {
            const yearLabel = formatYearLabel(inst.startYear);
            const key = baseName + '|' + yearLabel;
            const suffix = (labelCounts[key] > 1 && inst.operator)
                ? `${yearLabel}, ${inst.operator}`
                : yearLabel;
            displayName = `${baseName} (${suffix})`;
        }

        const color = inst.color || group.color;
        const somedayColor = hueOffsetByInst.has(inst)
            ? shiftHue(color, hueOffsetByInst.get(inst))
            : color;

        window.servers.push({
            name: baseName,
            displayName,
            color,
            somedayColor,
            textColor: inst.textColor || group.textColor,
            ...inst,
            tags: inst.tags || [],
            groupName: group.name
        });
    });
});
