import { Router } from 'express';
import { acceptMonitorBaseline, checkNow, listChecks } from '../controllers/checkController.js';
import {
  createMonitor,
  deleteMonitor,
  getMonitor,
  listMonitors,
  updateMonitor,
} from '../controllers/monitorController.js';
import { validateId } from '../middleware/validateId.js';

const router = Router();

router.param('id', validateId);

router.route('/').get(listMonitors).post(createMonitor);
router.route('/:id').get(getMonitor).patch(updateMonitor).delete(deleteMonitor);
router.post('/:id/check', checkNow);
router.post('/:id/accept-baseline', acceptMonitorBaseline);
router.get('/:id/checks', listChecks);

export default router;
