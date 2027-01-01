const app = getApp()
import { getNowWeek } from '../../utils/util'
import {
  getCourseListRequest,
  getMeetingsListRequest,
  getJournalsListRequest,
  getPersonalizedRecommendRequest
} from '../../api/main'

const mockConferences = [
  { id: 1, title: 'SIGMOD 2027', type: 'conference', ccfLevel: 'CCF A',
    ddlTimestamp: new Date(2026, 3, 18, 19, 59, 0).getTime(), category: '数据库/数据挖掘' },
  { id: 2, title: 'SCA 2026', type: 'conference', ccfLevel: 'CCF B',
    ddlTimestamp: new Date(2026, 3, 18, 19, 59, 59).getTime(), category: '计算机图形学与多媒体' },
  { id: 3, title: 'SMC 2026', type: 'conference', ccfLevel: 'CCF C',
    ddlTimestamp: new Date(2026, 3, 20, 14, 59, 59).getTime(), category: '交叉/综合/新兴' }
];

const mockJournals = [
  { id: 1, title: 'CSUR 2026', type: 'journal', ccfLevel: 'CCF A',
    ddlTimestamp: new Date(2026, 6, 18, 19, 59, 0).getTime(), category: '计算机综合' },
  { id: 2, title: 'TOSEM 2026', type: 'journal', ccfLevel: 'CCF B',
    ddlTimestamp: new Date(2026, 3, 18, 19, 59, 59).getTime(), category: '软件工程' },
  { id: 3, title: 'JMLR 2026', type: 'journal', ccfLevel: 'CCF C',
    ddlTimestamp: new Date(2026, 3, 20, 14, 59, 59).getTime(), category: '人工智能' }
]

Page({
  data: {
    navList: [
      { title: '查课表', icon: '/asset/imgs/course.png', path: '/pages/course/index' },
      { title: '查成绩', icon: '/asset/imgs/score.png', path: '/pages/score/index' },
      { title: '推荐投稿', icon: '/asset/imgs/attendance.png', path: '/pages/recommend/index' },
      { title: '我的收藏', icon: '/asset/imgs/calendar.png', path: '/pages/mine/index' },
    ],
    startDate: '',
    totalWeek: 20,
    nowWeek: 9,
    todayWeekText: '',
    todayCourseList: [],
    recentDeadlineList: [],
    allMeetings: [],
    allJournals: []
  },

  onLoad() {
    const token = wx.getStorageSync('token')
    if (!token) {
      wx.redirectTo({ url: '/pages/login/index' })
      wx.showToast({ title: '暂未登录，请先登录', icon: 'none', duration: 1000 });
      return
    }

    const courseCache = wx.getStorageSync('courses')
    if (!courseCache || !courseCache.length) {
      getCourseListRequest().then(res => {
        wx.setStorageSync('courses', res.data)
        this.syncWeekAndRefresh()
        this.getCourseColor()
      }).catch(() => {})
    } else {
      this.syncWeekAndRefresh()
      this.getCourseColor()
    }
    this.loadAllDeadlines();
    // 推荐数据已在登录时预加载，此处不再重复请求
  },

  onShow() {
    this.syncWeekAndRefresh()
  },

  getCourseColor() {
    let color = wx.getStorageSync('courseColor')
    if (color) {
      this.setData({ courseColor: color })
    }
  },

  getTodayCourseList() {
    const courseList = wx.getStorageSync('courses') || []
    if (!courseList.length) {
      this.setData({ todayCourseList: [] })
      return
    }
    const nowWeeks = this.data.nowWeek
    const todayWeek = this.data.todayWeek
    let todayCourseList = courseList.filter(item => {
      const weeksArray = item.weeks
      return item.week === todayWeek && weeksArray.includes(nowWeeks)
    }).sort((a, b) => a.section - b.section)
    .map(item => {
      let cleanSection = ''
      if (item.rawSection) {
        const match = item.rawSection.match(/\[(.*?)\]/)
        cleanSection = match ? match[1] : ''
      }
      return { ...item, cleanSection }
    })
    this.setData({ todayCourseList })
  },

  syncWeekAndRefresh() {
    const startDate = wx.getStorageSync('courseStartDate')
    const nowWeek = wx.getStorageSync('courseNowWeek')
    if (startDate && nowWeek) {
      this.setData({ startDate, nowWeek })
    } else {
      const defaultWeek = getNowWeek('2026/03/02', 20)
      this.setData({ startDate: '2026/03/02', nowWeek: defaultWeek })
    }

    let todayWeekNum = new Date().getDay()
    let displayWeek = todayWeekNum === 0 ? 7 : todayWeekNum
    this.setData({ todayWeek: displayWeek })
    this.getTodayCourseList()
  },

  goCourseDetail(e) {
    let info = e.currentTarget.dataset.info
    wx.navigateTo({
      url: '/pages/course-detail/index?info=' + JSON.stringify(info),
    })
  },

  // Load deadlines from server
  async loadAllDeadlines() {
    try {
      const [meetingsRes, journalsRes] = await Promise.all([
        getMeetingsListRequest().catch(() => ({ data: [] })),
        getJournalsListRequest().catch(() => ({ data: [] }))
      ]);

      const meetings = meetingsRes.data || [];
      const journals = journalsRes.data || [];

      const now = Date.now();
      let allItems = [
        ...meetings.map(m => ({
          ...m, type: 'conference',
          ddlTimestamp: m.ddlTimestamp,
          deadlineText: this.formatDeadlineText(m.ddlTimestamp),
          deadlineDate: this.formatDeadlineDate(m.ddlTimestamp)
        })),
        ...journals.map(j => ({
          ...j, type: 'journal',
          ddlTimestamp: j.ddlTimestamp || Date.now() + 30 * 24 * 3600 * 1000,
          deadlineText: j.ddlTimestamp ? this.formatDeadlineText(j.ddlTimestamp) : '长期征稿',
          deadlineDate: j.ddlTimestamp ? this.formatDeadlineDate(j.ddlTimestamp) : '日期待定'
        }))
      ];

      let validItems = allItems
        .filter(item => item.ddlTimestamp > now)
        .sort((a, b) => a.ddlTimestamp - b.ddlTimestamp)
        .slice(0, 3);

      this.setData({ recentDeadlineList: validItems });
      // 直接调用更新推荐状态（从缓存读取）
      this.updateDeadlineRecommendedStatus();
    } catch (err) {
      console.error('加载截止数据失败', err);
      this.loadMockDeadlines();
    }
  },

  formatDeadlineText(timestamp) {
    if (!timestamp) return '日期待定';
    const now = Date.now();
    const diff = timestamp - now;
    if (diff <= 0) return '已截止';
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${days}天${hours}小时`;
    if (hours > 0) return `${hours}小时`;
    return '即将截止';
  },

  formatDeadlineDate(timestamp) {
    if (!timestamp) return '日期待定';
    const date = new Date(timestamp);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return `${month}月${day}日`;
  },

  loadMockDeadlines() {
    let allItems = [...mockConferences, ...mockJournals].map(item => ({
      ...item,
      deadlineText: this.formatDeadlineText(item.ddlTimestamp),
      deadlineDate: this.formatDeadlineDate(item.ddlTimestamp)
    }));
    let validItems = allItems.filter(item => item.ddlTimestamp > Date.now())
      .sort((a,b) => a.ddlTimestamp - b.ddlTimestamp).slice(0,3);
    this.setData({ recentDeadlineList: validItems });
    // 直接调用更新推荐状态（从缓存读取）
    this.updateDeadlineRecommendedStatus();
  },

  onDeadlineTap(e) {
    const item = e.currentTarget.dataset.item;
    if (item.type === 'conference') {
      wx.navigateTo({
        url: `/pages/meetings-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
      });
    } else if (item.type === 'journal') {
      wx.navigateTo({
        url: `/pages/journals-detail/index?item=${encodeURIComponent(JSON.stringify(item))}`
      });
    }
  },

  updateDeadlineRecommendedStatus() {
    // 从缓存读取推荐数据
    const recommendations = wx.getStorageSync('meetingRecommendations') || [];
    const { recentDeadlineList } = this.data;
    
    if (!recentDeadlineList.length || !recommendations.length) return;
    
    const recommendedIds = new Set(recommendations.map(rec => rec.id));
    const updatedList = recentDeadlineList.map(item => ({
      ...item, isRecommended: recommendedIds.has(item.id)
    }));
    this.setData({ recentDeadlineList: updatedList });
  },

  nav(e) {
    const index = e.currentTarget.dataset.index
    const path = this.data.navList[index].path
    wx.navigateTo({
      url: path,
      fail() {
        wx.switchTab({ url: path })
      }
    })
  },

  // 退出登录
  logout() {
    wx.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          // 清除本地存储的用户信息
          wx.removeStorageSync('token')
          wx.removeStorageSync('userInfo')
          wx.removeStorageSync('courses')
          wx.removeStorageSync('courseStartDate')
          wx.removeStorageSync('courseNowWeek')
          wx.removeStorageSync('courseColor')
          
          // 跳转到登录页面
          wx.redirectTo({ url: '/pages/login/index' })
        }
      }
    })
  }
})
