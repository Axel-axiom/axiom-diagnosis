# AXIOM Lab · AI 化学三维认知诊断平台（0.20 国赛 · 高中化学知识导航树版）

面向高中化学「物质结构与性质（人教版选必二）」与「高考工业工艺流程」的跨尺度 AI Web 原生应用。首屏搭载纯三维可旋转的**「高中化学知识导航树」**（按“物有本末，事有终始”贯通原子根脉、量子成键、分子构型、三维晶胞与工业工艺五阶图谱）；学生输入错题、答案或疑问，即可通过 256 张人工审定知识库快速定位枝脉，或进入全站工作台由受约束的 DeepSeek 智能体深度诊断、自动联动打开对应三维化学现场，并通过**「以错出题 · 变式巩固验证」**与**四维认知错因雷达实时修复**完成学习闭环。

**在线演示：** <http://47.243.238.47>（无需安装，电脑与手机浏览器均可打开）  
**代码仓库：** <https://github.com/Axel-axiom/axiom-diagnosis>

---

## 核心亮点（0.20 国赛升级）

1. **「物有本末」纯三维高中化学知识导航树（`tree3d-src/` → `public/tree3d/`）**：暗银缠绕古树、熔金能量脉络、丁达尔体积光束与 36 层三维晶体花冠，支持五阶学科空间导航与 256 张审定知识卡秒级预检索；父页面内置 0ms 引导逃生壳、冷启动跨引擎意图队列、WebGL 异常自动降级与静态 Gzip 压缩，进入工作台后自动彻底停止知识导航树 `requestAnimationFrame`（后台 0 绘制）。
2. **全站统一「微观 → 介观 → 宏观」单行尺度导航**：`周期表 | 原子结构 | 量子轨道 3D | 分子构型 | 晶胞结构 | 工业工艺 3D | 实验 | 知识卡片`，彻底消除嵌套导航割裂感；非活跃 WebGL2 引擎自动挂起，保持轻薄本流畅运行。
3. **118 元素交互周期表总枢纽**：4 维周期律动态热力图（`s/p/d/ds/f` 分区与 `Cr/Cu` 洪特特例、第一电离能 $I_1$ 四大反常尖峰 `Be>B / N>O / Mg>Al / P>S`、电负性 $\chi$、原子半径与 `Li–Mg / Be–Al / B–Si` 对角线规则），点击任意元素一键跨引擎跳转至原子轨道、量子轨道、分子构型、晶胞或工业工艺 3D。
4. **8 模式 GPU 实时量子轨道重叠 3D 引擎（`public/bonding3d/`）**：13,500 颗解析波函数粒子覆盖 `s–s / s–p / p–p` 头碰头 $\sigma$ 键、`p–p` 肩并肩 $\pi$ 键、乙烯双键 $1\sigma+1\pi$ 常温 264 kJ/mol 弹性受阻回弹与 90° 强外力断键反证、乙炔三键 $1\sigma+2\pi$、`sp/sp²/sp³` 杂化形变演化，以及苯 $\Pi_6^6$ / $\text{CO}_3^{2-}\;\Pi_4^6$ 离域大 $\pi$ 键量子融合。
5. **全液态玻璃 3D 工业工艺数字孪生（`public/process3d/`）**：通过 Blender 5.3.1 构建 7 类全 360° 厚壁光学液态玻璃工业釜体与钛金法兰骨架（`equipment_kit.glb`），配合 Three.js 0.174 暗室软箱 HDRI + 真实物理折射与色散（`transmission + ior + dispersion + iridescence`）及釜内多相动态化学，涵盖百道高考真题提炼的 7 大分离母型与 21 道 3D 错因复现实战题。
6. **受约束 DeepSeek 智能体 + 变式巩固闭环**：3 工具 Function Calling（`search_knowledge`、`open_3d_model`、`submit_diagnosis`）+ 双层程序硬校验 + SSE 实时思考/校验时间线；诊断结果底部集成 **`POST /api/drill`「以错出题 · 变式巩固验证」**（共享配额与卡片错因归属硬校验，真密钥由 DeepSeek 严格按审定卡片命题，无密钥由内置审定变式库兜底），答对后定向修复个人四维认知错因画像。

---

## 快速运行（零安装依赖，约 1 分钟）

需要 **Node.js 22+**。前端与三维引擎离线构建产物均已内置，无需 `npm install` 即可直接启动：

```powershell
# 可选：配置后启用真实 DeepSeek AI 智能体与实时变式命题；不配置时自动进入审定知识库与离线变式模式
$env:DEEPSEEK_API_KEY = '你的密钥'
node server.mjs
```

浏览器打开 <http://127.0.0.1:8787>；无需启动服务亦可直接双击上一级目录的 `AXIOM_Lab_0.20_离线单文件演示版.html` 进行免安装离线预览。

> macOS / Linux 使用 `export DEEPSEEK_API_KEY=你的密钥`。密钥仅存于当前终端环境变量，严禁写入项目文件。

---

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DEEPSEEK_API_KEY` | 无 | DeepSeek 密钥；未配置时自动降级为审定知识库检索 + 离线变式题库 |
| `DEEPSEEK_MODEL` | `deepseek-flash` | 诊断智能体与变式命题默认模型名 |
| `DEEPSEEK_THINKING` | `enabled` | 思考模式，`enabled` 或 `disabled` |
| `DEEPSEEK_MAX_TOKENS` | `4000` | 输出上限 |
| `AI_AGENT` | `on` | `off` 时退回单轮受控选择流程 |
| `AI_AGENT_TIMEOUT` | `25000` | 智能体单轮请求超时（毫秒） |
| `AI_AGENT_BUDGET` | `45000` | 智能体单次诊断总时间上限（毫秒） |
| `PORT` | `8787` | HTTP 服务端口 |
| `HOST` | `127.0.0.1` | 监听地址；云服务器部署设为 `0.0.0.0` |
| `AI_DAILY_LIMIT` | 不限 | 每日全站 AI 调用上限（北京时间零点重置，诊断与变式共享配额） |
| `AI_IP_HOURLY` | 不限 | 单 IP 每小时 AI 调用上限 |
| `TRUST_PROXY` | 不启用 | 反向代理后设为 `1`，取 `X-Forwarded-For` 最右一项 |

---

## 目录结构

| 路径 | 内容 |
|---|---|
| `server.mjs` | Node.js HTTP 服务：`/api/diagnose`（JSON / SSE）、`/api/drill`、`/api/status`、`/api/card/`、静态资源 Gzip 缓存压缩、限流与断开取消 |
| `agent.mjs` / `deepseek.mjs` | 受约束 DeepSeek 智能体（Function Calling 多轮循环与程序硬校验）及单轮退路 |
| `drill.mjs` | 以错出题变式巩固引擎（真 AI 审定命题 + 离线精选变式库双兜底） |
| `retrieve.mjs` / `aliases.mjs` / `view.mjs` | 化学符号分词、物质别名、TF-IDF 检索与规则三维选型 |
| `data/kb.json` + `data/kb-process.json` | 256 张人工审定卡片（249 选必二 + 7 工业工艺母型）、248 条错因、769 条问法 |
| `data/axiom-catalog.json` | 135 种经典模型与 35 种图层真实目录（与 `AXIOM_Lab.html` SHA-256 绑定） |
| `src/` | React 19 前端与跨引擎共享目标解析器（`lab3d-resolver.js`） |
| `tree3d-src/` | 独立内置的「高中化学知识导航树」Three.js 0.174 源码、Blender 生成脚本、9 字内嵌思源宋体子集与构建器 |
| `pack-standalone.mjs` | 免安装离线单文件 HTML 打包脚本（0 外部请求） |
| `public/` | 前端构建产物、经典三维实验室（`axiom/AXIOM_Lab.html`）、量子轨道 3D（`bonding3d/`）、工业工艺 3D（`process3d/`）与知识导航树（`tree3d/`） |
| `tests/` | 82 项自动化单元测试（含 256 卡跨引擎目标一致性批量回归、原件 SHA-256 校验、智能体与 SSE 回归） |

---

## 构建与自动化测试

```powershell
# 重新构建三维知识导航树、React 工作台与免安装离线单文件版
npm run build:tree
npm run build
npm run pack:standalone

# 全套 82 项离线自动化单测
npm test

# 检索质量评测（769/769 库内 100% 命中，35/35 独立集前 8 命中，19/20 范围外拦截）
npm run quality
```

---

## AI 的使用与团队分工

- **作品中的 AI**：运行时调用国产大模型 DeepSeek（`deepseek-flash`），通过受约束 Function Calling 完成知识检索、三维模型/图层操控、错因讲解与变式巩固命题；全部知识依据与校验规则由团队审定库与程序硬约束兜底，页面对在线与离线来源均作诚实透明标注。
- **开发辅助工具**：架构迭代、代码编写与多轮独立审查使用了大模型编程工具辅助；学科知识口径、错因审定、三维视觉设计与产品实测验收由参赛团队主导完成。

| 角色 | 分工 |
|---|---|
| 队长 | 产品架构与核心开发、三维视觉与液态玻璃建模、知识口径审定、自动化测试验收、演示视频制作 |
| 队员 A | 化学知识资料整理与审定卡片核对 |
| 队员 B | 化学知识资料整理与分子晶胞数据核对 |
