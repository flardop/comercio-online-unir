import {Router} from 'express';
import apiArticles from './articles.router.js';
import apiCategories from './category.router.js';
import apiAuth from './auth.router.js';
import apiUsers from './users.router.js';
import apiStats from './stats.router.js';

const router = Router();

router.use('/articles', apiArticles);
router.use('/categories', apiCategories);
router.use('/auth', apiAuth);
router.use('/users', apiUsers);
router.use('/admin/stats', apiStats);
router.get('/health', (_req, res) => res.json({ status: 'ok' }));

export default router;
