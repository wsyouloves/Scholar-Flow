# ScholarFlow · 学术知识服务平台（WeChat Mini Program）

面向高校学生及科研人员的微信小程序，在原有云小慧校园服务的基础上，整合学术会议、期刊查询、智能会议检索、个性化投稿推荐、收藏及模板下载服务，帮助用户发现与研究方向相关的学术资源。

![WeChat Mini Program](https://img.shields.io/badge/WeChat-Mini%20Program-07C160?logo=wechat&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black) ![Vant Weapp](https://img.shields.io/badge/UI-Vant%20Weapp-1989FA) ![Agentic RAG](https://img.shields.io/badge/Backend-Agentic%20RAG-64748B)

## 功能特性

| 模块 | 功能 |
| --- | --- |
| 学术会议 | 会议浏览、关键词搜索、类别与 CCF 等级筛选、详情 |
| 学术期刊 | 期刊信息浏览、查询及独立个性化推荐 |
| 智能会议检索 | 自然语言学术需求输入、推荐结果与理由展示 |
| 个性化推荐 | 调用服务端推荐接口，展示与课程画像和行为偏好相关的资源 |
| 投稿辅助 | 资源收藏、Word / LaTeX 模板获取 |
| 校园服务 | 用户登录、课程与成绩查询、个人中心 |

智能会议检索与个性化推荐集中在 `pages/recommend/index` 投稿推荐页面；Agent 调度、向量召回、Reflection 与 Token 预算控制由 Node.js 后端完成，不在小程序端运行模型或保存模型密钥。

## 技术栈

- 微信小程序原生框架：JavaScript、WXML、WXSS、JSON
- UI 组件：Vant Weapp（`@vant/weapp`）
- 网络层：统一 `wx.request` 请求封装、身份令牌处理及异常反馈
- 后端：Node.js / Koa、ChromaDB、Multi-Agent、Agentic RAG、GLM-4-Flash

## 系统架构

```mermaid
flowchart LR
    U[用户] --> W[微信小程序]
    W --> M[会议与期刊页面]
    W --> A[智能检索 / 投稿推荐]
    M --> P[统一 API 请求层]
    A --> P
    P --> K[Node.js / Koa]
    K --> S[Multi-Agent / Agentic RAG]
    K --> D[(SQLite)]
    S --> V[(ChromaDB)]
    S --> G[GLM-4-Flash]
```

## 目录结构

```text
yunxiaohui-main/
├── api/                       # 业务接口封装
│   └── main.js
├── pages/                     # 小程序页面
│   ├── index/                 # 首页
│   ├── login/                 # 登录
│   ├── course/                # 课表与课程
│   ├── score/                 # 成绩
│   ├── meetings/              # 会议列表
│   ├── meetings-detail/       # 会议详情
│   ├── journals/              # 期刊列表
│   ├── journals-detail/       # 期刊详情
│   ├── recommend/             # 智能会议检索与投稿推荐
│   └── mine/                  # 个人中心
├── utils/                     # 网络请求及通用工具
├── asset/                     # 图标和静态资源
├── style/                     # 公共样式
├── app.js                     # 小程序入口
├── app.json                   # 页面注册与底部导航
├── config.js                  # 服务端连接配置
├── project.config.json        # 微信开发者工具项目配置
└── package.json
```

## 本地开发

### 1. 准备环境

- 安装微信开发者工具，使用自己的小程序 AppID 或开发工具允许的测试方式。
- 安装 Node.js / npm，用于安装 Vant Weapp 依赖。
- 准备可访问的 ScholarFlow Node.js 后端（默认端口 `3000`）。

### 2. 安装依赖

在小程序项目根目录执行：

```bash
npm ci
```

在微信开发者工具中导入项目根目录，选择「工具 → 构建 npm」，生成所需的小程序组件。

### 3. 配置请求地址

修改 `config.js` 中的 API 服务地址，使之指向正在运行的后端。例如模拟器本地联调时使用 `http://localhost:3000`（以真实端口为准），真机调试应使用手机能够访问的服务地址，生产环境按微信小程序要求配置合法 HTTPS 域名。

AppID、AppSecret、登录令牌、用户数据和后端模型服务密钥不应作为私有配置提交到公开仓库；模型密钥只配置在后端。

### 4. 编译运行

在微信开发者工具中执行编译，进入会议、期刊列表；在应用提供的投稿推荐入口进入 `pages/recommend/index`。也可使用开发工具的自定义编译模式直接调试该页面。

## 智能检索与后端接口

| 功能 | 接口 |
| --- | --- |
| 会议列表 | `GET /meetings/list` |
| 智能会议检索 | `GET /recommend/personalized?q=...` |
| 个性化会议推荐 | `GET /recommend/personalized` |
| 期刊列表 | `GET /journals/list` |
| 个性化期刊推荐 | `GET /journals/personalized` |
| 收藏与事件 | `/api/favorites`、`/event` |
| 投稿模板 | `/templates/word/:type/:id`、`/templates/latex/:type/:id` |

统一请求层位于 `api/main.js` 与 `utils/request.js`。小程序传递自然语言查询参数 `q`，解析后端 `code / msg / data` 响应，并展示会议列表、截止日期及推荐理由。

示例查询：

- 计算机视觉相关会议
- 推荐域泛化语义分割方向的 CCF B 类以上会议
- 推荐近期未截止的遥感图像会议

系统会区分普通主题检索与可投稿需求。普通主题检索可能返回明确标记的历史会议；要求未截止时，只展示符合要求的有效会议。期刊仍走独立的查询及个性化推荐接口，自然语言 Multi-Agent 期刊检索尚未接入。

## 联调检查

1. 后端、ChromaDB 和模型服务已启动，并完成会议索引初始化。
2. 会议及期刊列表接口可返回数据。
3. 投稿推荐页同时验证个性化推荐与自然语言会议查询，检查请求参数 `q`。
4. 在后端控制台查看 `[Multi-Agent]` 日志，确认真实 Agent 调度、检索轮次与结果评估。
5. 检查无结果、网络异常、加载状态及历史会议标注；若全部候选过期，请更新真实投稿日期与索引。

小程序与后端为独立工程。前端不直接承担 LLM 推理，也不以固定的进度动画代替后端真实执行轨迹。

