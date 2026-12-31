# UAAS-API 项目配置指南

本项目是一个基于 RAG（检索增强生成）的学术会议/期刊推荐系统，支持智能课程匹配、个性化推荐和订阅消息推送。

## 目录

- [环境要求](#环境要求)
- [快速开始](#快速开始)
- [详细配置步骤](#详细配置步骤)
- [常见问题](#常见问题)
- [API接口说明](#api接口说明)

---

## 环境要求

| 依赖           | 版本要求   | 说明                       |
| -------------- | ---------- | -------------------------- |
| Node.js        | >= 18.17.0 | 推荐 v20+                  |
| Docker         | >= 20.10   | 用于运行 Chroma 向量数据库 |
| npm            | >= 9.0     | 或使用 cnpm                |
| 微信开发者工具 | 最新版     | 用于小程序调试             |

---

## 快速开始

```bash
# 1. 克隆项目
cd UAAS-API
# 2. 安装 cnpm
npm install -g cnpm --registry=https://registry.npmmirror.com
npm install chromadb openai axios  
# 3. 安装项目依赖
cnpm install

# 4. 安装 dotenv
cnpm install dotenv


# 5. 启动 Chroma 向量数据库（Docker 容器）
docker run -p 8000:8000 chromadb/chroma

# 6. 初始化向量数据（新开一个终端）
node scripts/initMeetingsVector.js
node scripts/initJournalsVector.js

# 7. 启动后端服务
npm start
```