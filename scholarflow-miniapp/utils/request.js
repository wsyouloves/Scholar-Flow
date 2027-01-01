const app = getApp()

function createRequest(options) {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token')

    if (options.needLogin !== false && !token) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      setTimeout(() => {
        wx.redirectTo({ url: '/pages/login/index' })
      }, 1500)
      reject(new Error('未登录'))
      return
    }

    const baseUrl = app.getConfig("baseUrl")
    const url = `${baseUrl}${options.url}`

    const header = {}
    // Use Authorization Bearer for JWT, fallback to legacy token header
    if (token) {
      if (token.startsWith('eyJ') || token.length > 40) {
        // Looks like a JWT
        header['Authorization'] = `Bearer ${token}`
      } else {
        // Legacy cookie-style token
        header['token'] = token
      }
    }
    if (options.header) {
      Object.assign(header, options.header)
    }

    let showLoading = false
    if (options.loading !== false) {
      showLoading = true
      wx.showLoading({ title: '正在加载', mask: true })
    }

    const requestOptions = {
      url,
      method: options.method || 'GET',
      timeout: options.timeout || 20000,
      header,
      data: options.data || {},
      success(res) {
        // 对于二进制类型的响应，直接返回数据
        if (options.responseType === 'blob' || options.responseType === 'arraybuffer') {
          // 小程序中 responseType: 'arraybuffer' 可能返回 ArrayBuffer 或字符串
          if (res.data instanceof ArrayBuffer || typeof res.data === 'string') {
            return resolve(res.data)
          } else {
            console.error('响应数据格式错误:', typeof res.data, res.data)
            return reject(new Error('响应数据格式错误'))
          }
        }
        
        // 默认处理 JSON 响应
        res = res.data
        switch (res.code) {
          case 0:
            return resolve(res)
          case -1:
            wx.showToast({ title: res.msg, icon: 'none' })
            reject(new Error(res.msg))
            break
          case 401:
          case 403:
            wx.showToast({ title: '登录已失效，请重新登录', icon: 'none' })
            wx.removeStorageSync('token')
            wx.removeStorageSync('userInfo')
            setTimeout(() => {
              wx.redirectTo({ url: '/pages/login/index' })
            }, 1000)
            reject(new Error('登录已失效'))
            break
          default:
            wx.showToast({ title: '服务开小差啦！', icon: 'none' })
            reject(new Error('服务异常'))
            break
        }
      },
      fail(err) {
        console.error('网络请求失败:', err)
        wx.showToast({ title: '网络请求失败', icon: 'none' })
        reject(err)
      },
      complete() {
        if (showLoading) {
          wx.hideLoading()
        }
      }
    }

    // 添加 responseType 配置
    if (options.responseType) {
      requestOptions.responseType = options.responseType
    }

    wx.request(requestOptions)
  })
}

module.exports = createRequest
