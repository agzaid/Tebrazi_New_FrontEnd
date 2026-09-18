/**
 * Specialty Clubs Routes
 * Physician communities organized by medical specialty.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');


router.use(authCheck);

// GET /api/clubs — list all clubs (with user's membership status)
router.get('/', async (req, res) => {
  try {
    const clubs = await prisma.specialtyClub.findMany({
      include: { members: { where: { userId: req.user.id }, select: { id: true, role: true } } },
      orderBy: { memberCount: 'desc' }
    });
    return res.json(clubs.map(c => ({
      ...c,
      isMember: c.members.length > 0,
      myRole: c.members[0]?.role || null,
      members: undefined
    })));
  } catch (error) {
    return res.status(500).json({ error: 'Failed to list clubs' });
  }
});

// POST /api/clubs — create a club
router.post('/', async (req, res) => {
  try {
    const { name, specialty, description } = req.body;
    if (!name || !specialty) return res.status(400).json({ error: 'name and specialty required' });

    const club = await prisma.specialtyClub.create({
      data: { name, specialty, description, memberCount: 1 }
    });
    await prisma.clubMembership.create({
      data: { clubId: club.id, userId: req.user.id, role: 'ADMIN' }
    });
    return res.status(201).json(club);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Club name already exists' });
    return res.status(500).json({ error: 'Failed to create club' });
  }
});

// POST /api/clubs/:id/join
router.post('/:id/join', async (req, res) => {
  try {
    // Use transaction to keep membership + count in sync
    await prisma.$transaction(async (tx) => {
      await tx.clubMembership.create({ data: { clubId: req.params.id, userId: req.user.id } });
      await tx.specialtyClub.update({ where: { id: req.params.id }, data: { memberCount: { increment: 1 } } });
    });
    return res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Already a member' });
    return res.status(500).json({ error: 'Failed to join club' });
  }
});

// DELETE /api/clubs/:id/leave
router.delete('/:id/leave', async (req, res) => {
  try {
    // Use transaction to keep membership + count in sync
    await prisma.$transaction(async (tx) => {
      const deleted = await tx.clubMembership.deleteMany({ where: { clubId: req.params.id, userId: req.user.id } });
      if (deleted.count > 0) {
        await tx.specialtyClub.update({ where: { id: req.params.id }, data: { memberCount: { decrement: 1 } } });
      }
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to leave club' });
  }
});

// ============================================================================
// CLUB DISCUSSIONS
// ============================================================================

// GET /api/clubs/:id/posts — list posts in a club
router.get('/:id/posts', async (req, res) => {
  try {
    const { limit, offset } = req.query;
    const posts = await prisma.clubPost.findMany({
      where: { clubId: req.params.id },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: parseInt(limit) || 20,
      skip: parseInt(offset) || 0,
      include: { _count: { select: { comments: true } } }
    });

    // Enrich with author names
    const authorIds = [...new Set(posts.map(p => p.authorId))];
    const authors = await prisma.user.findMany({
      where: { id: { in: authorIds } },
      select: { id: true, displayName: true, profilePicture: true }
    });
    const authorMap = Object.fromEntries(authors.map(a => [a.id, a]));

    const enriched = posts.map(p => ({
      ...p,
      authorName: authorMap[p.authorId]?.displayName || 'Unknown',
      authorAvatar: authorMap[p.authorId]?.profilePicture || null,
      commentCount: p._count.comments,
      likeCount: Array.isArray(p.likes) ? p.likes.length : 0,
      isLiked: Array.isArray(p.likes) ? p.likes.includes(req.user.id) : false,
      _count: undefined,
    }));

    const total = await prisma.clubPost.count({ where: { clubId: req.params.id } });
    return res.json({ posts: enriched, total });
  } catch (error) {
    logger.error({ err: error }, '[Clubs] List posts');
    return res.status(500).json({ error: 'Failed to list posts' });
  }
});

// POST /api/clubs/:id/posts — create a post
router.post('/:id/posts', async (req, res) => {
  try {
    const { title, content } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'title and content required' });

    // Verify membership
    const membership = await prisma.clubMembership.findFirst({
      where: { clubId: req.params.id, userId: req.user.id }
    });
    if (!membership) return res.status(403).json({ error: 'Must be a club member to post' });

    const post = await prisma.clubPost.create({
      data: { clubId: req.params.id, authorId: req.user.id, title, content }
    });
    return res.status(201).json(post);
  } catch (error) {
    logger.error({ err: error }, '[Clubs] Create post');
    return res.status(500).json({ error: 'Failed to create post' });
  }
});

// GET /api/clubs/posts/:postId — get single post with comments
router.get('/posts/:postId', async (req, res) => {
  try {
    const post = await prisma.clubPost.findUnique({
      where: { id: req.params.postId },
      include: { comments: { orderBy: { createdAt: 'asc' } } }
    });
    if (!post) return res.status(404).json({ error: 'Post not found' });

    // Enrich authors
    const allAuthorIds = [post.authorId, ...post.comments.map(c => c.authorId)];
    const uniqueIds = [...new Set(allAuthorIds)];
    const authors = await prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, displayName: true, profilePicture: true }
    });
    const authorMap = Object.fromEntries(authors.map(a => [a.id, a]));

    return res.json({
      ...post,
      authorName: authorMap[post.authorId]?.displayName || 'Unknown',
      authorAvatar: authorMap[post.authorId]?.profilePicture || null,
      likeCount: Array.isArray(post.likes) ? post.likes.length : 0,
      isLiked: Array.isArray(post.likes) ? post.likes.includes(req.user.id) : false,
      comments: post.comments.map(c => ({
        ...c,
        authorName: authorMap[c.authorId]?.displayName || 'Unknown',
        authorAvatar: authorMap[c.authorId]?.profilePicture || null,
      })),
    });
  } catch (error) {
    logger.error({ err: error }, '[Clubs] Get post');
    return res.status(500).json({ error: 'Failed to get post' });
  }
});

// POST /api/clubs/posts/:postId/comments — add a comment
router.post('/posts/:postId/comments', async (req, res) => {
  try {
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'content required' });

    const post = await prisma.clubPost.findUnique({ where: { id: req.params.postId }, select: { clubId: true } });
    if (!post) return res.status(404).json({ error: 'Post not found' });

    // Verify membership
    const membership = await prisma.clubMembership.findFirst({
      where: { clubId: post.clubId, userId: req.user.id }
    });
    if (!membership) return res.status(403).json({ error: 'Must be a club member to comment' });

    const comment = await prisma.clubComment.create({
      data: { postId: req.params.postId, authorId: req.user.id, content }
    });
    return res.status(201).json(comment);
  } catch (error) {
    logger.error({ err: error }, '[Clubs] Add comment');
    return res.status(500).json({ error: 'Failed to add comment' });
  }
});

// POST /api/clubs/posts/:postId/like — toggle like
router.post('/posts/:postId/like', async (req, res) => {
  try {
    // Use serializable transaction to prevent race conditions with concurrent likes
    const result = await prisma.$transaction(async (tx) => {
      const post = await tx.clubPost.findUnique({ where: { id: req.params.postId } });
      if (!post) return null;

      const likes = Array.isArray(post.likes) ? [...post.likes] : [];
      const userId = req.user.id;
      const idx = likes.indexOf(userId);
      if (idx > -1) {
        likes.splice(idx, 1); // unlike
      } else {
        likes.push(userId); // like
      }

      await tx.clubPost.update({
        where: { id: req.params.postId },
        data: { likes }
      });

      return { liked: idx === -1, likeCount: likes.length };
    }, { isolationLevel: 'Serializable' });

    if (!result) return res.status(404).json({ error: 'Post not found' });
    return res.json(result);
  } catch (error) {
    logger.error({ err: error }, '[Clubs] Toggle like');
    return res.status(500).json({ error: 'Failed to toggle like' });
  }
});

module.exports = router;
