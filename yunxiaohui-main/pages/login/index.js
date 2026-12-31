import { wechatLoginRequest, studentLoginRequest, getPersonalizedRecommendRequest, getJournalsPersonalizedRequest, getMeetingsListRequest, getJournalsListRequest } from "../../api/main"

Page({
  data: {
    stuId: '',
    password: '',
    saveCount: true,
    loginMode: 'wechat', // 'wechat' or 'student'
  },

  onLoad(options) {
    this.initAccount()
  },

  initAccount() {
    const accountCache = wx.getStorageSync("account")
    if (accountCache) {
      this.setData({ ...accountCache })
    }
  },

  // WeChat login — primary method
  handleWechatLogin() {
    const that = this
    wx.showLoading({ title: '登录中' })

    wx.login({
      success(res) {
        if (res.code) {
          // Get user profile if authorized
          wx.getUserProfile({
            desc: '用于完善用户资料',
            success(profileRes) {
              wechatLoginRequest({
                code: res.code,
                nickname: profileRes.userInfo.nickName,
                avatar_url: profileRes.userInfo.avatarUrl
              }).then(apiRes => {
                that.handleLoginSuccess(apiRes)
              }).catch(() => {
                wx.hideLoading()
              })
            },
            fail() {
              // User denied profile access, still login with code only
              wechatLoginRequest({ code: res.code }).then(apiRes => {
                that.handleLoginSuccess(apiRes)
              }).catch(() => {
                wx.hideLoading()
              })
            }
          })
        } else {
          wx.hideLoading()
          wx.showToast({ title: '微信登录失败', icon: 'none' })
        }
      },
      fail() {
        wx.hideLoading()
        wx.showToast({ title: '微信登录失败，请重试', icon: 'none' })
      }
    })
  },

  // Student ID login — fallback / dev mode
  handleStudentLogin() {
    const that = this
    const postData = {
      stuId: that.data.stuId,
      password: that.data.password
    }

    if (!postData.stuId || !postData.password) {
      wx.showToast({ title: '请输入学号和密码', icon: 'none' })
      return
    }

    wx.showLoading({ title: '登录中' })

    studentLoginRequest(postData).then(res => {
      that.handleLoginSuccess(res)
    }).catch(() => {
      wx.hideLoading()
    })
  },

  handleLoginSuccess(res) {
    wx.hideLoading()
    const token = res.data.token
    const userInfo = res.data.user

    wx.setStorageSync('token', token)
    wx.setStorageSync('userInfo', userInfo)

    // Update global data
    const app = getApp()
    app.globalData.token = token
    app.globalData.userInfo = userInfo

    if (this.data.saveCount && this.data.stuId) {
      wx.setStorageSync('account', { stuId: this.data.stuId, password: this.data.password })
    } else {
      wx.removeStorageSync('account')
    }

    wx.showToast({ title: '登录成功', icon: 'none' })
    
    // 预加载推荐数据（异步执行，不阻塞页面跳转）
    this.preloadRecommendData()
    
    setTimeout(() => {
      wx.switchTab({ url: '/pages/index/index' })
    }, 1000)
  },

  // 预加载推荐数据到本地存储
  async preloadRecommendData() {
    try {
      const [meetingRecRes, journalRecRes, meetingsRes, journalsRes] = await Promise.all([
        getPersonalizedRecommendRequest().catch(() => ({ data: [] })),
        getJournalsPersonalizedRequest().catch(() => ({ data: [] })),
        getMeetingsListRequest().catch(() => ({ data: [] })),
        getJournalsListRequest().catch(() => ({ data: [] }))
      ])
      
      // 存储到本地
      wx.setStorageSync('meetingRecommendations', meetingRecRes.data || [])
      wx.setStorageSync('journalRecommendations', journalRecRes.data || [])
      wx.setStorageSync('allMeetings', meetingsRes.data || [])
      wx.setStorageSync('allJournals', journalsRes.data || [])
      wx.setStorageSync('recommendDataLoaded', true)
      
      console.log('推荐数据预加载完成')
    } catch (e) {
      console.error('预加载推荐数据失败', e)
    }
  },

  // Switch login mode
  switchLoginMode() {
    this.setData({
      loginMode: this.data.loginMode === 'wechat' ? 'student' : 'wechat'
    })
  },

  switchStatus() {
    this.setData({ saveCount: !this.data.saveCount })
  }
})
