export type LoveRecord = {
  id: string
  date: string
  title: string
  desc: string
  type: '起点' | '日常' | '旅行' | '惊喜' | '成长'
  place: string
  color: string
  icon: 'heart' | 'coffee' | 'plane' | 'gift' | 'sun' | 'music'
  /** 每条记录的专属封面（public/images/love 下的本地图片，不依赖外链） */
  cover: string
  /** 后台发布的记录带服务端状态；预置数据无此字段 */
  status?: string
}

export const loveMeta = {
  /** 等待相遇计时的起点，仅用于倒计时，不再代表任何恋爱关系 */
  startDate: '2023-05-20',
  partner: '待寻找',
  city: '西安 · 重庆',
  motto: '一个人也很好，一个人也在认真生活。',
}

export const loveRecords: LoveRecord[] = [
  {

    id: 'l2',
    cover: '/images/love/l2.jpg',
    date: '2023-09-17',
    title: '一个人吃重庆小面，点了特辣',
    desc: '老板问我几位，我说一位。辣到眼泪汪汪还是吃完了，没人监督的时候，反而更敢点特辣。',
    type: '日常',
    place: '西安 · 万州面馆',
    color: 'rgb(var(--c-coral))',
    icon: 'coffee',
  },
  {
    id: 'l3',
    cover: '/images/love/l3.jpg',
    date: '2024-02-14',
    title: '给自己写了一箱「时间胶囊」',
    desc: '365 张纸条，每天抽一张。抽到的第一张写着「今天也要好好吃饭，好好等一个人」。',
    type: '惊喜',
    place: '西安 · 未央',
    color: 'rgb(var(--c-lime))',
    icon: 'gift',
  },
  {

    id: 'l5',
    cover: '/images/love/l5.jpg',
    date: '2024-11-03',
    title: '和自己的拖延症较了一次劲',
    desc: '说好十一点睡，结果熬到两点。第二天在备忘录里写：「不熬夜，先吃饭，再写代码。」',
    type: '成长',
    place: '西安 · 实验室',
    color: 'rgb(var(--c-sky))',
    icon: 'sun',
  },
  {
    id: 'l6',
    cover: '/images/love/l6.jpg',
    date: '2025-05-01',
    title: '重庆 · 回外婆家吃了一顿饭',
    desc: '外婆塞给我一大袋腊肉，我一路抱回西安，说这是「通关文牒」。',
    type: '旅行',
    place: '重庆 · 万州',
    color: 'rgb(var(--c-coral))',
    icon: 'plane',
  },
  {
    id: 'l7',
    cover: '/images/love/l7.jpg',
    date: '2025-09-10',
    title: '读研开学，把工位贴满便签',
    desc: '每张便签一句「代码写不出来就先吃饭」。现在还在我显示器下面贴着。',
    type: '日常',
    place: '西安 · 陕科大',
    color: 'rgb(var(--c-lime))',
    icon: 'heart',
  },
  {
    id: 'l8',
    cover: '/images/love/l8.jpg',
    date: '2026-05-20',
    title: '把这份作品集当成给自己的礼物',
    desc: '这个网站做出来了。比花好，因为它能一直更新，也替我记着那些还在等的事。',
    type: '惊喜',
    place: '西安',
    color: 'rgb(var(--c-rose))',
    icon: 'gift',
  },
]

export const loveStats = [
  { label: '等待相遇', value: '1282', unit: '天' },
  { label: '期待见面', value: '∞', unit: '次' },
  { label: '想去的地方', value: '11', unit: '座城市' },
  { label: '未来的合影', value: '待定', unit: '' },
]

export type Moment = {
  id: string
  time: string
  text: string
  place?: string
  likes: number
  comments: { user: string; text: string }[]
  accent: string
  /** 后台发布的媒体：label 为 http(s) 直链或站内 / 路径；poster 为视频封面，caption 为可选说明 */
  media: { label: string; kind: 'photo' | 'note' | 'code' | 'video'; poster?: string; caption?: string }[]
  tags: string[]
  /** 后台发布的动态带服务端状态；预置数据无此字段 */
  status?: string
}

export const moments: Moment[] = [
  {
    "id": "moment-match-01",
    "time": "2026-01-24",
    "text": "选手证拿到手那一刻，路演稿还在改第 8 版。\n站在台下看别人讲的时候，脑子里全是「我们的 demo 能不能撑住」。轮到自己，反而安静了。\n把麦克风握稳，开始讲。",
    "place": "成都 · 高新区",
    "likes": 128,
    "comments": [
      {
        "user": "小羊",
        "text": "海报前这张站得好直，紧张吧哈哈"
      },
      {
        "user": "老陈",
        "text": "第 8 版还改，你们是真卷"
      },
      {
        "user": "阿哲",
        "text": "讲得稳！我在下面听着都没敢拍照"
      }
    ],
    "accent": "rgb(var(--c-blue))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-13-09.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 07 / 29"
      },
      {
        "label": "/images/比赛/0.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 01 / 29"
      },
      {
        "label": "/images/比赛/1.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 02 / 29"
      }
    ],
    "tags": [
      "黑客松",
      "路演",
      "现场"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-02",
    "time": "2026-01-24",
    "text": "路演区从白天排到晚上，AI 赛道的展板一块挨着一块。\n我们那块牌子立在过道口，来回路过的人比想象中多。有人停下来问了一句「你们这个真跑起来了？」——那一刻比拿到名次还开心。",
    "place": "成都 · 路演区",
    "likes": 96,
    "comments": [
      {
        "user": "小羊",
        "text": "过道口那个位置人流确实大，选得好"
      },
      {
        "user": "阿哲",
        "text": "被问「真跑起来了」说明 demo 够直观"
      }
    ],
    "accent": "rgb(var(--c-sky))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-29-50.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 08 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-29-57.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 09 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-42-52.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 20 / 29"
      }
    ],
    "tags": [
      "黑客松",
      "路演",
      "展台"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-03",
    "time": "2026-01-25",
    "text": "AI × Connection Collection（叠加场）。\n全国总决赛的舞台比预想的大，屏幕上我们的名字滚过去的时候，队友在后台给我发了个「看见了」。\n有些瞬间，值得单独留一张。",
    "place": "成都 · 主会场",
    "likes": 214,
    "comments": [
      {
        "user": "小羊",
        "text": "大屏上那行字我放大看了三遍"
      },
      {
        "user": "老陈",
        "text": "叠加场这个主题起得妙"
      },
      {
        "user": "阿哲",
        "text": "后台那句「看见了」才是重点"
      }
    ],
    "accent": "rgb(var(--c-grape))",
    "media": [
      {
        "label": "/images/比赛/20260124-155837.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 04 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-33-55.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 10 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-43-09.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 21 / 29"
      }
    ],
    "tags": [
      "黑客松",
      "决赛",
      "合影"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-04",
    "time": "2026-01-25",
    "text": "最佳时间实践奖（软件赛道）。\n评委念到我们队名的时候愣了一下，然后才反应过来是奖金那个奖。四个人上台，奖杯举得歪歪扭扭。\n浙江大学计算机创新技术研究院的那面墙，也顺手拍了。",
    "place": "成都 · 颁奖台",
    "likes": 356,
    "comments": [
      {
        "user": "小羊",
        "text": "举杯那张别删，歪得很有纪念意义"
      },
      {
        "user": "老陈",
        "text": "恭喜！奖金够换个新键盘了"
      },
      {
        "user": "阿哲",
        "text": "软件赛道第一名，实至名归"
      }
    ],
    "accent": "rgb(var(--c-coral))",
    "media": [
      {
        "label": "/images/比赛/20260124-155819.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 03 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-34-47.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 14 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-06-04.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 05 / 29"
      }
    ],
    "tags": [
      "获奖",
      "黑客松",
      "合影"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-05",
    "time": "2026-01-25",
    "text": "奖金池真的摆在屏幕上：五万、三万、一万。\n后台金额跳出来那一刻，我盯着看了几秒——不是因为数字，是因为想起半个月前还在为第一个能跑的 demo 熬到凌晨。\n慢一点也没关系，真的。",
    "place": "成都 · 颁奖台",
    "likes": 289,
    "comments": [
      {
        "user": "小羊",
        "text": "这句话比奖金更值钱"
      },
      {
        "user": "老陈",
        "text": "从第一个 demo 到现在，一路看着过来的"
      },
      {
        "user": "阿哲",
        "text": "慢一点也没关系，记下了"
      }
    ],
    "accent": "rgb(var(--c-lime))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-06-54.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 06 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-41-20.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 19 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-34-08.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 11 / 29"
      }
    ],
    "tags": [
      "复盘",
      "黑客松",
      "深夜"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-06",
    "time": "2026-11-17",
    "text": "从浙大的石头走到科大讯飞的园区，中间隔着一整个下午。\nWaytoAGI 的门口贴着签到码，扫完才发现里面坐满了人。\n这座城市对 AI 的热情，不用介绍，走进去就知道了。",
    "place": "杭州 · 浙江大学",
    "likes": 142,
    "comments": [
      {
        "user": "老陈",
        "text": "浙大那块石头每次路过都想拍"
      },
      {
        "user": "小羊",
        "text": "科大讯飞园区看着好气派"
      }
    ],
    "accent": "rgb(var(--c-sky))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-34-36.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 13 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-34-23.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 12 / 29"
      },
      {
        "label": "/images/比赛/微信图片_2026-11-17_223343_421.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 25 / 29"
      }
    ],
    "tags": [
      "现场",
      "AI",
      "杭州"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-07",
    "time": "2026-11-17",
    "text": "初芯 OPC 的发布场，讲的是动漫赛事和 AI 的结合。\n横店学院那块 OPC 社区的牌子立在绿植后面，阿里中心的标识在另一头。\n一个下午走完两条街，笔记记了整整三页。",
    "place": "杭州 · 未来科技城",
    "likes": 88,
    "comments": [
      {
        "user": "阿哲",
        "text": "三页笔记，回去得整理成文章"
      },
      {
        "user": "小羊",
        "text": "绿植那张构图好看"
      }
    ],
    "accent": "rgb(var(--c-grape))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-35-32.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 15 / 29"
      },
      {
        "label": "/images/比赛/微信图片_2026-11-17_224840_371.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 29 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-40-55.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 17 / 29"
      }
    ],
    "tags": [
      "现场",
      "AI",
      "分享"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-08",
    "time": "2026-11-17",
    "text": "QCon 的展台扫了一圈，Aicon 的蓝色立牌在角落里很显眼。\n北京中关村科创区的那块牌子也拍了——AI 的故事，从南到北都在讲。\n杭州的城市大屏亮起来的时候，一天刚好结束。",
    "place": "杭州 · 会展中心",
    "likes": 76,
    "comments": [
      {
        "user": "老陈",
        "text": "QCon 那排立牌信息量很大"
      },
      {
        "user": "小羊",
        "text": "城市大屏这张当封面吧"
      }
    ],
    "accent": "rgb(var(--c-blue))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-44-45.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 22 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-41-01.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 18 / 29"
      },
      {
        "label": "/images/比赛/微信图片_2026-11-17_223551_473.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 26 / 29"
      }
    ],
    "tags": [
      "现场",
      "技术",
      "杭州"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-09",
    "time": "2026-11-18",
    "text": "散场前的大合影，一百多号人挤在台前。\n看台上的灯还亮着，桌上的矿泉水喝了一半， venue 的地毯被踩得有点乱。\n喜欢这种时刻——所有人都在，谁都不用急着走。",
    "place": "杭州 · 主会场",
    "likes": 167,
    "comments": [
      {
        "user": "阿哲",
        "text": "能在人群里找到自己吗哈哈"
      },
      {
        "user": "小羊",
        "text": "这种大合影最有纪念感了"
      }
    ],
    "accent": "rgb(var(--c-coral))",
    "media": [
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-35-38.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 16 / 29"
      },
      {
        "label": "/images/比赛/微信图片_2026-11-17_224211_452.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 28 / 29"
      },
      {
        "label": "/images/比赛/Snipaste_2026-11-17_22-49-37.png",
        "kind": "photo",
        "caption": "比赛现场 SNAP 23 / 29"
      }
    ],
    "tags": [
      "现场",
      "合影",
      "黑客松"
    ],
    "status": "published"
  },
  {
    "id": "moment-match-10",
    "time": "2026-11-19",
    "text": "XI-HACK 2026，校物成器。\n开幕那天红色大屏亮起来，收官时又回到这张最佳的合影——一个圈刚好画完。\n把最好的一张再放一次，当作这一季的句号。下一场见。",
    "place": "杭州 · 收官日",
    "likes": 198,
    "comments": [
      {
        "user": "小羊",
        "text": "闭环了，这张确实值得再发一次"
      },
      {
        "user": "老陈",
        "text": "校物成器，这个主题记下了"
      },
      {
        "user": "阿哲",
        "text": "下一场继续组队"
      }
    ],
    "accent": "rgb(var(--c-lime))",
    "media": [
      {
        "label": "/images/比赛/微信图片_2026-11-17_221830_110.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 24 / 29"
      },
      {
        "label": "/images/比赛/微信图片_2026-11-17_224032_903.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 27 / 29"
      },
      {
        "label": "/images/比赛/20260124-155819.jpg",
        "kind": "photo",
        "caption": "比赛现场 SNAP 03 / 29"
      }
    ],
    "tags": [
      "收官",
      "黑客松",
      "复盘"
    ],
    "status": "published"
  }
];

export type Trip = {
  id: string
  city: string
  spot: string
  lon: number
  lat: number
  date: string
  days: number
  companion: string
  note: string
  tag: string
  color: string
  size: 'lg' | 'md' | 'sm'
  /** 真实照片：站内 /images/travel/*.webp 或后台直传地址；缺省时前台回落同色系占位图形 */
  cover?: string
  /** 该城市相册的其余照片（放大弹窗内可切换查看） */
  photos?: string[]
  /** 后台发布的记录带服务端状态；预置数据无此字段 */
  status?: string
}

export const trips: Trip[] = [
  { id: 't1', city: '西安', spot: '大雁塔 · 大唐不夜城', lon: 108.96, lat: 34.22, date: '2026.09.02', days: 1, companion: '自己', note: '骑行 42km 的终点，日落把塔身染成橘色。', tag: '城市漫游', color: 'rgb(var(--c-coral))', size: 'lg', cover: '/images/travel/t1.webp', photos: ['/images/旅行/运动/微信图片_2026-11-17_223856_397.jpg', '/images/旅行/运动/微信图片_2026-11-17_223919_343.jpg', '/images/旅行/运动/微信图片_2026-11-17_223923_004.jpg'] },
  { id: 't2', city: '重庆', spot: '万州 · 长江边', lon: 108.4, lat: 30.8, date: '2025.05.01', days: 5, companion: '小羊', note: '带她回家吃外婆做的饭，江风把她的头发吹得很乱。', tag: '家乡', color: 'rgb(var(--c-lime))', size: 'lg', cover: '/images/travel/t2.webp' },
  { id: 't3', city: '成都', spot: '东安湖体育公园', lon: 104.07, lat: 30.57, date: '2024.07.21', days: 3, companion: '小羊', note: '第一场演唱会，副歌的时候她哭了。', tag: '演唱会', color: 'rgb(var(--c-grape))', size: 'md' },
  { id: 't4', city: '杭州', spot: '西湖 · 断桥', lon: 120.05, lat: 30.35, date: '2026.09.17', days: 4, companion: 'OPC 同行', note: '分享完第二天早起绕湖跑了一圈，雾很大。', tag: '出差', color: 'rgb(var(--c-sky))', size: 'md' },
  { id: 't5', city: '长沙', spot: '马栏山视频文创园', lon: 113.03, lat: 28.22, date: '2026.08.08', days: 3, companion: '队友', note: '决赛前夜在便利店改 PPT 到两点。', tag: '黑客松', color: 'rgb(var(--c-rose))', size: 'md' },
  { id: 't6', city: '北京', spot: '798 艺术区', lon: 116.49, lat: 39.98, date: '2026.01.01', days: 4, companion: '小羊', note: '跨年黑客松拿了最佳实践奖，奖金请她吃了顿好的。', tag: '跨年', color: 'rgb(var(--c-blue))', size: 'md' },
  { id: 't7', city: '南京', spot: '阿里中心 · 建邺', lon: 118.73, lat: 32.00, date: '2026.06.14', days: 3, companion: '队友', note: '路演完在秦淮河边走了很久。', tag: '黑客松', color: 'rgb(var(--c-lime))', size: 'sm', cover: '/images/travel/t7.webp' },
  { id: 't8', city: '上海', spot: '张江科学城', lon: 121.4, lat: 31.15, date: '2026.05.25', days: 4, companion: '团队', note: '星火 OPC 决赛，第一次在投资人面前讲收费模型。', tag: '决赛', color: 'rgb(var(--c-coral))', size: 'md', cover: '/images/travel/t8.webp', photos: ['/images/旅行/上海/微信图片_2026-11-17_223606_834.jpg', '/images/旅行/上海/微信图片_2026-11-17_223616_368.jpg', '/images/旅行/上海/微信图片_2026-11-17_223813_635.jpg'] },
  { id: 't9', city: '深圳', spot: '南山区 · 深圳湾', lon: 113.93, lat: 22.53, date: '2025.12.12', days: 3, companion: '自己', note: '看海的时候想通了一个架构问题。', tag: '灵感', color: 'rgb(var(--c-sky))', size: 'sm' },
  { id: 't10', city: '厦门', spot: '鼓浪屿', lon: 117.95, lat: 24.5, date: '2024.08.02', days: 4, companion: '小羊', note: '岛上没有车，走了两万步，吃了三碗沙茶面。', tag: '旅行', color: 'rgb(var(--c-rose))', size: 'md' },
  { id: 't11', city: '乌鲁木齐', spot: '天山天池', lon: 88.13, lat: 43.88, date: '2023.08.10', days: 7, companion: '家人', note: '本科毕业旅行，海拔 1900 米的风很干净。', tag: '毕业旅行', color: 'rgb(var(--c-lime))', size: 'sm' },
]

export type Track = {
  id: string
  title: string
  artist: string
  album: string
  duration: number
  mood: string
  color: string
  lyric: string[]
  bars: number[]
  /** 真实音频：后台直传后的站内地址（/api/files/download-by-id/:id）；缺省时播放器标注「试听暂缺」 */
  src?: string
  /** 唱片封面：站内路径或后台直传地址；缺省时用 Plate 图案 */
  cover?: string
  /** 后台发布的曲目带服务端状态；预置数据无此字段 */
  status?: string
}

export const playlist: Track[] = [
  {
    id: 'p1',
    title: '橘色落日',
    artist: '房东的猫',
    album: '云烟成雨',
    duration: 245,
    mood: '写代码时的背景',
    color: 'rgb(var(--c-coral))',
    lyric: ['风把云吹成一条河', '我把今天写完一半', '剩下的留给明天', '留给落日和你说晚安'],
    bars: [18, 34, 52, 40, 66, 48, 72, 30, 58, 44, 68, 38],
  },
  {
    id: 'p2',
    title: 'Midnight Commit',
    artist: 'Lofi Dev',
    album: 'Deploy at 3am',
    duration: 198,
    mood: '凌晨跑评测',
    color: 'rgb(var(--c-grape))',
    lyric: ['build passed in the dark', 'the logs are singing low', 'one more test to go', 'then I let the server go'],
    bars: [24, 46, 30, 62, 38, 54, 26, 70, 34, 58, 42, 64],
  },
  {
    id: 'p3',
    title: '长安夜骑',
    artist: '陈鸿宇',
    album: '一如年少模样',
    duration: 262,
    mood: '夜骑 42km',
    color: 'rgb(var(--c-lime))',
    lyric: ['城墙的影子被灯拉长', '风从钟楼吹到浐灞', '我踩着 pedal 数着里程', '把这座城读了一遍'],
    bars: [52, 30, 68, 44, 60, 36, 74, 48, 56, 32, 66, 40],
  },
  {
    id: 'p4',
    title: '异地信号',
    artist: '落日飞车',
    album: 'Cassa Nova',
    duration: 231,
    mood: '想她的时候',
    color: 'rgb(var(--c-rose))',
    lyric: ['一千一百公里的距离', '被一句晚安折叠起来', '你的呼吸有点延迟', '但心跳没有'],
    bars: [36, 58, 44, 70, 28, 52, 40, 66, 46, 60, 34, 72],
  },
  {
    id: 'p5',
    title: 'Token 雨',
    artist: 'Yat Yat',
    album: 'Context Window',
    duration: 214,
    mood: '调 Harness',
    color: 'rgb(var(--c-blue))',
    lyric: ['上下文在下雨', '我把窗口开得很小', '只留下最重要的那一行', '然后让它自己跑'],
    bars: [64, 40, 56, 28, 72, 46, 62, 34, 68, 42, 58, 30],
  },
  {
    id: 'p6',
    title: '外婆的灶台',
    artist: '野孩子',
    album: '黄河谣',
    duration: 289,
    mood: '想家的时候',
    color: 'rgb(var(--c-surface-2))',
    lyric: ['灶上的水一直开着', '腊肉的味道穿过院子', '她说多吃一点', '回去就吃不到了'],
    bars: [30, 44, 58, 36, 52, 66, 40, 56, 48, 62, 34, 50],
  },
]
