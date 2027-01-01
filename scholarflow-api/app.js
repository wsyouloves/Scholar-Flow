require("dotenv").config()
const Koa = require("koa")
const bodyParser = require("koa-bodyparser")
const helmet = require("koa-helmet")

const { loggerMiddleware } = require("./middlewares/logger")
const { responseHandler, errorHandler } = require("./middlewares/response")
const { initDatabase } = require("./database/init")

const app = new Koa()

// Initialize database — wait for ready before accepting requests
let dbReady = false
let dbReadyPromise = initDatabase().then(() => {
  dbReady = true
  console.log('✅ Database ready')
}).catch(err => {
  console.error('Database initialization failed:', err)
})

// Simple middleware to block requests until DB is ready
app.use(async (ctx, next) => {
  if (!dbReady) {
    await dbReadyPromise
  }
  await next()
})

// Global middleware order matters
app.use(loggerMiddleware)
app.use(errorHandler)
app.use(bodyParser())
app.use(helmet())

// Routers
const journalRouter = require('./routers/journal')
const recommendRouter = require('./routers/recommend')
const authRouter = require('./routers/auth')
const favoritesRouter = require('./routers/favorites')
const templatesRouter = require('./routers/templates')
const indexRouter = require("./routes/index")
const dataRouter = require("./routes/data")

app.use(authRouter.routes()).use(authRouter.allowedMethods())
app.use(favoritesRouter.routes()).use(favoritesRouter.allowedMethods())
app.use(recommendRouter.routes()).use(recommendRouter.allowedMethods())
app.use(journalRouter.routes()).use(journalRouter.allowedMethods())
app.use(templatesRouter.routes()).use(templatesRouter.allowedMethods())
app.use(indexRouter.routes(), indexRouter.allowedMethods())
app.use(dataRouter.routes(), dataRouter.allowedMethods())

// Response handler must be last
app.use(responseHandler)

module.exports = app
