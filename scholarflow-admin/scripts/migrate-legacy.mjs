import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const [source, mode] = process.argv.slice(2)
if (!source || (mode && mode !== '--apply')) {
  throw new Error('用法：node scripts/migrate-legacy.mjs <SQLite 路径> [--apply]')
}

async function openSource(file) {
  let sqlite
  try {
    sqlite = await import('node:sqlite')
  } catch (error) {
    if (error.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw error
  }
  if (sqlite) {
    const db = new sqlite.DatabaseSync(file, { readOnly: true })
    return { rows: sql => db.prepare(sql).all(), close: () => db.close() }
  }

  // Node 18 uses the existing UAAS-API SQLite dependency and opens an in-memory copy.
  const require = createRequire(resolve(dirname(file), '..', 'package.json'))
  let initSqlJs
  try {
    initSqlJs = require('sql.js')
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    throw new Error('未找到旧项目已安装的 sql.js，请传入原项目 data 目录下的 SQLite 文件', { cause: error })
  }
  const SQL = await initSqlJs()
  const db = new SQL.Database(await readFile(file))
  return {
    rows(sql) {
      const [result] = db.exec(sql)
      return result ? result.values.map(values =>
        Object.fromEntries(result.columns.map((column, index) => [column, values[index]]))) : []
    },
    close: () => db.close()
  }
}

const db = await openSource(source)
const catalog = {}
try {
  for (const [kind, table] of [['meeting', 'meetings'], ['journal', 'journals']]) {
    const rows = db.rows(`SELECT * FROM ${table} ORDER BY id`)
    catalog[kind] = rows.map(({ id, created_at, updated_at, ...fields }) => {
      const normalized = Object.fromEntries(
        Object.entries(fields).map(([key, value]) => [
          key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value
        ])
      )
      normalized.ccfLevel = (normalized.ccfLevel || 'None').trim().replace(/^CCF\s+/i, '')
      if (!['A', 'B', 'C', 'None'].includes(normalized.ccfLevel)) {
        throw new Error(`无法识别 ${kind} 原始编号 ${id} 的 CCF 等级`)
      }
      return { legacyId: id, ...normalized }
    })
    console.log(`${kind}: ${rows.length}`)
  }
} finally {
  db.close()
}

if (mode === '--apply') {
  const base = process.env.ADMIN_BASE_URL || 'http://127.0.0.1:8088'
  const username = process.env.ADMIN_USERNAME || 'admin'
  const password = process.env.ADMIN_PASSWORD
  if (!password) throw new Error('请向当前会话设置 ADMIN_PASSWORD')
  async function send(path, payload, token) {
    const headers = { 'Content-Type': 'application/json' }
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await fetch(new URL(path, base), {
      method: 'POST', headers, body: JSON.stringify(payload)
    })
    if (!response.ok) throw new Error(`${path} 返回 HTTP ${response.status}`)
    return response.json()
  }
  const { token } = await send('/api/session', { username, password })
  for (const [kind, rows] of Object.entries(catalog)) {
    if (rows.length) {
      const { imported } = await send(`/api/catalog/${kind}/import`, rows, token)
      console.log(`已导入 ${kind}: ${imported}`)
    }
  }
}
