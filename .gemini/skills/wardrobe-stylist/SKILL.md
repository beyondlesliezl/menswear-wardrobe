---
name: wardrobe-stylist
description: 个人男装数字衣橱与《柴犬绅士》风 AI 创意造型师。当用户提到穿搭、衣橱、盘活闲置衣服、识别刚拍的新衣服、今天或明天穿什么、调整搭配方案、或评估个人体型与肤色时激活本技能，直接读写本地绅士衣橱数据库并同步到手机端 Lookbook。
---

# Wardrobe Stylist（个人男装数字衣橱造型师）

本技能让 Antigravity App 在**任意对话中（无需切换工作区）**直接操作用户的本地男装数字衣橱，并与网页/手机端 Lookbook 保持单一事实源同步。

## 固定路径（始终使用绝对路径）

> 首次克隆仓库后请先运行 `npm run install:skill`，自动将本技能安装到 `~/.gemini/config/skills/wardrobe-stylist/SKILL.md` 并替换为你的本机项目路径。

- 项目根目录：`<PROJECT_DIR>`
- 统一数据读写 CLI：`node <PROJECT_DIR>/scripts/wardrobe-cli.mjs`
- 共享男装审美规范：`<PROJECT_DIR>/prompts/stylist-system.md`

> [!IMPORTANT]
> 严禁直接手工拼接 SQL 修改 `wardrobe.db`。所有读写必须通过 `wardrobe-cli.mjs`，因为它强制执行防幻觉 `garment_id` 校验和原子穿着次数更新。

## 工作流 1：批量识别刚拍的「待识别」衣服

当用户说“帮我把刚拍的新衣服看图入库 / 识别待识别单品”时：

1. 运行 `node <PROJECT_DIR>/scripts/wardrobe-cli.mjs list-pending`。
2. 对返回的每件单品，用 `read_file` 直接读取 `image_absolute_path` 查看实拍图，并结合 `user_notes` 判断男装属性。
3. 逐件调用 `update-garment` 写回结构化字段（必须设置 `"ai_status": "analyzed"`）：
   ```bash
   node <PROJECT_DIR>/scripts/wardrobe-cli.mjs update-garment <id> --json '{
     "name": "藏青牛津纺衬衫",
     "category": "top",
     "subcategory": "oxford_shirt",
     "primary_color": "藏青",
     "secondary_colors": [],
     "pattern": "solid",
     "material": "牛津纺棉",
     "fit": "regular",
     "thickness": "medium",
     "seasons": ["spring", "autumn"],
     "formality": 3,
     "style_tags": ["Ivy", "Smart Casual"],
     "ai_summary": "领型挺括的美式经典衬衫，可单穿也可做叠穿内搭。",
     "ai_status": "analyzed"
   }'
   ```
4. 向用户简洁汇总新入库的单品清单，提示手机网页端刷新即见。

## 工作流 2：生成创意穿搭 / 盘活闲置并写入手机 Lookbook

当用户问“明天 16℃ 穿什么”“帮我盘活那件橄榄绿夹克”或“把刚才第二套的裤子换一条”时：

1. 先读取审美规范 `<PROJECT_DIR>/prompts/stylist-system.md`（若本会话尚未读取）。
2. 并行拉取用户体型档案、全部可用衣橱和最近 10 条穿着反馈：
   ```bash
   node <PROJECT_DIR>/scripts/wardrobe-cli.mjs profile
   node <PROJECT_DIR>/scripts/wardrobe-cli.mjs list-wardrobe --active-only
   node <PROJECT_DIR>/scripts/wardrobe-cli.mjs list-feedback --limit 10
   ```
   若用户想盘活闲置且未指定单品，也可运行 `list-idle` 找出最久未穿的应季单品。
3. **100% 忠于现有衣橱**：严禁推荐不在 `list-wardrobe --active-only` 列表里的衣服；若用户明确问“缺什么单品”，才额外补充 1~2 条克制的购买建议。
4. 构思 2~3 套梯度明显不同的方案（`classic_safe` 稳妥经典 / `smart_elevated` 进阶层次 / `creative_mix` 创意混搭），用 `save-outfit` 写入数据库（`source` 自动标记为 `app_chat`）：
   ```bash
   node <PROJECT_DIR>/scripts/wardrobe-cli.mjs save-outfit --json '{
     "title": "标题",
     "mode": "activate_unworn",
     "tier": "creative_mix",
     "anchor_garment_id": "<可选主角id>",
     "occasion": "城市通勤",
     "temperature_c": 16,
     "weather_desc": "阴",
     "garment_ids": ["g_xxx", "g_yyy"],
     "stylist_rationale": {
       "overall_concept": "...",
       "body_shape_fit": "...",
       "color_and_texture": "...",
       "styling_tips": ["...", "..."]
     }
   }'
   ```
5. 在回复中用地道男装造型师口吻讲解每一套的体型修饰与层次亮点，并告诉用户手机/网页端 Lookbook 刷新即可看到拼好的实拍卡片。

## 工作流 3：记录穿着反馈或更新体型评估

- 记录穿着打卡：`node .../wardrobe-cli.mjs log-wear --json '{"outfit_id":"...","garment_ids":["..."],"worn_date":"YYYY-MM-DD","rating":"love","feedback_note":"..."}'`
- 查看全身参考照并评估体型：运行 `profile` 获取 `photoAbsolutePaths`，用 `read_file` 看图后调用 `update-profile --json '{...}'` 写回档案。
