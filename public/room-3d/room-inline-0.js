
window.SITE = {
  "name": "魏云潇",
  "brand": "WYX·LAB",
  "brandTag": "ai studio",
  "scene": "studio",
  "base": "grass",
  "theme": {
    "accent": "#E2434F",
    "ink": "#1C2342",
    "lime": "#D6F04F",
    "sky": "#CBD7EA",
    "paper": "#FFFDF9"
  },
  "hero": {
    "hi": "hi，我是魏云潇，欢迎来我的 AI 工作室 ↘",
    "title": "把想法，\u003cmark>做成\u003c/mark>能上线的 AI。",
    "sub": "信息与通信工程硕士在读，专注大模型、多模态与智能体。做过能上线的产品，也拿过一些黑客松奖。点一点房间里的东西，每一件都藏着一段故事。",
    "primary": {
      "text": "看看我的作品 →",
      "go": "works"
    },
    "secondary": {
      "text": "先认识我",
      "go": "about"
    }
  },
  "avatar": {
    "skin": "#F6DDD2",
    "hair": "#2A2238",
    "top": "#2B3563",
    "bottom": "#1C2342",
    "style": "pants",
    "accessory": "glasses",
    "lines": [
      "欢迎来到我的工作室～",
      "点点桌上的东西，每一件都是一个板块",
      "右下角可以问我的 AI 分身任何问题",
      "深夜也在这儿跑实验。"
    ]
  },
  "modules": [
    {
      "id": "about",
      "type": "about",
      "label": "关于",
      "en": "about",
      "style": "profile",
      "title": "你好，我是魏云潇",
      "subtitle": "Building AI that ships.",
      "data": {
        "photo": "",
        "bio": "信息与通信工程硕士在读，方向是多模态 AI 与大模型应用。我喜欢把一个模糊的想法，一路做到能上线、能被评测、能被人用起来的产品——从 RAG 知识库、Multi-Agent 协同，到多模态微调和 LLM-as-Judge 评测。",
        "stickers": [
          [
            "LLM",
            "大模型算法"
          ],
          [
            "Agent",
            "多智能体"
          ],
          [
            "10+",
            "场黑客松"
          ],
          [
            "2.3w",
            "科技自媒体粉丝"
          ]
        ],
        "profile": [
          [
            "方向",
            "大模型 · 多模态 · 智能体"
          ],
          [
            "在读",
            "信息与通信工程 硕士（2028 届）"
          ],
          [
            "常驻",
            "西安"
          ],
          [
            "在做",
            "能上线的 AI 产品与评测中台"
          ]
        ],
        "badges": [
          "AI 算法实习",
          "独立上线 7 款 AI 产品",
          "开源 20+ 项目",
          "常驻西安"
        ],
        "toolbox": [
          "Python",
          "PyTorch",
          "LangGraph",
          "CrewAI",
          "RAG",
          "LoRA / MoE-LoRA",
          "FastAPI",
          "Spring Boot",
          "React",
          "Vercel"
        ]
      }
    },
    {
      "id": "journey",
      "type": "journey",
      "label": "经历",
      "en": "experience",
      "style": "book",
      "title": "我走过的路",
      "subtitle": "Chapters.",
      "lede": "从通信工程到多模态 AI，每一段经历都是一章。点目录或翻页看看。",
      "data": {
        "items": [
          {
            "org": "字节跳动\n抖音电商",
            "yr": "2025.4 – 2025.9",
            "title": "AI 大模型应用开发 · 实习",
            "pic": "chat",
            "pts": [
              "搭建「文档切片-索引-匹配-溯源」RAG 工作流，双路召回 + RRF 融合，检索命中率提升至 92%",
              "基于 CrewAI 实现「意图识别 → 客服执行」Multi-Agent 协同，按 knowledge / order / chat 三类意图路由工具调用",
              "开发图片 / 视频解析与语音 ASR 多模态输入模块，支持多轮对话、上下文记忆与 SSE 流式输出",
              "自研 4 维 RAGAS 评测脚本，约 200 条评测集 + LLM-as-Judge，Recall@5 从 0.72 提升到 0.93"
            ],
            "note": "RAG · Multi-Agent · 多模态 · 评测"
          },
          {
            "org": "陕西科技大学",
            "yr": "2025.09 – 2028.07",
            "title": "硕士 · 信息与通信工程（多模态 AI）",
            "pic": "school",
            "pts": [
              "主修机器学习、深度学习、计算机视觉、自然语言处理、智能语音处理等课程",
              "研究方向：多模态 AI 与微表情识别，KAMER 方案 ICCV 2027 在投",
              "校外实践：NVIDIA 中国开发者黑客松决赛、WAIC 世界人工智能大会项目路演"
            ],
            "note": "多模态 AI · 科研 · 黑客松"
          },
          {
            "org": "西安科技大学",
            "yr": "2021.09 – 2025.07",
            "title": "本科 · 通信工程（国家特色专业）",
            "pic": "school",
            "pts": [
              "综测排名 1/193，获国家励志奖学金、校一等奖学金等 12 项荣誉",
              "软件创新实验室成员；字节跳动工程训练营、腾讯未来产品及 AI 全栈训练营优秀学员",
              "科技竞赛国奖 9 项、省奖 15 项、校奖 27 项"
            ],
            "note": "通信工程 · 竞赛 · 实验室"
          }
        ],
        "cases": [
          {
            "t": "从 RAG 到 Multi-Agent：一次生产级智能客服的搭建复盘",
            "org": "字节跳动 · 抖音电商",
            "tags": [
              "RAG",
              "Agent",
              "评测"
            ],
            "bg": "#AFC3E6",
            "pic": "chat",
            "article": 0
          }
        ]
      }
    },
    {
      "id": "works",
      "type": "works",
      "label": "作品",
      "en": "works",
      "style": "bento",
      "title": "我做过的东西",
      "subtitle": "Selected works.",
      "lede": "从生产级 AI 应用到科研成果，都是我亲手做过、跑过的东西。",
      "data": {
        "items": [
          {
            "kind": "image",
            "shape": "feature",
            "src": "",
            "type": "AIGC · 全栈",
            "bg": "#FFE3CF",
            "t": "跨境电商 AIGC 带货视频平台",
            "d": "从选品、分镜到数字人口播与多轨剪辑，一条链路把商品做成带货视频；已上线运行，累计 379 位注册用户。",
            "tags": [
              "Multi-Agent",
              "Seedance",
              "React",
              "付费闭环"
            ],
            "note": "↗ 上海星火 OPC 决赛第一名"
          },
          {
            "kind": "image",
            "src": "",
            "type": "Agent · 科研",
            "bg": "#E9DDF5",
            "t": "Harness 多智能体科研 AI 工作台",
            "d": "8 类 Agent 对话模式 + 5 类专家合议评审 + arXiv / OpenAlex 文献研读，把科研流程拆成可追溯的 Agent。",
            "tags": [
              "FastAPI",
              "Multi-Agent",
              "MCP",
              "RAG"
            ],
            "note": "↗ CSDN Agent 赛道全国第二"
          },
          {
            "kind": "image",
            "src": "",
            "type": "评测 · RSI",
            "bg": "#1C2342",
            "dark": true,
            "t": "Agent & RSI 自进化评测中台",
            "d": "覆盖 RAG / Agent / 多轮对话三类场景的评测与 A/B 盲测，构建「失败归因 → 优化提案 → 影子回归 → 验收写回」闭环。",
            "tags": [
              "LLM-as-Judge",
              "A/B 盲测",
              "RSI"
            ],
            "note": "↗ 字节 TRAE AI 决赛 Top 1.3%"
          },
          {
            "kind": "image",
            "src": "",
            "type": "大模型微调",
            "bg": "#DDEFE4",
            "t": "Qwen3-VL 多模态 LoRA 微调与部署",
            "d": "4.44B 模型 4-bit 双量化 + 自研 MoE-LoRA 层，单卡复现；PyQt5 交付 3 套可运行推理界面。",
            "tags": [
              "Qwen3-VL",
              "LoRA",
              "MoE-LoRA",
              "PyQt5"
            ],
            "note": "↗ 阿里云天池数据算法赛"
          },
          {
            "kind": "image",
            "src": "",
            "type": "科研 · CCF-A",
            "bg": "#F9C6CC",
            "t": "KAMER 微表情识别",
            "d": "光流特征 + 多智能体知识增强，在识别、可解释、系统三层形成闭环；UAR 88.45%、ACC 90.25%。",
            "tags": [
              "微表情",
              "多模态",
              "ICCV 2027 在投"
            ],
            "note": "↗ 学生一作"
          },
          {
            "kind": "image",
            "src": "",
            "type": "多模态 · 医疗",
            "bg": "#AFC3E6",
            "t": "数字医生 · 心理健康平台",
            "d": "文本 + 语音 + 微表情多模态情绪评估，联动手环生理数据，输出个性化健康报告；软著与发明专利 2 项。",
            "tags": [
              "多模态",
              "情感计算",
              "软硬件"
            ],
            "note": "↗ AI 黑客松西安交大站第一名"
          }
        ]
      }
    },
    {
      "id": "products",
      "type": "products",
      "label": "产品",
      "en": "projects",
      "style": "carousel",
      "title": "我做到上线的产品",
      "subtitle": "Things I ship.",
      "data": {
        "items": [
          {
            "t": "跨境电商 AIGC 带货视频平台",
            "type": "AI 全栈产品",
            "desc": "全球选品、Agent 创作区、多轨剪辑、数字人口播与三级付费闭环，已上线运行。",
            "url": "",
            "bg": "#E2434F",
            "fg": "#FFFDF9",
            "ic": "film"
          },
          {
            "t": "科研 AI 工作台",
            "type": "Agent 产品",
            "desc": "8 大对话模式、5 类专家评审、arXiv 文献研读与 3D 引用图谱。",
            "url": "",
            "bg": "#1C2342",
            "fg": "#D6F04F",
            "ic": "flask"
          },
          {
            "t": "Agent & RSI 评测中台",
            "type": "评测工具",
            "desc": "RAG / Agent / 多轮对话三类评测 + A/B 盲测 + 自进化闭环。",
            "url": "",
            "bg": "#D6F04F",
            "fg": "#1C2342",
            "ic": "chart"
          },
          {
            "t": "Qwen3-VL LoRA 桌面工具",
            "type": "大模型微调",
            "desc": "4-bit 量化 + MoE-LoRA 训练脚本与 PyQt5 推理界面，单卡可复现。",
            "url": "",
            "bg": "#AFC3E6",
            "fg": "#1C2342",
            "ic": "code"
          }
        ]
      }
    },
    {
      "id": "articles",
      "type": "articles",
      "label": "文章",
      "en": "writing",
      "style": "list",
      "title": "写下来的东西",
      "subtitle": "Notes & guides.",
      "data": {
        "items": [
          {
            "title": "面向科研场景的 AI 大模型与智能体原理与实践指南",
            "summary": "3 个案例项目，覆盖大模型与 Agent 基础原理、Vibe Coding 教学、GPU 环境配置与科研提效。杭州初芯 OPC 嘉宾分享，7.9w 播放。",
            "date": "2026",
            "readTime": "系列课程",
            "tags": [
              "大模型",
              "Agent",
              "科研"
            ],
            "content": [
              "这是我在杭州初芯 OPC 做的原创分享，围绕「科研场景怎么真正用上大模型与 Agent」展开。",
              "## 课程结构",
              "- 大模型与 Agent 的基础原理\n- Vibe Coding 与 GPU 环境配置\n- 从选题、实验到投稿的 AI 提效链路",
              "完整讲义与案例整理中，之后的版本会补上每一节的实操步骤。"
            ]
          },
          {
            "title": "FDE 教程合集：89 篇原创 AI 工程笔记",
            "summary": "持续更新的 FDE（Forward Deployed Engineer）方向教程，覆盖 RAG、Agent、评测与上线部署。",
            "date": "2026",
            "readTime": "合集",
            "tags": [
              "FDE",
              "RAG",
              "Agent"
            ],
            "content": [
              "把过去一年做项目时踩过的坑，整理成可以复用的教程。",
              "## 主要主题",
              "- RAG 知识库：切片、双路召回、RRF 融合与溯源\n- Multi-Agent：意图路由、工具调用与协作\n- 评测：RAGAS、LLM-as-Judge 与人工校准",
              "更多篇目会陆续补充到网站上。"
            ]
          },
          {
            "title": "10+ 场黑客松之后，我学到的三件事",
            "summary": "从西安交大到北京跨年，从 CSDN Agent 赛道到字节 TRAE 决赛：关于选题、Demo 和队友的复盘。",
            "date": "2026",
            "readTime": "6 分钟",
            "tags": [
              "黑客松",
              "复盘"
            ],
            "content": [
              "线下黑客松参加 10 次以上，最大的收获不是奖，而是学会在 48 小时里做取舍。",
              "## 一、选题要小",
              "能在一屏内讲清楚的价值，才可能在路演里讲清楚。",
              "## 二、Demo 比 PPT 重要",
              "让评委亲手点一次，比十页架构图更有说服力。",
              "## 三、找互补的队友",
              "算法、工程、表达，至少各有一个。"
            ]
          }
        ]
      }
    },
    {
      "id": "hobbies",
      "type": "hobbies",
      "label": "爱好",
      "en": "hobbies",
      "style": "bento",
      "title": "工作之外",
      "subtitle": "Off the clock.",
      "lede": "跑黑客松、写开源教程、做科技自媒体，也跟着比赛去了不少城市。每张卡片都能玩一下 ↓",
      "data": {
        "items": [
          {
            "t": "AI 黑客松",
            "en": "hackathons",
            "d": "10+ 场线下黑客松，把想法在 48 小时里做成 Demo。",
            "c": "#1C2342",
            "dark": true,
            "wide": true,
            "i": "spark",
            "widget": "radar",
            "points": [
              [
                "选题",
                "先找一个一屏能讲清楚的价值"
              ],
              [
                "Demo",
                "让评委亲手点一次比讲架构有用"
              ],
              [
                "队友",
                "算法、工程、表达至少各一个"
              ],
              [
                "复盘",
                "每场结束记下三个可以复用的点"
              ]
            ]
          },
          {
            "t": "AIGC 创作",
            "en": "make with AI",
            "d": "抽一张创作灵感，把图文和视频的想法先画出来。",
            "c": "#EEF8C9",
            "i": "wand",
            "widget": "gacha"
          },
          {
            "t": "开源与分享",
            "en": "open source",
            "d": "20+ 原创开源项目，把踩过的坑写成教程。",
            "c": "#E2E9F6",
            "i": "code",
            "widget": "typewriter",
            "lines": [
              "把踩过的坑，写成别人能复用的教程。",
              "开源 20+ 个项目，持续更新中。",
              "写完一篇，比讲十遍更清楚。"
            ]
          },
          {
            "t": "科技自媒体",
            "en": "creator",
            "d": "2.3w 粉，89 篇 FDE 教程，累计浏览 15w+。",
            "c": "#F9C6CC",
            "i": "pen",
            "widget": "typewriter",
            "lines": [
              "2.3w 粉丝，89 篇 FDE 教程。",
              "把复杂的 AI 工程，讲成人话。",
              "图文、视频、课程，都试过一遍。"
            ]
          },
          {
            "t": "旅行",
            "en": "travel",
            "d": "跟着黑客松去过的城市，都盖了一个章。",
            "c": "#FFE3CF",
            "i": "pin",
            "widget": "stamps",
            "go": "travel"
          }
        ]
      }
    },
    {
      "id": "travel",
      "type": "travel",
      "label": "足迹",
      "en": "travels",
      "style": "map",
      "title": "走过的地方",
      "subtitle": "Places I've been.",
      "data": {
        "home": "西安",
        "cities": [
          {
            "name": "西安",
            "lat": 34.34,
            "lng": 108.94,
            "note": "大本营 · 读书和跑实验的地方。"
          },
          {
            "name": "北京",
            "lat": 39.9,
            "lng": 116.4,
            "note": "字节实习 · 跨年黑客松。"
          },
          {
            "name": "上海",
            "lat": 31.23,
            "lng": 121.47,
            "note": "星火 OPC 决赛 · 超级个体。"
          },
          {
            "name": "杭州",
            "lat": 30.27,
            "lng": 120.16,
            "note": "环球黑客松 · 初芯 OPC 分享。"
          },
          {
            "name": "南京",
            "lat": 32.06,
            "lng": 118.8,
            "note": "阿里中心 AI 黑客松。"
          },
          {
            "name": "长沙",
            "lat": 28.23,
            "lng": 112.94,
            "note": "CSDN Agent 赛道决赛。"
          },
          {
            "name": "乌镇",
            "lat": 30.63,
            "lng": 120.47,
            "note": "世界互联网大会 · 直通乌镇决赛。"
          }
        ]
      }
    },
    {
      "id": "contact",
      "type": "contact",
      "label": "联系",
      "en": "say hi",
      "style": "letter",
      "title": "写封信给我",
      "subtitle": "Say hi.",
      "data": {
        "greeting": "你好！\n我是魏云潇，正在找 AI 大模型 / 智能体算法实习。\n聊项目、聊合作，或者只想打个招呼，都欢迎写信给我。",
        "email": "wyxcode@qq.com",
        "social": [
          {
            "t": "微信",
            "h": "wyx200265",
            "d": "最快找到我",
            "u": "",
            "bg": "#07C160",
            "fg": "#fff",
            "icon": "微信"
          },
          {
            "t": "GitHub",
            "h": "待补充",
            "d": "开源项目与代码",
            "u": "",
            "bg": "#2B3563",
            "fg": "#fff",
            "icon": "GH"
          },
          {
            "t": "小红书",
            "h": "待补充",
            "d": "AI 教程与日常",
            "u": "",
            "bg": "#FF2442",
            "fg": "#fff",
            "icon": "小红书"
          }
        ]
      }
    },
    {
      "id": "chat",
      "type": "chat",
      "label": "和我聊聊",
      "en": "chat",
      "nav": false,
      "object": false,
      "title": "魏云潇的 AI 分身",
      "subtitle": "Ask me anything.",
      "data": {
        "endpoint": "",
        "hello": "嗨！我是魏云潇的 AI 分身，可以问我做过什么、会哪些技术，或者怎么联系我～",
        "suggestions": [
          "你是谁？",
          "你做过什么项目？",
          "字节那段实习做了什么？",
          "怎么联系你？"
        ],
        "qa": [
          {
            "k": [
              "你是谁",
              "介绍",
              "自己"
            ],
            "a": "我是魏云潇，信息与通信工程硕士在读，方向是大模型、多模态与智能体。平时喜欢把想法做成能上线的 AI 产品。",
            "go": "about"
          },
          {
            "k": [
              "项目",
              "作品",
              "做过什么"
            ],
            "a": "做过跨境电商 AIGC 带货视频平台、多智能体科研工作台、Agent 评测中台，也做过 Qwen3-VL 微调和微表情识别研究。",
            "go": "works"
          },
          {
            "k": [
              "字节",
              "实习",
              "抖音"
            ],
            "a": "2025 年 4 到 9 月在字节跳动抖音电商做 AI 大模型应用开发，搭了 RAG 知识库、Multi-Agent 协同、多模态输入和评测体系，检索命中率提升到 92%。",
            "go": "journey"
          },
          {
            "k": [
              "技术",
              "会什么",
              "技能",
              "栈"
            ],
            "a": "主要用 Python、PyTorch、LangGraph、CrewAI、FastAPI，也做 Java / Spring Boot 和 React 全栈；熟悉 RAG、Multi-Agent、LoRA / MoE-LoRA 和 LLM-as-Judge 评测。"
          },
          {
            "k": [
              "评测",
              "RSI",
              "harness"
            ],
            "a": "做过 RAG / Agent / 多轮对话三类评测，用 LLM-as-Judge、A/B 盲测和人工校准；也做过「失败归因 → 优化提案 → 影子回归 → 验收写回」的自进化闭环。",
            "go": "works"
          },
          {
            "k": [
              "微调",
              "LoRA",
              "Qwen"
            ],
            "a": "在 Qwen3-VL 4.44B 上做过 4-bit 双量化 + LoRA / 自研 MoE-LoRA 微调，单卡可复现，并用 PyQt5 做了 3 套推理界面。",
            "go": "works"
          },
          {
            "k": [
              "论文",
              "科研",
              "微表情",
              "KAMER"
            ],
            "a": "KAMER 方案把光流特征和多智能体知识增强结合，在微表情识别上做到 UAR 88.45%、ACC 90.25%，目前在 ICCV 2027 在投。",
            "go": "works"
          },
          {
            "k": [
              "黑客松",
              "比赛",
              "奖"
            ],
            "a": "线下黑客松参加 10+ 次，拿过西安交大 AI 黑客松第一、CSDN Agent 全国第二、字节 TRAE 决赛 Top 1.3% 等。"
          },
          {
            "k": [
              "爱好",
              "平时",
              "喜欢"
            ],
            "a": "喜欢跑黑客松、写开源教程、做科技自媒体，也跟着比赛去过不少城市。",
            "go": "hobbies"
          },
          {
            "k": [
              "联系",
              "邮箱",
              "微信",
              "合作",
              "实习"
            ],
            "a": "可以直接发邮件到 wyxcode@qq.com，或者加微信 wyx200265。我在找 AI 大模型 / 智能体算法实习。",
            "go": "contact"
          },
          {
            "k": [
              "城市",
              "去过",
              "旅行"
            ],
            "a": "大本营在西安，因为比赛和实习去过北京、上海、杭州、南京、长沙和乌镇。",
            "go": "travel"
          },
          {
            "k": [
              "现在",
              "在做",
              "近况"
            ],
            "a": "目前在准备 AI 算法实习，同时继续打磨 Agent 评测和科研工作台两个项目。"
          }
        ],
        "fallback": "这个问题网站上还没写，欢迎直接发邮件到 wyxcode@qq.com 问我本人～"
      }
    }
  ]
};
