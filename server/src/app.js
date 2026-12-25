import express from 'express';
import healthRoutes from './routes/healthRoutes.js';
import monitorRoutes from './routes/monitorRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json());

app.use('/api/health', healthRoutes);
app.use('/api/monitors', monitorRoutes);
app.use('/api/stats', statsRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
