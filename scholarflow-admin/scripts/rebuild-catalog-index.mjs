const base = process.env.ADMIN_BASE_URL || 'http://127.0.0.1:8088'
const username = process.env.ADMIN_USERNAME || 'admin'
const password = process.env.ADMIN_PASSWORD
if (!password) throw new Error('请在当前终端设置 ADMIN_PASSWORD')

async function post(path, options) {
  const response = await fetch(new URL(path, base), {
    ...options, method: 'POST', signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status)
  return response.json()
}

const { token } = await post('/api/session', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password })
})
const { queued } = await post('/api/catalog/index/rebuild', {
  headers: { Authorization: 'Bearer ' + token }
})
console.log('已登记索引任务：' + queued)
