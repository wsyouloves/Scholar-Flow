# ScholarFlow · 学术知识服务平台（Backend）

基于 Node.js 与 Koa 的学术信息服务后端，为微信小程序提供会议、期刊、个性化推荐、智能会议检索、收藏和投稿模板服务。在原有校园教务系统 API 的基础上，新增面向科研人员的学术知识检索模块，并通过 Supervisor-Worker 多智能体协同架构实现 Agentic RAG 检索流程。

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white) ![Koa](https://img.shields.io/badge/Koa-Backend-333333) ![ChromaDB](https://img.shields.io/badge/ChromaDB-Vector%20Search-5468FF) ![Agentic RAG](https://img.shields.io/badge/AI-Agentic%20RAG-64748B)

## 功能特性

| 模块 | 功能 |
| --- | --- |
| 学术资源 | 会议与期刊列表、基础查询、详情与投稿信息 |
| 个性化推荐 | 根据课程画像及点击、收藏行为进行会议候选重排；提供独立期刊推荐接口 |
| Multi-Agent | Supervisor-Worker 调度、统一 Agent 基座、工具注册、请求级共享上下文 |
| Agentic RAG | 查询改写、ChromaDB 向量召回、CCF 等级约束、个性化重排、评估与 Reflection 二次检索 |
| 成本控制 | 最多两轮检索、模型调用 Token 预算估算、模型输出上限及异常降级 |
| 用户服务 | 用户身份认证、收藏、行为事件、课程及成绩查询 |
| 投稿辅助 | Word / LaTeX 投稿模板获取 |

> 自然语言 Agentic RAG 当前接入会议业务；期刊仍使用独立的列表与个性化推荐链路。旧会议在普通主题检索中仅作为历史参考返回，不代表仍可投稿。

## 技术栈

- **服务框架：** Node.js、Koa、@koa/router、Axios
- **数据存储：** sql.js（SQLite）、ChromaDB
- **大模型：** GLM-4-Flash，结合现有 Embedding 接口实现语义检索
- **认证与日志：** JWT、Koa Session、Log4js
- **运行管理：** Nodemon、PM2；ChromaDB 可通过 Docker 独立部署

## 系统架构

```mermaid
flowchart TD
    UI[微信小程序] --> API[Koa REST API]
    API --> DATA[会议 / 期刊 / 收藏 / 教务服务]
    DATA --> DB[(SQLite)]
    API --> S[Supervisor Agent]
    S --> R[Retrieval Agent]
    R --> V[(ChromaDB)]
    R --> P[Recommendation Agent]
    P --> E[Evaluation Agent]
    E -->|结果不足且未达到迭代上限| R
    E -->|完成或达到上限| OUT[推荐结果]
    L[GLM-4-Flash] -. 查询改写 / 评估 / 推荐理由 .-> S
    L -.-> E
    L -.-> P
    OUT --> UI
```

### Multi-Agent 与 Agentic RAG

1. Supervisor 识别显式会议检索或课程画像推荐任务，提取等级约束并改写查询。
2. Retrieval Agent 调用注册的检索工具，执行向量召回与候选去重、截止日期和等级过滤。
3. Recommendation Agent 结合语义距离及用户行为偏好进行排序。
4. Evaluation Agent 判断候选数量及覆盖情况；结果不足时，Reflection 触发不同查询的第二轮检索。
5. 返回来自实际候选的会议与推荐理由，并通过执行日志记录 Agent 轨迹、召回过滤统计和 Token 用量。

共享上下文在一次请求内部维护。Token 预算使用本地估算与模型调用输出限制，不等同于精确的全链路 Token 计费；Embedding Token 未计入该预算。

## 目录结构

```text
UAAS-API-main/
├── bin/                       # HTTP 服务启动入口
├── controllers/               # API 业务控制器
├── routers/                   # API 路由
├── routes/                    # 现有路由实现
├── middlewares/               # 中间件
├── database/                  # 数据库连接、初始化与种子数据
├── services/                  # 业务服务及 Multi-Agent 检索
│   ├── agenticRecommend.js
│   ├── agenticRecommend.test.js
│   └── AGENTIC_RECOMMEND.md
├── util/                      # LLM、Embedding、向量库等工具
├── scripts/                   # 会议 / 期刊向量索引初始化脚本
├── public/                    # 静态资源
├── .env.example               # 环境变量模板
├── app.js                     # Koa 应用入口
└── package.json
```

## 快速开始

### 1. 准备环境

- Node.js 18+ 与 npm（开发环境曾使用 Node.js 18.14.2；部署请采用兼容且仍获维护的 Node.js 版本）
- 已启动且与仓库 ChromaDB 客户端兼容的 ChromaDB 服务
- 可用的 LLM 与 Embedding 服务凭据，以及真实会议、期刊数据

```bash
npm ci
```

### 2. 配置本地环境

根据 `.env.example` 创建 `.env`，按 `util/chat.js`、`util/embedding.js` 与认证配置补齐实际所需参数。不要将真实密钥、微信 AppSecret、教务账号、会话 Token 或用户数据提交到仓库。

后端默认 HTTP 端口为 `3000`，可通过 `PORT` 修改。会议向量库连接地址在 `util/vectorStore.js`，默认是 `http://localhost:8000`；期刊向量库配置请参照 `util/vectorStoreJournals.js`。若使用 Docker，请确保服务端口、客户端版本和数据卷正确对应。

### 3. 初始化索引

首次配置空的开发向量库时，在项目根目录执行：

```bash
node scripts/initMeetingsVector.js
node scripts/initJournalsVector.js
```

请先配置 Embedding 服务与资源数据；初始化需要调用模型接口。已有向量集合在更新前应备份并核对脚本行为，不要盲目重建生产索引。会议投稿日期应维护为真实有效日期。

### 4. 启动服务端

```bash
npm start
```

本地默认访问 `http://localhost:3000`，端口与实际部署配置保持一致。项目也提供 `npm run pro`、`npm run logs`、`npm run stop` 等 PM2 管理命令。

## 主要接口

| 路径 | 说明 |
| --- | --- |
| `GET /meetings/list` | 会议列表 |
| `GET /journals/list` | 期刊列表 |
| `GET /recommend/personalized` | 会议个性化推荐 |
| `GET /recommend/personalized?q=...` | 自然语言会议检索 |
| `GET /journals/personalized` | 期刊个性化推荐 |
| `/api/auth/wechat-login`、`/api/auth/login` | 用户登录 |
| `/api/favorites` | 收藏查询及管理 |
| `/event` | 用户行为上报 |
| `/templates/word/:type/:id`、`/templates/latex/:type/:id` | 投稿模板获取 |

例如在 Postman 中向 `/recommend/personalized` 发送 GET 请求，并设置 Query 参数 `q=计算机视觉 CCF B 类以上会议`（如涉及身份认证，使用当前有效会话）。省略 `q` 则走个性化推荐分支。

成功响应沿用原有 `code / msg / data` 结构，推荐结果位于 `data` 数组，包含会议 ID、名称、CCF 等级、类别、截止日期和推荐理由等字段。若无合适候选，数组可为空；不能将过期会议作为当前可投稿会议展示。

## 测试与调试

```bash
node --test services/agenticRecommend.test.js
```

测试覆盖查询约束解析、单轮与二次检索、历史会议回退、严格截止日期要求、排序、Token 预算与工具注册。测试使用模拟检索和模型响应；真实服务联调需要 ChromaDB 与模型服务可用。

运行时可以检查 `[Multi-Agent]` 日志中的 `intent`、`trace`、`rounds`、`retrievalStats`、`historicalFallback`、`returned` 及 Token 统计，确认实际调度与过滤行为。进一步设计说明见 [AGENTIC_RECOMMEND.md](services/AGENTIC_RECOMMEND.md)。

## 使用边界与项目信息

- 学术推荐基于本地资源数据与向量索引，投稿日期及会议评级应以官方通知为准。
- 期刊自然语言 Agent 路由是后续扩展方向；当前保留独立期刊推荐接口。
- 本项目在原有 UAAS-API 开源教务服务基础上持续开发。保留原项目许可证、署名及相关说明；校园账号仅用于用户明确授权的服务，不应绕过第三方访问控制。
- 许可证详见 [LICENSE](LICENSE)。

---

## 上游项目原始说明

以下保留原 UAAS-API 的教务模块说明，便于维护与追溯来源；学术服务启动及接口以本页上方和当前源码为准。

### 高校教务系统 API(非官方)
University Academic Affairs System API(Google说的)， 简称UAAS-API

使用Koa.js构建的部分高校教务系统 API

通过跨站请求伪造(CSRF)，伪造正常请求获取数据，**本项目仅供学习，请勿使用于商业项目。**

> 请注意，如果你的学校没有在支持名单中，可以使用测试号进行测试！
> **测试号为 stuId: test，password: 123456**

## 已支持学校
目前已适配青果系统、强智系统，其他系统待补充。
1. 广东白云学院 10822 青果
2. 江西软件职业技术大学 13776 强智
3. 新疆理工学院 13558 强智
4. 广州番禺职业技术学院 12046 强智 【未完全支持】

## 支持的接口列表
1. 登录
2. 获取课表
3. 获取成绩
4. 获取原始成绩(青果系统)
5. 获取考勤

## 环境要求

NodeJS 16+

## 安装

```shell
git clone https://github.com/danbaixi/UAAS-API.git
cd UAAS-API
npm install
```
## 配置文件
拷贝`env.example`，重命名为`.env`，`SCHOOL_CODE`填学校代号，默认为`test`

## 运行

默认使用`3000`端口，可自行设置`.env`中的`PORT`

```shell
npm start
```

## 如何适配你的学校

### 1.找到你学校教务系统的类型
首先要了解你们学校教务系统使用的是哪个第三方系统，有`青果`、`强智`、`方正`等系统，不同系统的爬虫程序不一样。

### 2.需要掌握一些爬虫和网络请求知识
主要思路：使用`axios`模拟请求教务系统一些接口，通过`cheerio`解析网页数据，处理数据后以`json`格式返回。

### 3.目录说明
`public/school.json` 存放学校列表，需要填写一些教务系统信息

`controllers`和`routes`目录存放控制器和路由，所有学校都一样，不需要更改。

`services`存放爬虫服务，以学校代码为文件名，分别要实现`login`、`getCourseList`、`getScoreList`、`getAttendanceList`等方法。

`requests`存放爬虫请求列表，以学校代码为文件名，使用了`util/request.js`提供的`createRequest`方法去创建爬虫请求，供 `services`使用。

`util/responseInterceptors.js`存放响应拦截，主要用于判断token失效

### 4.观看视频讲解，动手开发
视频正在录制，待补充...

## API 文档说明

接口使用 ApiFox 管理，请访问在线文档阅读 API

[访问 API 在线文档](https://uaas-api.apifox.cn/)

## License

[The MIT License](https://github.com/danbaixi/UAAS-API/blob/main/LICENSE)
