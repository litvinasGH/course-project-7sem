const express = require('express');
const config = require('./utils/config');
const { ensureUploadDirs, getUploadsRoot } = require('./utils/uploads');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const projectRoutes = require('./routes/projectRoutes');
const vacancyRoutes = require('./routes/vacancyRoutes');
const tagRoutes = require('./routes/tagRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const interviewRoutes = require('./routes/interviewRoutes');
const interviewResultRoutes = require('./routes/interviewResultRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { requestLogger } = require('./middleware/loggingMiddleware');
const { ensureCsrfCookie, csrfProtection } = require('./middleware/csrfMiddleware');

ensureUploadDirs();

const app = express();
const apiRouter = express.Router();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxyHops);

app.use(requestLogger);
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(getUploadsRoot()));

apiRouter.use(ensureCsrfCookie);
apiRouter.use(csrfProtection);

apiRouter.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

apiRouter.use('/auth', authRoutes);
apiRouter.use('/users', userRoutes);
apiRouter.use('/projects', projectRoutes);
apiRouter.use('/vacancies', vacancyRoutes);
apiRouter.use('/tags', tagRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/applications', applicationRoutes);
apiRouter.use('/', interviewRoutes);
apiRouter.use('/', interviewResultRoutes);

app.use('/', apiRouter);
app.use('/api', apiRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
