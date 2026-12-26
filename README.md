# 绅士衣橱 · Menswear Lookbook Studio

> **零额外 API Key · 零云端月费 · 100% 本地隐私** — 一款直接复用 **Google Antigravity 原生会员额度** 的个人数字衣橱与 AI 创意造型室。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D22.5-green.svg)
![Next.js](https://img.shields.io/badge/Next.js-15-black.svg)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite%20WAL-003B57.svg)
![Powered by Antigravity](https://img.shields.io/badge/AI-Native%20Antigravity%20Quota-6366F1.svg)

---

## 为什么做这个项目？

用通用聊天 AI 问穿搭时，有两个最烦人的痛点：
1. **推荐脱离真实衣橱**：AI 经常推荐你根本没有的衣服，看着好看却穿不出来；
2. **要么自己付昂贵的视觉 API 账单，要么手动一张张发图**：个人做个电子衣橱还要配云存储、买域名、绑外币卡付 API 费，门槛太高。

**绅士衣橱（Menswear Lookbook Studio）** 换了一条更轻、更酷的思路 —— **Local-First + 原生 Antigravity 双通道驱动**：

- **直接复用你已有的 Antigravity 原生额度（零 API Key）**：不需要申请外部 API Key、不需要按 Token 另付账单。后端通过官方 `agy` CLI（headless `--output-format json --json-schema`）与全局 Agent Skill 直接调用你本机已登录的 Antigravity 额度。
- **Web 手机端 × Antigravity App 双模式无缝联动**：
  - **手机局域网扫码即用**：在电脑上 `npm start`，手机连同家庭 Wi-Fi 扫码打开，15 秒拍照录衣服、一键批量识别、一键出搭配拼图；
  - **Antigravity App 任意对话深度聊搭**：装好内置 `wardrobe-stylist` 技能后，在任意对话里直接聊“明天 10℃ 去见家长穿什么”“把第二套的裤子换成牛仔裤”“帮我评估体型”，**读写的是同一份本地 SQLite 数据库**，手机网页刷新立刻看到实时更新的 Lookbook！
- **程序级防幻觉校验（Zero-Hallucination Guard）**：所有穿搭输出强制通过 JSON Schema 与代码级 `garment_id` 校验——**严禁推荐衣橱外单品、在洗单品、收纳单品或未识别单品**。
- **macOS 原生 Apple Vision ~0.3 秒免费离线抠图**：内置 Swift 原生小工具调用 `VNGenerateForegroundInstanceMaskRequest`，自动处理 iPhone HEIC + EXIF 旋转 + 离线去背景抠图，自动排成《柴犬绅士》杂志风平铺 Lookbook 卡片并支持高清 PNG 导出（非 macOS 环境自动优雅降级为原图）。
- **100% 本地优先与绝对隐私**：所有照片、体型档案和 `wardrobe.db` 全在自己电脑 `data/` 目录中（已加入 `.gitignore`），永不上传第三方云盘。

---

## 系统架构

```mermaid
flowchart TB
    subgraph Client["客户端（Mac 浏览器 & 家庭 Wi-Fi 手机浏览器）"]
        UI["Next.js 移动优先 Web UI<br/>搭配工作台 / 衣橱管理 / 15秒快录 / 档案与扫码"]
    end

    subgraph Server["本机全栈服务（手动启动 · 0.0.0.0:3000）"]
        API["Next.js Route Handlers (REST API)"]
        Cutout["Apple Vision Swift 本地抠图 (~0.3s)<br/>HEIC/EXIF 规范化 · 非 macOS 自动降级"]
        Coord["单飞并发去重器 & 防幻觉硬校验器"]
        Provider["AgyCliProvider（串行队列 + Schema 校验）"]
        Repo["StorageRepository & MediaStore"]
    end

    subgraph DualAI["双模式复用原生 Antigravity 额度（共享审美 Prompt）"]
        AgyCLI["官方 agy CLI (-p --output-format json --json-schema)<br/>手机网页一键识别 / 搭配 / 体型评估"]
        AppSkill["Antigravity App + 全局 wardrobe-stylist Skill<br/>任意对话深度改搭 / 批量整理"]
    end

    subgraph LocalData["单一事实源（本地 data/，已 gitignore）"]
        DB["SQLite WAL (node:sqlite)<br/>data/wardrobe.db"]
        Imgs["本地图片目录<br/>data/images/{originals,cutouts,profile}"]
        Prompt["可自定义审美规范<br/>prompts/stylist-system.md"]
    end

    UI <--> API
    API --> Cutout --> Imgs
    API --> Coord --> Provider --> AgyCLI
    API --> Repo <--> DB
    AgyCLI -.只读看图 & 规范.-> Imgs
    AgyCLI -.读取规范.-> Prompt
    AppSkill <-->|"scripts/wardrobe-cli.mjs"| Repo
    AppSkill -.直接看图 & 规范.-> Imgs
    AppSkill -.读取规范.-> Prompt
```

---

## 核心功能一览

| 模块 | 核心能力 |
| :--- | :--- |
| **15 秒快速录入 (`/add`)** | 手机原生相机拍照 / 相册选图 → Apple Vision ~0.3s 离线抠图 → 一句话备注版型/体感 → 「AI 识别预览」或「先存待识别」批量排队 |
| **数字衣橱 (`/wardrobe`)** | 按品类、季节、状态（可用/在洗/收纳/待识别）筛选；支持「最少穿优先」排序；批量 AI 识别带实时逐件进度条、单飞去重与随时停止 |
| **AI 搭配工作台 (`/`)** | **盘活闲置模式**（自动推荐长期未穿应季单品）/ **今日·明日天气场景模式**（免 Key Open-Meteo 预报）；产出三梯度方案（`稳妥经典` / `进阶层次` / `创意混搭`）；杂志风实拍平铺 Lookbook + 高清 PNG 导出 + 穿着打卡反馈闭环 + 按需点击才触发的「缺什么补缺建议」 |
| **档案与引擎面板 (`/profile`)** | 身高体重/体型比例/肤色冷暖/个人雷区；可选上传全身参考照由 AI 评估体型；跨设备 SQLite 同步模型档位（支持 Gemini Helium / Hydrogen / Pro）；自动生成家庭 Wi-Fi 手机扫码二维码与 `agy` CLI 实时健康自检 |
| **全局 Agent Skill** | 运行 `npm run install:skill` 后，在 Antigravity App **任意对话** 中直接用自然语言盘活闲置、修改单品备注、调整某套搭配并同步回手机端 |

---

## 快速开始（3 分钟跑起来）

### 前置条件
- **Node.js `>= 22.5`**（使用内置 `node:sqlite`，无需额外编译原生数据库依赖；推荐使用 Node 24/26）
- **已安装并登录官方 Antigravity CLI (`agy`)**：
  ```bash
  # 如尚未安装 agy CLI
  curl -fsSL https://antigravity.google/cli/install.sh | bash
  agy login
  ```
- *(可选，推荐)* **macOS 14+ (Apple Silicon)**：用于编译本地 0.3 秒离线抠图工具 `bin/cutout`（其他平台会自动跳过并直接使用原图）。

### 安装与启动

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/beyondlesliezl/menswear-wardrobe.git
cd menswear-wardrobe
npm install

# 2. (macOS) 编译本地 Apple Vision 离线抠图小工具
npm run build:cutout

# 3. 安装 Antigravity App 全局造型师 Skill（自动绑定当前目录路径）
npm run install:skill

# 4. 验证官方 agy CLI 登录与结构化输出是否就绪
npm run verify:agy

# 5. 构建并手动启动（监听 0.0.0.0:3000，供本机与同 Wi-Fi 手机访问）
npm run build && npm start
```

开发模式也可直接运行 `npm run dev`。

### 手机连接方式
1. 在 Mac 浏览器打开 `http://localhost:3000/profile`；
2. 手机连接同一个家庭 Wi-Fi，用系统相机扫描页面中的二维码（自动给出 `http://<Mac主机名>.local:3000` 与局域网 IP 兜底）；
3. 在手机 Safari / 浏览器中点「添加到主屏幕」，即可像原生 App 一样随手拍照录衣橱、看 Lookbook。

---

## 个性化定制与进阶用法

### 1. 自定义你的穿搭审美（不限于男装！）
所有 AI 造型逻辑（无论是网页端 `agy` 还是 Antigravity App 对话）共用同一份纯文本规范：
- 直接编辑 [`prompts/stylist-system.md`](prompts/stylist-system.md)，几分钟就能改成**女装衣橱、极简 Cleanfit、街头潮流、商务通勤或极简胶囊衣橱**。

### 2. 可选局域网访问口令
家庭 Wi-Fi 下默认免密直进；如需在共享网络下增加保护，启动时传入环境变量即可：
```bash
WARDROBE_PASSCODE=your-secret-passcode npm start
```

### 3. 常用环境变量
| 变量名 | 说明 | 默认值 |
| :--- | :--- | :--- |
| `WARDROBE_HOME` | 自定义项目与 `data/` 根目录 | 自动检测当前仓库根目录 |
| `WARDROBE_DB_PATH` | 自定义 SQLite 文件路径 | `<WARDROBE_HOME>/data/wardrobe.db` |
| `WARDROBE_PASSCODE` | 可选访问口令（留空则免密） | 空 |
| `AGY_BIN` | 手动指定 `agy` 可执行文件路径 | 自动探测 `~/.local/bin/agy` 或 `PATH` |

### 4. 数据备份与隐私
所有你的个人数据（`data/wardrobe.db`、衣物原图、抠图、体型参考照）全部集中在 `data/` 目录且已被 `.gitignore` 忽略。换电脑或备份只需拷贝 `data/` 文件夹。

---

## 目录结构

```text
├── .gemini/skills/wardrobe-stylist/  # Antigravity 全局技能模板 (SKILL.md)
├── native/cutout.swift               # Apple Vision 本地离线抠图 + HEIC/EXIF 规范化
├── prompts/stylist-system.md         # 共享造型师审美规范（可自由定制）
├── schemas/                          # 4 个严格 JSON Schema（识图/搭配/体型/补缺）
├── scripts/
│   ├── build-cutout.mjs              # 编译 macOS 原生抠图二进制
│   ├── install-skill.mjs             # 一键安装全局 Antigravity Skill 并绑定路径
│   ├── verify-agy.mjs                # 官方 agy CLI 连通性与结构化输出自检
│   └── wardrobe-cli.mjs              # Antigravity App 对话统一数据读写 CLI
├── src/
│   ├── app/                          # Next.js App Router 页面与 REST API
│   ├── components/                   # 移动优先 UI、Lookbook 拼图画布与 PNG 导出
│   └── lib/                          # SQLite WAL 仓储、防幻觉校验、AgyCliProvider、并发协调器
└── tests/                            # Vitest 单元与集成测试套件
```

---

## 开发与测试

```bash
npm test            # 运行全部 Vitest 单元与集成测试
npm run typecheck   # TypeScript 严格类型检查
npm run build       # Next.js 生产构建
npm run verify:agy  # 官方 agy CLI 实机结构化往返自检
```

---

## License

[MIT](./LICENSE)
