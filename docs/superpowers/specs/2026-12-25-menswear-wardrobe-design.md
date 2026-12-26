# 个人男装数字衣橱与 AI 创意穿搭助手 — 设计文档

> 日期：2026-12-25  
> 状态：待确认（已通过独立评审查漏补缺）  
> 批准后拟建项目目录：`<PROJECT_DIR>`（建议后续设为活跃工作区，同时会将本设计文档副本提交至项目 `docs/superpowers/specs/2026-12-25-menswear-wardrobe-design.md`）

---

## 1. 背景与核心意图（Intent & The Why）

用户是一位有一定穿搭基础、审美受《柴犬绅士》（*Menswear Dog*）启蒙的男生。日常已经有让 AI 帮忙想穿搭的习惯，但使用通用对话 AI 时有两个明显痛点：

1. **推荐脱离真实衣橱**：通用 AI 经常推荐用户手里根本没有的衣服，看着好看却穿不出来。
2. **闲置单品难以盘活**：衣柜里有不少因为“想不出怎么搭”而长期压箱底的单品，希望借助 AI 的创意，围绕自己真实拥有的衣服给出有意思、又贴合体型的搭配方案。

同时，高频使用场景通常是**晚上在家、电脑就在手边时提前想好明天（或今天）穿什么、整理衣橱**。

因此，本项目的定位是：**一个属于个人的、手机优先、本机手动启动、零域名零额外 API 费用的男装数字衣橱与 AI 创意造型师**。它通过手机拍照与简短描述建库，结合体型档案与经典男装审美框架，100% 基于真实拥有的衣服产出实拍拼图穿搭方案（Lookbook），并复用用户已有的 Antigravity Pro 会员额度。

---

## 2. 目标、非目标与反目标

### 2.1 目标（Goals）
- **低摩擦快速录入（目标 ~15 秒/件）**：手机拍照或选图 → Mac 本地自动去背景抠图 → 用户补充一句话描述（照片看不出的版型松紧、面料体感、真实色差等）→ AI 自动解析品类、颜色、材质、版型、厚薄、季节、正式度与风格标签 → 快速核对入库。
- **结构化体型与男装审美档案**：维护身高体重、体型特征、上下身比例、扬长避短诉求、肤色冷暖与个人雷区，默认以《柴犬绅士》经典男装逻辑（版型比例、配色层次、材质对比、正式与休闲混搭）作为审美基准；支持可选上传 1~2 张自然光全身照让 AI 做一次初始体型与肤色评估，后续随时手动修改。
- **100% 忠于现有衣橱的创意搭配引擎**：
  - **盘活闲置模式**：自动浮现长期未穿或低穿着率的应季活跃单品，或由用户任选一件单品作为主角，围绕它产出 2~3 套不同梯度的方案（如「稳妥经典」「进阶层次」「意外但合理的创意混搭」），讲清版型比例、色彩材质与体型修饰逻辑。
  - **日常场景模式（今日 / 明日穿搭）**：支持切换**今天 / 明天**的气温与天气（贴合晚上提前定好次日穿搭的习惯），结合场合（通勤、约会、朋友聚会、休闲出街、出差等），从当前可用（非在洗/非收纳）衣物中产出 2~3 套完整方案。
  - **按需补缺建议**：常规搭配**严禁**推荐库外单品；只有用户主动点击「如果想买 1 件来盘活它，缺什么？」时，才基于现有衣橱和体型给出 1~2 条补缺建议。
- **实拍 Lookbook 拼图卡片呈现（用户已选方案 A）**：把选中单品的实拍抠图自动排版为杂志风平铺拼图，配合结构化造型点评与穿着细节提示（如扎衣角、卷裤脚、露内搭领口等），支持导出为图片。
- **穿着打卡与偏好闭环**：支持一键记录「穿了这套」并附简短体感反馈（喜欢 / 一般 / 踩雷 + 一句话备注），自动更新单品穿着次数与最近穿着日期，驱动「盘活闲置」排序，并把近期真实反馈注入后续搭配上下文。
- **双模式复用 Antigravity Pro 会员额度（用户已选做法 1）**：
  - **手机网页一键触发**：通过官方 Antigravity CLI（`agy -p --output-format json --json-schema`）在本机后台运行，走已登录的 Google AI Pro 额度，零额外 API 费用。开发第 0 阶段即现场安装并验证真实链路。
  - **Antigravity App 全局对话联动**：项目内维护专属造型师 Skill 与统一数据读写脚本，并软链至全局 Antigravity 技能目录（`~/.gemini/config/skills/wardrobe-stylist`），用户在 Antigravity App **任意新对话中无需切换工作区**即可直接聊穿搭、批量识别新图或微调方案，结果实时同步至网页端。

### 2.2 非目标（Non-Goals，第一版不做）
- **不做 AI 虚拟上身试穿生图**：用户已选定实拍平铺拼图（方案 A）；数据模型仅留扩展余地，第一版不接生图模型。
- **不做外部第三方 API Key 接入与密钥配置 UI**（*我们的默认决策*）：代码层保留干净的 `AIProvider` 抽象接口以便未来扩展，但第一版只落地 `AgyCliProvider` + Antigravity App 技能，不写额外的 OpenAI/Gemini HTTP 视觉客户端或密钥管理界面。
- **不做开机自启系统守护进程**：用户明确选择手动启动，不改动 `~/Library/LaunchAgents/`。
- **不做多用户、账号社交、电商导购、原生 App 或云端公网部署**：不买域名、不备案、不租服务器。
- **不做单张全身照多单品自动分割入库**（*我们的默认决策*）：第一版聚焦单件实拍图/网购单品图快速录入（支持连续上传多张排队识别）。

### 2.3 反目标（Anti-Goals，技术跑通也算失败的情况）
- **出现衣橱幻觉**：常规推荐中混入用户没有的衣服，或推荐标为「在洗 / 收纳」的衣服（必须由代码按数据库 ID 硬校验兜底，不能仅靠提示词）。
- **无聊的“正确废话”**：只输出“白 T 配黑裤”这类缺乏比例、材质与体型分析的泛泛建议。
- **录入过程冗长**：录一件衣服需要手填十几个表单项或等待过久，导致半途弃用。
- **局域网手机端不兼容**：误用仅限 HTTPS 的浏览器能力（如 `getUserMedia`、`SharedArrayBuffer`），导致手机在家庭 Wi-Fi 的 HTTP 地址下无法拍照或异常。

---

## 3. 运行环境与约束（Constraints）

- **本机环境（已实测）**：Apple Silicon Mac（`arm64`，macOS 27.2.1），Node.js `v26.12.1`（内置 `node:sqlite`），npm `11.20.0`，Apple Swift `6.4.4`（`/usr/bin/swiftc`），Python `3.15.3`。
- **启动与手机访问方式**：
  - 使用时在终端手动启动（例如 `npm start` 或 `npm run dev`），服务监听 `0.0.0.0:3000`，不安装任何后台常驻服务。
  - Mac 浏览器访问 `http://localhost:3000`；手机连同一家庭 Wi-Fi，扫描网页内展示的二维码访问 `http://<Mac主机名>.local:3000`（并同时展示当前局域网 IPv4 地址兜底）。
  - 手机拍照统一采用原生 `<input type="file" accept="image/*">`，在纯 HTTP 局域网地址下可直接调用 iOS/Android 原生相机和相册。
- **合规与认证边界**：复用 Pro 额度严格仅通过官方公开的 `agy` CLI（`agy login` + `agy -p`）及 Antigravity App 原生工具链路完成，绝不读取、拦截或伪造任何内部凭据。
- **家庭局域网访问控制**（*我们的默认决策*）：全部数据与图片保留在本机项目 `data/` 目录；家庭内网默认免密直进，保留可选环境变量口令开关。

---

## 4. 方案对比与选型（Approaches）

| 维度 | 方案 A（已选）：本机全栈 Web + 手动启动 + 双模式 Pro 驱动 | 方案 B（未选）：免费云端托管（Vercel + Supabase） | 方案 C（未选）：纯 App 对话无网页一键 AI |
| :--- | :--- | :--- | :--- |
| **域名与托管费** | 0 元，无需域名/备案 | 0 元（免费子域名） | 0 元 |
| **AI 费用** | **0 元额外费用**（复用 Antigravity Pro 额度） | 需另配外部多模态 API Key | 0 元（复用 Pro 额度） |
| **使用体验** | 晚上在家开机手动起服务，手机对着衣柜一键拍照/出搭配；也可在 Antigravity App 任意对话里深度改搭 | 24 小时出门逛街也可用，但需配云账号且受海外网络影响 | 手机不能一键触发识别或搭配，必须回电脑 App 说话 |
| **本地抠图** | Apple Vision 神经引擎本机 ~0.3 秒零下载免费抠图 | 手机浏览器 WASM 抠图，老手机较慢 | 同方案 A |
| **选型理由** | 精准匹配“晚上回家在电脑旁整理衣橱并计划次日穿搭”的真实节奏；零云配置、零 API 费、100% 本地隐私；存储与 AI 层均抽象解耦，未来若需上云可平滑迁移。 | 留作未来若高频在外出逛街时查衣橱的演进路线。 | 已融合为方案 A 的对话模式与降级兜底。 |

---

## 5. 系统架构与核心设计

### 5.1 整体架构图

```mermaid
flowchart TB
    subgraph Client["客户端（家庭 Wi-Fi 手机浏览器 & Mac 浏览器）"]
        UI["Next.js 移动优先 Web UI<br/>搭配工作台 / 衣橱 / 快速录入 / 档案"]
    end

    subgraph Server["本机 Next.js 全栈服务 (手动启动 · 0.0.0.0:3000)"]
        API["Route Handlers (REST API)"]
        Cutout["本地抠图服务<br/>Apple Vision Swift Helper (~0.3s)"]
        Validator["防幻觉硬校验器<br/>校验 garment_id 存在且 status=active"]
        AIAdapter["AIProvider 抽象层 (v1: AgyCliProvider)"]
        Repo["StorageRepository & MediaStore 抽象层"]
    end

    subgraph Engines["双模式 AI 引擎（共享同一份审美 Prompt 规范）"]
        AgyCLI["官方 agy CLI (-p --output-format json --json-schema)<br/>网页一键触发 · 走 Pro 额度 · 只读模式"]
        AppChat["Antigravity App + 全局软链 wardrobe-stylist Skill<br/>任意对话随时聊穿搭 / 批量处理 · 走 Pro 额度"]
    end

    subgraph Data["单一事实源 (<PROJECT_DIR>/data)"]
        DB["SQLite (Node 内置 node:sqlite)<br/>data/wardrobe.db"]
        Imgs["本地图片存储<br/>data/images/{originals,cutouts,profile}"]
        Prompt["共享男装审美规范<br/>prompts/stylist-system.md"]
    end

    UI <--> API
    API --> Cutout --> Imgs
    API --> Repo <--> DB
    API --> Validator --> Repo
    API --> AIAdapter --> AgyCLI
    AgyCLI -.只读图片与上下文.-> Imgs
    AgyCLI -.读取规范.-> Prompt
    AppChat <-->|"绝对路径调用 scripts/wardrobe-cli.mjs"| Repo
    AppChat -.直接看图 & 读规范.-> Imgs
    AppChat -.读取规范.-> Prompt
```

### 5.2 第 0 阶段真机前置验证（Milestone 0 — 用户已选 1A）

在编写 `AgyCliProvider` 业务代码之前，先完成一次短平快的现场验证闭环：
1. 在 Mac 上安装官方 `agy` CLI（并由用户交互式完成一次 `agy login` 浏览器授权）。
2. 执行真实探针验证以下三项关键行为并固化到实现中：
   - 传入本地图片路径时，`agy -p` 能否稳定看图且不因交互权限挂起；
   - 以只读模式（或受限参数）调用时，确认 `agy -p` 不会越权写文件，仅通过 `--output-format json --json-schema` 返回严格符合 Schema 的 `structured_output`；
   - 实测默认模型 / 轻量模型在“看图打标”和“创意搭配”两种任务上的耗时与输出稳定性，据此定下超时和重试策略。

### 5.3 核心页面与交互流（移动优先，底部 4 Tab）

1. **搭配（首页工作台）**
   - **盘活闲置模式**：自动展示衣柜中最久未穿 / 穿着次数最少的 3~5 件应季活跃单品，点一下即可围绕它生成 2~3 套方案；也支持从衣橱任选一件作为主角。
   - **日常场景模式（今日 / 明日穿搭）**：顶部一键切换「今天 / 明天」（自动拉取免 Key 的 Open-Meteo 预报，离线也可手动点选温度段和晴/阴/雨），选择场合（通勤 / 约会 / 朋友聚会 / 休闲出街 / 出差）和可选临时想法，一键产出 2~3 套方案。
   - **实拍 Lookbook 拼图卡片（方案 A）**：
     - 暖米白纸感画布（`#F7F5F0` 经典男装杂志风），按外套/上衣/内搭、下装、鞋履、配饰分区排布选中单品的实拍抠图，点击单品可跳转衣橱详情。
     - 附带梯度标签（`稳妥经典` / `进阶层次` / `创意混搭`）、一句话核心概念、针对你体型的比例与修饰解析、色彩与材质层次拆解、穿着细节提示（如扎衣角、卷裤脚、露领口层次）。
     - 底部操作：`穿了这套`（记录穿着 + 喜欢/一般/踩雷 + 一句话体感备注）、`收藏`、`保存拼图`、`缺什么能更好搭？`（仅主动点击后触发 1~2 条补缺建议）。
   - **历史搭配流**：统一展示网页生成与 Antigravity App 对话写入的全部 Lookbook。

2. **衣橱（浏览与管理）**
   - 按品类、状态（可用 / 在洗 / 换季收纳 / 待 AI 识别）、季节筛选；按「最少穿优先」「最近录入」「最常穿」排序。
   - 卡片角标轻提示穿着次数与状态；单品详情页支持原图/抠图切换、编辑标签备注、一键标记「在洗 / 可用 / 收纳」、查看历史相关搭配，以及「围绕这件搭一套」快捷入口。

3. **录入（15 秒快录流）**
   - 手机拍照或选图 → Mac 本地 ~0.3 秒 Apple Vision 抠图并预览（支持切回原图或重试）→ 输入一句话补充体感/版型备注（可选）→ 两个并列动作：
     - **AI 识别并预览**：调 `agy -p` 看图解析并回填结构化字段，用户确认微调后入库；
     - **先存为待识别**：适合一口气连续拍完 10 件衣服，先极速入库（`ai_status = 'pending'`），随后点「批量 AI 识别」或在 Antigravity App 中一句话批量看图入库。

4. **档案与设置**
   - **体型与审美档案**：身高、体重、身形特征与肩/腰/腿比例、修饰目标、肤色冷暖、版型偏好、《柴犬绅士》默认男装风格基调（可自由编辑）、个人雷区、所在城市；支持可选上传 1~2 张自然光全身照触发一次「AI 体型与肤色评估」并回填表单。
   - **衣橱洞察**：总件数、各品类分布、长期吃灰单品榜、近期穿着反馈回顾。
   - **连接与引擎面板**：
     - 局域网 `.local` 地址 + IPv4 地址 + **手机扫码二维码**；
     - `agy` CLI 实时健康检测（已登录 / 未就绪 + 自检按钮）及可选模型名配置（可为“识别”与“搭配”分别指定模型或走默认）；
     - Antigravity App 全局技能连接状态与常用指令速查。

### 5.4 数据模型（Node 内置 `node:sqlite`，封装在 `StorageRepository` 后）

| 表名 | 核心字段 | 说明 |
| :--- | :--- | :--- |
| **`garments`** | `id`, `name`, `category` (`outerwear`/`top`/`inner`/`bottom`/`footwear`/`accessory`), `subcategory`, `primary_color`, `secondary_colors` (JSON), `pattern`, `material`, `fit` (`slim`/`regular`/`relaxed`/`oversized`), `thickness` (`thin`/`medium`/`thick`), `seasons` (JSON), `formality` (1-5), `style_tags` (JSON), `user_notes`, `ai_summary`, `original_image_path`, `cutout_image_path`, `use_cutout`, `status` (`active`/`in_laundry`/`archived`), `ai_status` (`pending`/`analyzed`/`manual`), `wear_count`, `last_worn_at`, `created_at`, `updated_at` | 衣物主表；常规搭配仅允许选用 `status = 'active'` 且已解析的单品。 |
| **`user_profile`** | `id` (固定 1), `height_cm`, `weight_kg`, `body_shape`, `proportion_notes`, `flattering_goals` (JSON), `skin_undertone`, `style_preferences`, `dislikes`, `city`, `reference_photo_paths` (JSON), `ai_body_assessment`, `updated_at` | 单例体型与审美档案表。 |
| **`outfits`** | `id`, `title`, `mode` (`daily`/`activate_unworn`/`anchor_item`/`chat_custom`), `tier` (`classic_safe`/`smart_elevated`/`creative_mix`), `anchor_garment_id`, `occasion`, `temperature_c`, `weather_desc`, `garment_ids` (JSON), `stylist_rationale` (JSON: `overall_concept`, `body_shape_fit`, `color_and_texture`, `styling_tips`), `gap_suggestion` (JSON, nullable), `source` (`web_agy`/`app_chat`), `is_favorite`, `created_at` | 搭配方案表；写入前硬校验 `garment_ids` 全部真实存在且可用。 |
| **`wear_logs`** | `id`, `outfit_id` (nullable), `garment_ids` (JSON), `worn_date`, `rating` (`love`/`ok`/`miss`), `feedback_note`, `created_at` | 穿着反馈表；写入时原子更新涉及单品的 `wear_count` 与 `last_worn_at`。 |

### 5.5 关键工程机制（我们的默认决策）

1. **防幻觉硬校验**：AI 返回的每个 `garment_id` 均由服务端和 `wardrobe-cli.mjs` 共同调用同一校验函数核验（必须存在且 `status === 'active'`），发现非法 ID 自动带错误原因重试 1 次，仍不合规则拒绝写入并提示。
2. **双模式单一事实源与全局技能**：
   - 项目内维护 `.gemini/skills/wardrobe-stylist/SKILL.md`、`prompts/stylist-system.md` 和 `scripts/wardrobe-cli.mjs`，并在实施时软链至 `~/.gemini/config/skills/wardrobe-stylist`。
   - `SKILL.md` 与 `wardrobe-cli.mjs` 内置绝对项目路径解析（默认指向 `<PROJECT_DIR>`，支持环境变量覆盖），确保在 Antigravity App 任意无工作区对话中直接唤起也能准确读写同一份 `data/wardrobe.db` 与 `data/images/`。
3. **本机 Apple Vision 零下载抠图**：利用本机 Swift 6.4.4 编译轻量二进制 `bin/cutout` 调用 `VNGenerateForegroundInstanceMaskRequest` 实现 ~0.3 秒免费离线抠图；若个别背景极复杂导致抠图失败，自动回退原图（`use_cutout = false`），不阻断录入。
4. **`agy -p` 串行队列与反馈注入**：后端对 `agy -p` 调用做串行排队与超时保护（防止连续误点同时并发拉起多个 Agent），并在搭配上下文中注入最近 10 条 `wear_logs` 反馈，让模型越用越懂你的真实体感。
5. **盘活闲置排序规则**：在 `status = 'active'` 且适配当前季节/气温的单品中，按 `wear_count ASC → last_worn_at ASC NULLS FIRST → created_at ASC` 排序推荐。
6. **免 Key 天气 + 离线兜底**：使用 Open-Meteo 免费预报 API 获取今明两天温度与天气；无网或未填城市时，首页温度段与天气胶囊照常离线可用。

---

## 6. 留给实施阶段（Builder）决定的细节

- Next.js App Router 具体目录组织、Tailwind 视觉细节与 Lookbook 画布在 2~6 件单品下的自适应排版算法及 PNG 导出实现。
- SQLite 幂等建表脚本写法、TypeScript 仓储接口与 `AIProvider` 接口具体签名。
- 四个 JSON Schema 文件（单品识别、搭配生成、体型评估、补缺建议）的字段约束定义。
- `scripts/wardrobe-cli.mjs` 具体子命令参数规范与错误码。
- 自动化测试（校验器、闲置排序器、Repository、Mock `agy` 输出解析、抠图降级）与端到端真机/浏览器验证脚本。
