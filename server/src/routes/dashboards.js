/**
 * Dashboards Routes (Stub)
 * Returns empty data so the frontend renders without errors.
 */
const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');

router.use(authCheck);

router.get('/', (req, res) => res.json([]));
router.get('/:id', (req, res) => res.json({ id: req.params.id, title: 'Dashboard', widgets: [] }));
router.post('/', (req, res) => res.json({ id: 'new', ...req.body }));
router.put('/:id', (req, res) => res.json({ id: req.params.id, ...req.body }));
router.delete('/:id', (req, res) => res.json({ message: 'Deleted' }));
router.post('/:id/execute', (req, res) => res.json({ data: [], columns: [] }));

module.exports = router;
