# ScholarFlow Admin

独立的会议与期刊管理后台。管理端使用 Vue 3、Element Plus 和 Axios，服务端使用 Java 17、Spring Boot 3、MyBatis-Plus、MySQL 和 Spring Security JWT。

## 运行

1. 在当前终端准备环境变量 `ADMIN_DB_PASSWORD`、`MYSQL_ROOT_PASSWORD`、`ADMIN_JWT_KEY` 和 `ADMIN_PASSWORD_HASH`。签名密钥使用至少 32 字节的随机数据并做 Base64 编码。密码哈希使用 BCrypt，例如通过 `htpasswd -nBC 12 admin` 交互生成，取输出中的哈希部分。`ADMIN_USERNAME` 默认是 `admin`。
2. 从项目根目录运行 `docker compose -f docker/compose.yml up --build`。
3. docker compose --env-file .env -f docker/compose.yml up --build
4. 打开 http://localhost:8088 登录。接口文档位于 http://localhost:8088/swagger-ui.html。
5. 本地开发时，可准备独立的 MySQL 8 实例及 `scholarflow_admin` 数据库。服务端在 `admin-server` 执行 `mvn spring-boot:run`，前端在 `admin-web` 执行 `npm install` 和 `npm run dev`。Vite 将前端的 API 请求转发到 8080。

## 管理功能

会议和期刊支持增删改查、分页、标题搜索、分类与 CCF 筛选。会议可维护地点与截稿日期，期刊可维护 ISSN 和投稿链接。工作台展示数量和各类型的 CCF 等级分布。

在会议或期刊页下载对应的 Excel 模板，填写后上传 .xlsx。标题与 CCF 等级为必填，等级填 A、B、C 或 None。每批最多 2000 行，同类型内重复标题或原始编号会使当前批次回滚。导出可以作为下一批导入的数据格式。

## 从原项目迁移

用 Node.js 22.13 或以上版本，在管理员项目根目录执行只读预检。

```bat
node scripts/migrate-legacy.mjs "..\UAAS-API-main\data\researchmate.db"
```

启动后台并在当前终端设置 `ADMIN_USERNAME`、`ADMIN_PASSWORD` 后，使用同一命令并附加 `--apply`。本地开发直连服务端时，设置 `ADMIN_BASE_URL=http://127.0.0.1:8080`。迁移按资源类型提交，每类是独立事务。先迁入空后台库，核对工作台数量。原始编号保存在 `legacyId`，CCF 等级从 `CCF A` 转换为 `A`。原库的用户、收藏和行为记录不参与迁移。

原 Node.js 服务继续从自己的 SQLite 提供小程序接口。后台的编辑保存在独立 MySQL，未来同步需定义发布方式及删除语义。ChromaDB 的期刊推荐索引继续由原项目维护。

这几个值都是你为 ScholarFlow Admin 单独生成的。用 Docker Compose 启动时，把它们放在项目根目录的 **`.env`** 文件里：

```
D:\yanjiusheng\xmu\scholarflow-admin\.env
```

## 1. 生成数据库密码和 JWT 密钥

在 PowerShell 运行下面这段。它会输出三行配置，每行各自使用 32 字节的随机数据。把输出复制到 `.env`。

```
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    foreach ($name in @('ADMIN_DB_PASSWORD', 'MYSQL_ROOT_PASSWORD', 'ADMIN_JWT_KEY')) {
        $bytes = New-Object byte[] 32
        $rng.GetBytes($bytes)
        "$name=$([Convert]::ToBase64String($bytes))"
    }
} finally {
    $rng.Dispose()
}
```

- `ADMIN_DB_PASSWORD` 是 Spring Boot 连接 MySQL 时使用的密码。
- `MYSQL_ROOT_PASSWORD` 是 MySQL 的 `root` 管理密码。
- `ADMIN_JWT_KEY` 是 Spring Boot 用来签发和验证登录令牌的密钥。

## 2. 生成后台登录密码的哈希

启动 Docker Desktop，然后在 PowerShell 运行：

```
docker run --rm -it httpd:2.4-alpine htpasswd -nBC 12 admin
```

按提示输入两次你想用来登录后台的密码。命令会输出类似 `admin:$2y$12$...` 的一行。复制 `admin:` **后面的完整哈希**，用英文单引号包起来。登录网页时输入你刚刚设置的密码。 [Apache htpasswd 文档](https://httpd.apache.org/docs/2.4/en/programs/htpasswd.html)

## 3. 保存 `.env` 并启动

`.env` 最终有五行。将示例中的占位符替换为你刚才生成的值。**保留哈希两边的英文单引号**，这样 Compose 会按原样读取其中的 `$`。保存时确认文件名是 `.env`，并把文件留在本机。 [Docker Compose 环境变量文档](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)

```
ADMIN_DB_PASSWORD=替换为第一步生成的对应值
MYSQL_ROOT_PASSWORD=替换为第一步生成的对应值
ADMIN_JWT_KEY=替换为第一步生成的对应值
ADMIN_USERNAME=admin
ADMIN_PASSWORD_HASH='替换为第二步生成的完整哈希'
```

然后在 PowerShell 执行：

```
Set-Location 'D:\yanjiusheng\xmu\scholarflow-admin'
docker compose --env-file .env -f docker/compose.yml up --build
```

启动后打开 [后台登录页](http://localhost:8088)，用户名用 `admin`，密码用第 2 步输入的原始密码。

```
Set-Location 'D:\yanjiusheng\xmu\scholarflow-admin'
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new(
    '', (Read-Host '后台登录密码' -AsSecureString)
).Password
try {
    & 'D:\web\node.exe' scripts/migrate-legacy.mjs '..\UAAS-API-main\data\researchmate.db' --apply
} finally {
    Remove-Item Env:ADMIN_PASSWORD
}
```

```
node scripts/migrate-legacy.mjs 'F:\huiyi\share\实习项目\UAAS-API-main\data\researchmate.db'
```



```
$env:ADMIN_USERNAME = 'admin'
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new(
    '', (Read-Host '12345' -AsSecureString)
).Password
try {
    node scripts/migrate-legacy.mjs 'F:\huiyi\share\xmu\UAAS-API-main\data\researchmate.db' --apply
} finally {
    Remove-Item Env:ADMIN_PASSWORD
}

```

