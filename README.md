# ScholarFlow — 智能学术知识服务平台

**面向科研人员与高校学生的学术资源检索、个性化投稿推荐和运营管理平台。**

![Java](https://img.shields.io/badge/Java-17-ED8B00?logo=openjdk&logoColor=white) ![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3-6DB33F?logo=springboot&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-Koa-339933?logo=nodedotjs&logoColor=white) ![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white) ![WeChat](https://img.shields.io/badge/WeChat-Mini%20Program-07C160?logo=wechat&logoColor=white) ![AI](https://img.shields.io/badge/AI-Multi--Agent%20%26%20Agentic%20RAG-64748B)

## 项目简介

ScholarFlow 将用户端学术检索、智能推荐服务与后台学术资源治理整合为一套应用。用户可以通过研究主题及 CCF 等级等需求检索会议、获取个性化会议与期刊推荐、管理收藏及获取投稿模板；运营人员可以维护会议和期刊目录、执行批量导入导出及触发索引更新。项目基于原有云小慧小程序与 UAAS-API 教务服务扩展，新增了独立的学术运营管理端和多智能体推荐链路。

<table>
  <tr>
    <td><img src="img/index.png" alt="index" width="300"></td>
    <td><img src="img/page1.png" alt="page1" width="300"></td>
    <td><img src="img/page2.png" alt="page2" width="300"></td>
  </tr>
</table>



![page3](img/page3.png)

## 系统架构

```mermaid
flowchart LR
    subgraph User[用户端]
        WX[微信小程序]
    end
    subgraph AI[智能学术服务 Node.js / Koa]
        API[学术 REST API]
        S[Supervisor]
        R[Retrieval Agent]
        P[Recommendation Agent]
        E[Evaluation Agent]
        W[Catalog Index Worker]
        DB[(SQLite)]
        API --> S --> R --> P --> E
        E -->|Reflection 二次检索| R
        E -->|返回候选及理由| API
        API --> DB
    end
    subgraph Admin[运营管理 Spring Boot + Vue 3]
        WEB[Vue 3 管理页面]
        JAVA[Spring Boot 管理 API]
        MYSQL[(MySQL)]
        Q[索引任务队列]
        WEB --> JAVA --> MYSQL
        JAVA --> Q
    end
    WX --> API
    R --> CH[(ChromaDB)]
    S -.-> LLM[GLM-4-Flash]
    E -.-> LLM
    P -.-> LLM
    Q -. 任务领取 / 结果回报 .-> W
    W --> CH
    DB -. 目录迁移脚本 .-> JAVA
```

> SQLite 与 MySQL 是不同服务的数据存储。仓库包含目录迁移、索引任务队列和 Node.js 消费端，索引同步需要启用并配置对应服务；不假定所有后台编辑会实时双向同步至 SQLite。期刊自然语言 Agentic RAG 尚未接入，当前提供独立期刊推荐接口。

## 核心功能

| 模块             | 功能                                                         |
| ---------------- | ------------------------------------------------------------ |
| 学术资源服务     | 会议与期刊列表、标题 / 类别 / CCF 等级筛选、详情、收藏、投稿模板 |
| Multi-Agent 协同 | Supervisor-Worker 范式、统一 Agent 基座、工具注册与请求级共享上下文 |
| Agentic RAG      | 查询改写、语义召回、等级与截止期约束、个性化重排、候选评估、Reflection 二次检索 |
| 推理成本控制     | 最大两轮检索、模型 Token 预算估算、输出上限、异常降级        |
| 用户端           | 微信小程序原生页面、智能会议检索、个性化投稿推荐、登录与校园课程服务 |
| 运营管理         | 会议 / 期刊 CRUD、分页搜索、CCF 筛选、工作台统计、Excel 批量导入导出 |
| 管理认证         | Spring Security JWT、管理员认证、审计日志相关实现            |
| 目录治理         | 旧 SQLite 目录迁移、索引重建任务、任务领取与结果回报、Node.js 索引工作器 |

## 核心检索流程

```mermaid
flowchart TD
    U[用户自然语言查询 / 课程画像] --> S[Supervisor: 意图识别与查询改写]
    S --> R[Retrieval Agent: ChromaDB 召回与硬条件过滤]
    R --> P[Recommendation Agent: 个性化重排]
    P --> E[Evaluation Agent: 结果评估]
    E --> D{结果不足且还有迭代预算?}
    D -->|是| REF[Reflection: 生成补充查询]
    REF --> R
    D -->|否| F[生成推荐理由与结构化结果]
```

例如：输入「计算机视觉 CCF B 类以上会议」，系统将检索主题与等级约束分离，结合向量距离、行为偏好和截止日期筛选候选。普通主题检索没有可投稿会议时可回退到明确标注的历史参考；明确要求未截止的查询不会放宽日期条件。推荐结果来自数据库中的候选，不凭空生成会议记录。

Token 预算是模型调用侧的本地估算与输出上限控制，不是跨服务精确计费；Embedding Token 不包含在该预算内。

## 技术栈

| 子系统   | 技术                                                         |
| -------- | ------------------------------------------------------------ |
| 用户端   | 微信原生小程序、JavaScript、WXML、WXSS、Vant Weapp           |
| 智能服务 | Node.js、Koa、Axios、sql.js（SQLite）、ChromaDB、GLM-4-Flash |
| 管理前端 | Vue 3、Vite、Element Plus、Axios                             |
| 管理后端 | Java 17、Spring Boot 3、MyBatis-Plus、MySQL 8、Spring Security JWT、OpenAPI |
| 部署     | Docker Compose（管理端）、Nginx（管理页面）、独立 ChromaDB 服务、Nodemon / PM2（Node.js） |

## 仓库结构

```text
ScholarFlow/
├── README.md
├── .gitignore
├── scholarflow-miniapp/             # 微信小程序（原 yunxiaohui-main）
│   ├── api/
│   ├── pages/
│   ├── utils/
│   ├── asset/
│   ├── config.js
│   └── package.json
├── scholarflow-api/                 # 智能推荐服务（原 UAAS-API-main）
│   ├── controllers/
│   ├── routers/
│   ├── routes/
│   ├── database/
│   ├── services/
│   │   ├── agenticRecommend.js
│   │   ├── agenticRecommend.test.js
│   │   ├── catalogIndexWorker.js
│   │   └── catalogIndexWorker.test.js
│   ├── scripts/
│   ├── util/
│   ├── .env.example
│   └── package.json
└── scholarflow-admin/               # 独立运营管理平台
    ├── admin-server/                # Spring Boot + Maven
    │   ├── src/
    │   ├── Dockerfile
    │   └── pom.xml
    ├── admin-web/                   # Vue 3 + Vite
    │   ├── src/
    │   ├── Dockerfile
    │   └── package.json
    ├── docker/compose.yml
    ├── scripts/
    └── sql/schema.sql
```

上述为推荐的单仓库布局，各子工程保留原有入口、依赖清单和独立启动方式。

## 本地运行

### 1. 智能推荐服务

需要 Node.js、npm、兼容的 ChromaDB 服务（默认 `localhost:8000`）以及已配置的 LLM / Embedding 凭据。根据 `scholarflow-api/.env.example` 创建本地 `.env`，实际参数以当前源码及配置模板为准。

```bash
cd scholarflow-api
npm ci
# 首次初始化空开发索引时执行（需要可用的资源数据和 Embedding API）
node scripts/initMeetingsVector.js
node scripts/initJournalsVector.js
npm start
```

服务默认端口 `3000`。已有 ChromaDB 索引请先备份并核对初始化脚本行为，避免错误重建真实数据。运行时 SQLite 数据库由现有初始化流程管理，不应提交包含用户记录的实际数据库文件。

### 2. 微信小程序

从仓库根目录执行：

```bash
cd scholarflow-miniapp
npm ci
```

用微信开发者工具导入 `scholarflow-miniapp`，配置自己的合法 AppID 和后端服务地址（`config.js`），执行「工具 → 构建 npm」后编译。真机使用手机可访问的 HTTPS 服务，具体域名规则按实际微信项目配置。投稿推荐页面为 `pages/recommend/index`。

### 3. 后台运营管理端

需要 Docker Compose，或 Java 17、Maven、Node.js/npm 和 MySQL 8。参考 [管理端说明](scholarflow-admin/README.md)，先在 `scholarflow-admin` 本地创建 `.env`，配置 `ADMIN_DB_PASSWORD`、`MYSQL_ROOT_PASSWORD`、`ADMIN_JWT_KEY`（符合项目长度和 Base64 编码要求）、`ADMIN_PASSWORD_HASH`（BCrypt）等环境变量；不要提交实际值。

Docker 方式（从仓库根目录执行）：

```bash
cd scholarflow-admin
docker compose --env-file .env -f docker/compose.yml up --build
```

默认管理端地址 `http://localhost:8088`，接口文档 `http://localhost:8088/swagger-ui.html`。

也可以准备 MySQL 数据库及配置后分别启动 `admin-server` 与 `admin-web`：

```bash
# 管理服务：在 scholarflow-admin/admin-server 中执行
mvn spring-boot:run
# 管理页面：另开终端，在 scholarflow-admin/admin-web 中执行
npm ci
npm run dev
```

### 4. 目录迁移与向量索引治理（可选）

管理端提供旧目录迁移脚本。使用 Node.js 22.13 或以上版本，从 `scholarflow-admin` 运行以下命令先做只读预检：

```bash
node scripts/migrate-legacy.mjs "../scholarflow-api/data/researchmate.db"
```

仅在备份数据并确认目标管理库后，配置本地 `ADMIN_USERNAME`、`ADMIN_PASSWORD` 与必要的 `ADMIN_BASE_URL`，追加 `--apply` 执行迁移。该操作涉及会议与期刊目录，不迁移原库用户、收藏与行为记录。

索引治理包含 `CatalogIndexController`、`CatalogIndexQueue` 和 Node.js `catalogIndexWorker.js`。启用工作器需要设置 `CATALOG_INDEX_WORKER=true`、`CATALOG_FEED_URL` 和与管理端匹配的 `CATALOG_FEED_KEY`；请核对管理端的相应私有配置及数据源模式。管理端提供索引任务触发脚本 `scripts/rebuild-catalog-index.mjs`。只在受控环境中执行索引重建，并验证任务完成状态、实际向量索引与当前 API 查询的数据一致性。

## 接口摘要

| 类型           | 接口 / 入口                                                  |
| -------------- | ------------------------------------------------------------ |
| 会议、期刊列表 | `GET /meetings/list`、`GET /journals/list`                   |
| 智能会议检索   | `GET /recommend/personalized?q=...`                          |
| 个性化推荐     | `GET /recommend/personalized`、`GET /journals/personalized`  |
| 用户服务       | `/api/auth/login`、`/api/auth/wechat-login`、`/api/favorites`、`/event` |
| 投稿模板       | `/templates/word/:type/:id`、`/templates/latex/:type/:id`    |
| 管理端         | 独立 Spring Boot API，详细接口参见 Swagger UI                |
| 索引任务       | `/api/catalog/index/rebuild`、`/internal/catalog/index/claim`、`/internal/catalog/index/result`（按认证及内部访问要求使用） |

## 测试与状态

在智能服务目录运行：

```bash
node --test services/agenticRecommend.test.js
node --test services/catalogIndexWorker.test.js

```

前者覆盖 Agent 调度链路、查询约束、Reflection、历史回退和预算控制；后者针对索引工作器。模拟测试与真实服务联调是不同环节：实际推荐效果依赖模型、索引及资源数据的有效性。运行时通过 `[Multi-Agent]` 日志查看真实 Agent 轨迹、轮次、召回统计和 Token 报告。管理端的测试可通过 Maven 测试入口执行，部署后还应检查 CRUD、授权访问及索引任务闭环。

