/**
 * Social Feed Routes — Healthcare Professional Network
 *
 * Physicians: post (Case Discussion / Quick Advice) + comment + like
 * Patients: read + like + discover doctors
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        const token = authHeader.substring(7);
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};

router.use(authCheck);

// ============================================================================
// DISCOVER DOCTORS (must be before /:id to avoid route conflict)
// ============================================================================

/**
 * GET /api/newsfeed/discover-doctors
 * Query: ?q=name&specialty=Cardiology&city=Cairo
 * Returns public physician profiles with post count for discovery sidebar.
 */
router.get('/discover-doctors', async (req, res) => {
    try {
        const { q, specialty, city } = req.query;
        const userId = req.user.id;

        // Build physician profile filter
        const profileWhere = { verified: true };
        if (specialty) profileWhere.specialty = { contains: specialty, mode: 'insensitive' };

        // Build user filter
        const userWhere = {
            userType: 'PHYSICIAN',
            active: true,
            physicianProfile: { isNot: null }
        };
        if (q && q.length >= 2) {
            userWhere.displayName = { contains: q, mode: 'insensitive' };
        }

        const physicians = await prisma.user.findMany({
            where: userWhere,
            select: {
                id: true,
                displayName: true,
                physicianProfile: {
                    select: {
                        specialty: true,
                        bio: true,
                        verified: true,
                        yearsOfExperience: true,
                        clinics: {
                            select: { id: true, name: true, city: true, country: true, address: true, phone: true, specialty: true },
                            where: { isActive: true }
                        }
                    }
                }
            },
            take: 20
        });

        // Apply specialty and city filters post-query (for complex nesting)
        let filtered = physicians.filter(p => p.physicianProfile);
        if (specialty) {
            filtered = filtered.filter(p =>
                p.physicianProfile.specialty?.toLowerCase().includes(specialty.toLowerCase())
            );
        }
        if (city) {
            filtered = filtered.filter(p =>
                p.physicianProfile.clinics?.some(c => c.city?.toLowerCase().includes(city.toLowerCase()))
            );
        }

        // Get post counts and connection status in batch
        const physicianIds = filtered.map(p => p.id);

        const [postCounts, connections] = await Promise.all([
            prisma.newsArticle.groupBy({
                by: ['authorId'],
                where: { authorId: { in: physicianIds }, isPublished: true },
                _count: { id: true }
            }),
            prisma.doctorPatientConnection.findMany({
                where: {
                    patientUserId: userId,
                    physicianUserId: { in: physicianIds }
                },
                select: { physicianUserId: true, status: true }
            })
        ]);

        const postCountMap = {};
        postCounts.forEach(pc => { postCountMap[pc.authorId] = pc._count.id; });
        const connMap = {};
        connections.forEach(c => { connMap[c.physicianUserId] = c.status; });

        const result = filtered.map(p => ({
            id: p.id,
            displayName: p.displayName,
            specialty: p.physicianProfile.specialty,
            bio: p.physicianProfile.bio,
            verified: p.physicianProfile.verified,
            yearsOfExperience: p.physicianProfile.yearsOfExperience,
            clinicName: p.physicianProfile.clinics?.[0]?.name || null,
            city: p.physicianProfile.clinics?.[0]?.city || null,
            country: p.physicianProfile.clinics?.[0]?.country || null,
            clinics: (p.physicianProfile.clinics || []).map(c => ({
                id: c.id, name: c.name, city: c.city, country: c.country,
                address: c.address, phone: c.phone, specialty: c.specialty
            })),
            postCount: postCountMap[p.id] || 0,
            connectionStatus: connMap[p.id] || null
        }));

        return res.json(result);
    } catch (error) {
        console.error('[Newsfeed] Discover doctors error:', error);
        return res.status(500).json({ error: 'Failed to discover doctors' });
    }
});

// ============================================================================
// SINGLE DOCTOR PROFILE (for profile page)
// ============================================================================

/**
 * GET /api/newsfeed/doctor-profile/:id
 * Returns a single physician's full public profile for the profile page.
 */
router.get('/doctor-profile/:id', async (req, res) => {
    try {
        const targetId = req.params.id;
        const userId = req.user.id;

        const physician = await prisma.user.findUnique({
            where: { id: targetId },
            select: {
                id: true,
                displayName: true,
                profilePictureUrl: true,
                userType: true,
                physicianProfile: {
                    select: {
                        specialty: true,
                        bio: true,
                        verified: true,
                        yearsOfExperience: true,
                        qualifications: true,
                        clinics: {
                            select: { id: true, name: true, city: true, country: true, address: true, phone: true, specialty: true },
                            where: { isActive: true }
                        }
                    }
                }
            }
        });

        if (!physician || physician.userType !== 'PHYSICIAN' || !physician.physicianProfile) {
            return res.status(404).json({ error: 'Doctor not found' });
        }

        const postCount = await prisma.newsArticle.count({
            where: { authorId: targetId, isPublished: true }
        });

        const connection = await prisma.doctorPatientConnection.findFirst({
            where: { patientUserId: userId, physicianUserId: targetId },
            select: { status: true }
        });

        const pp = physician.physicianProfile;
        return res.json({
            id: physician.id,
            displayName: physician.displayName,
            profilePictureUrl: physician.profilePictureUrl || null,
            specialty: pp.specialty,
            bio: pp.bio,
            verified: pp.verified,
            yearsOfExperience: pp.yearsOfExperience,
            qualifications: pp.qualifications,
            clinicName: pp.clinics?.[0]?.name || null,
            city: pp.clinics?.[0]?.city || null,
            country: pp.clinics?.[0]?.country || null,
            clinics: pp.clinics || [],
            postCount,
            connectionStatus: connection?.status || null
        });
    } catch (error) {
        console.error('[Newsfeed] Doctor profile error:', error);
        return res.status(500).json({ error: 'Failed to load doctor profile' });
    }
});

// ============================================================================
// LIST FEED
// ============================================================================

/**
 * GET /api/newsfeed
 * Query: ?category=RESEARCH&bookmarked=true&followed=true&postType=QUICK_ADVICE
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { category, bookmarked, followed, postType } = req.query;

        const where = { isPublished: true };
        if (category) where.category = category;
        if (postType) where.postType = postType;

        // If followed=true, only show posts from connected doctors
        if (followed === 'true' && userType === 'PATIENT') {
            const connections = await prisma.doctorPatientConnection.findMany({
                where: { patientUserId: userId, status: 'ACCEPTED' },
                select: { physicianUserId: true }
            });
            const doctorIds = connections.map(c => c.physicianUserId);
            where.authorId = { in: doctorIds };
        }

        let articles = await prisma.newsArticle.findMany({
            where,
            include: { comments: { select: { id: true } } },
            orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
            take: 50
        });

        // Filter bookmarked only
        if (bookmarked === 'true') {
            articles = articles.filter(a => {
                const bks = Array.isArray(a.bookmarks) ? a.bookmarks : [];
                return bks.includes(userId);
            });
        }

        // Enrich with author info (name, specialty, clinic, verified)
        const authorIds = [...new Set(articles.map(a => a.authorId))];
        const authors = await prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: {
                id: true,
                displayName: true,
                physicianProfile: {
                    select: {
                        specialty: true,
                        verified: true,
                        clinics: {
                            select: { name: true, city: true },
                            where: { isActive: true },
                            take: 1
                        }
                    }
                }
            }
        });
        const authorMap = {};
        authors.forEach(a => { authorMap[a.id] = a; });

        const enriched = articles.map(a => {
            const author = authorMap[a.authorId];
            const likesArr = Array.isArray(a.likes) ? a.likes : [];
            const bookmarksArr = Array.isArray(a.bookmarks) ? a.bookmarks : [];
            return {
                ...a,
                authorName: author?.displayName || 'Anonymous',
                authorSpecialty: author?.physicianProfile?.specialty || null,
                authorVerified: author?.physicianProfile?.verified || false,
                authorClinic: author?.physicianProfile?.clinics?.[0]?.name || null,
                authorCity: author?.physicianProfile?.clinics?.[0]?.city || null,
                likeCount: likesArr.length,
                commentCount: a.comments?.length || 0,
                isLiked: likesArr.includes(userId),
                isBookmarked: bookmarksArr.includes(userId)
            };
        });

        return res.json(enriched);
    } catch (error) {
        console.error('[Newsfeed] List error:', error);
        return res.status(500).json({ error: 'Failed to list articles' });
    }
});

// ============================================================================
// CREATE POST (Physicians only)
// ============================================================================

/**
 * POST /api/newsfeed
 * Body: { postType, title, content, summary?, category?, tags?, imageUrl?, sourceUrl? }
 * postType: CASE_DISCUSSION | QUICK_ADVICE
 */
router.post('/', async (req, res) => {
    try {
        // Restrict to physicians
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Only physicians can create posts' });
        }

        const { postType, title, content, summary, category, tags, imageUrl, sourceUrl } = req.body;
        if (!content) return res.status(400).json({ error: 'Content is required' });

        // Quick advice: title is optional, enforce 280 char limit
        if (postType === 'QUICK_ADVICE' && content.length > 280) {
            return res.status(400).json({ error: 'Quick advice must be 280 characters or less' });
        }
        // Case discussion: title required
        if (postType !== 'QUICK_ADVICE' && !title) {
            return res.status(400).json({ error: 'Title is required for case discussions' });
        }

        const article = await prisma.newsArticle.create({
            data: {
                authorId: req.user.id,
                postType: postType || 'CASE_DISCUSSION',
                title: title || '',
                content,
                summary: summary || null,
                category: category || 'GENERAL',
                tags: tags || [],
                imageUrl: imageUrl || null,
                sourceUrl: sourceUrl || null
            }
        });

        return res.status(201).json(article);
    } catch (error) {
        console.error('[Newsfeed] Create error:', error);
        return res.status(500).json({ error: 'Failed to create post' });
    }
});

// ============================================================================
// GET SINGLE POST (increments view count)
// ============================================================================

router.get('/:id', async (req, res) => {
    try {
        const article = await prisma.newsArticle.update({
            where: { id: req.params.id },
            data: { viewCount: { increment: 1 } },
            include: {
                comments: { orderBy: { createdAt: 'asc' } }
            }
        });

        if (!article) return res.status(404).json({ error: 'Not found' });

        // Get author info
        const author = await prisma.user.findUnique({
            where: { id: article.authorId },
            select: {
                displayName: true,
                physicianProfile: {
                    select: {
                        specialty: true,
                        bio: true,
                        verified: true,
                        yearsOfExperience: true,
                        clinics: {
                            select: { name: true, city: true },
                            where: { isActive: true },
                            take: 1
                        }
                    }
                }
            }
        });

        // Enrich comments with author names + roles
        const commentAuthorIds = [...new Set(article.comments.map(c => c.authorId))];
        const commentAuthors = await prisma.user.findMany({
            where: { id: { in: commentAuthorIds } },
            select: {
                id: true, displayName: true, userType: true,
                physicianProfile: { select: { specialty: true, verified: true } }
            }
        });
        const caMap = {};
        commentAuthors.forEach(a => { caMap[a.id] = a; });

        const enrichedComments = article.comments.map(c => {
            const ca = caMap[c.authorId];
            return {
                ...c,
                authorName: ca?.displayName || 'Anonymous',
                authorType: ca?.userType || 'PATIENT',
                authorSpecialty: ca?.physicianProfile?.specialty || null,
                authorVerified: ca?.physicianProfile?.verified || false
            };
        });

        const likesArr = Array.isArray(article.likes) ? article.likes : [];
        const bookmarksArr = Array.isArray(article.bookmarks) ? article.bookmarks : [];

        return res.json({
            ...article,
            comments: enrichedComments,
            authorName: author?.displayName || 'Anonymous',
            authorSpecialty: author?.physicianProfile?.specialty || null,
            authorVerified: author?.physicianProfile?.verified || false,
            authorBio: author?.physicianProfile?.bio || null,
            authorClinic: author?.physicianProfile?.clinics?.[0]?.name || null,
            authorCity: author?.physicianProfile?.clinics?.[0]?.city || null,
            likeCount: likesArr.length,
            isLiked: likesArr.includes(req.user.id),
            isBookmarked: bookmarksArr.includes(req.user.id)
        });
    } catch (error) {
        console.error('[Newsfeed] Get error:', error);
        return res.status(500).json({ error: 'Failed to get article' });
    }
});

// ============================================================================
// LIKE / UNLIKE (Physicians + Patients)
// ============================================================================

router.put('/:id/like', async (req, res) => {
    try {
        const article = await prisma.newsArticle.findUnique({ where: { id: req.params.id } });
        if (!article) return res.status(404).json({ error: 'Not found' });

        const likesArr = Array.isArray(article.likes) ? article.likes : [];
        const userId = req.user.id;

        const newLikes = likesArr.includes(userId)
            ? likesArr.filter(id => id !== userId) // unlike
            : [...likesArr, userId]; // like

        await prisma.newsArticle.update({
            where: { id: req.params.id },
            data: { likes: newLikes }
        });

        return res.json({ likeCount: newLikes.length, isLiked: newLikes.includes(userId) });
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// BOOKMARK / UNBOOKMARK
// ============================================================================

router.put('/:id/bookmark', async (req, res) => {
    try {
        const article = await prisma.newsArticle.findUnique({ where: { id: req.params.id } });
        if (!article) return res.status(404).json({ error: 'Not found' });

        const bookmarksArr = Array.isArray(article.bookmarks) ? article.bookmarks : [];
        const userId = req.user.id;

        const newBookmarks = bookmarksArr.includes(userId)
            ? bookmarksArr.filter(id => id !== userId)
            : [...bookmarksArr, userId];

        await prisma.newsArticle.update({
            where: { id: req.params.id },
            data: { bookmarks: newBookmarks }
        });

        return res.json({ isBookmarked: newBookmarks.includes(userId) });
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// COMMENTS (Physicians only)
// ============================================================================

router.post('/:id/comments', async (req, res) => {
    try {
        // Restrict commenting to physicians
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Only physicians can comment on posts' });
        }

        const { content, parentId } = req.body;
        if (!content) return res.status(400).json({ error: 'content required' });

        const comment = await prisma.newsComment.create({
            data: {
                articleId: req.params.id,
                authorId: req.user.id,
                content,
                parentId: parentId || null
            }
        });

        const author = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: {
                displayName: true, userType: true,
                physicianProfile: { select: { specialty: true, verified: true } }
            }
        });

        return res.status(201).json({
            ...comment,
            authorName: author?.displayName,
            authorType: author?.userType,
            authorSpecialty: author?.physicianProfile?.specialty || null,
            authorVerified: author?.physicianProfile?.verified || false
        });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to comment' });
    }
});

// ============================================================================
// DELETE POST (author only)
// ============================================================================

router.delete('/:id', async (req, res) => {
    try {
        const article = await prisma.newsArticle.findUnique({ where: { id: req.params.id } });
        if (!article) return res.status(404).json({ error: 'Not found' });
        if (article.authorId !== req.user.id) return res.status(403).json({ error: 'Not your post' });

        await prisma.newsArticle.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Deleted' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to delete' });
    }
});

module.exports = router;
