const createRequest = require('../utils/request')

// ===== Auth =====
export function wechatLoginRequest(data) {
  return createRequest({
    url: '/api/auth/wechat-login',
    method: 'POST',
    data,
    needLogin: false
  })
}

export function studentLoginRequest(data) {
  return createRequest({
    url: '/api/auth/login',
    method: 'POST',
    data,
    needLogin: false
  })
}

export function getProfileRequest() {
  return createRequest({
    url: '/api/auth/profile'
  })
}

export function updateProfileRequest(data) {
  return createRequest({
    url: '/api/auth/profile',
    method: 'PUT',
    data
  })
}

// ===== Legacy Login (backward compat) =====
export function loginRequest(data) {
  return createRequest({
    url: '/login',
    method: 'POST',
    data,
    needLogin: false
  })
}

export function initLoginRequest(data) {
  return createRequest({
    url: '/login-init',
    data,
    needLogin: false
  })
}

export function loginWithVerifyRequest(data) {
  return createRequest({
    url: '/login-verify',
    method: 'POST',
    data,
    needLogin: false
  })
}

// ===== Academic Data =====
export function getScoreListRequest(data) {
  return createRequest({ url: '/scores', data })
}

export function getRawScoreListRequest(data) {
  return createRequest({ url: '/raw-scores', data })
}

export function getCourseListRequest(data) {
  return createRequest({ url: '/courses', data })
}

// ===== Meetings & Recommendations =====
export function getMeetingsListRequest() {
  return createRequest({ url: '/meetings/list', needLogin: false })
}

export function getPersonalizedRecommendRequest(query = '') {
  const q = typeof query === 'string' ? query.trim().slice(0, 1000) : ''
  return createRequest({
    url: '/recommend/personalized',
    method: 'GET',
    data: q ? { q } : {},
    needLogin: Boolean(q),
    timeout: 60000,
    loading: false
  })
}

// ===== Journals =====
export function getJournalsListRequest() {
  return createRequest({ url: '/journals/list', needLogin: false })
}

export function getJournalsPersonalizedRequest() {
  return createRequest({ url: '/journals/personalized', needLogin: false })
}

// ===== Favorites =====
export function getFavoritesRequest() {
  return createRequest({ url: '/api/favorites' })
}

export function addFavoriteRequest(data) {
  return createRequest({
    url: '/api/favorites',
    method: 'POST',
    data
  })
}

export function removeFavoriteRequest(id) {
  return createRequest({
    url: `/api/favorites/${id}`,
    method: 'DELETE'
  })
}

export function checkFavoritesRequest(ids, type) {
  return createRequest({
    url: `/api/favorites/check?ids=${ids}&type=${type}`
  })
}

// ===== Events =====
export function reportEventRequest(data) {
  return createRequest({
    url: '/event',
    method: 'POST',
    data,
    needLogin: false
  })
}

// ===== Templates =====
export function getLatexTemplateRequest(type, id) {
  return createRequest({
    url: `/templates/latex/${type}/${id}`,
    responseType: 'arraybuffer',
    loading: false
  })
}

export function getWordTemplateRequest(type, id) {
  return createRequest({
    url: `/templates/word/${type}/${id}`,
    responseType: 'arraybuffer',
    loading: false
  })
}
