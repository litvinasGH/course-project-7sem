const userService = require('../services/userService');
const publicProfileService = require('../services/publicProfileService');

async function searchUsers(req, res) {
  const result = await userService.searchUsers(req.query.q, {
    role: req.query.role,
    limit: req.query.limit,
    offset: req.query.offset,
    excludeUserId: req.user.user_id,
  });

  res.json({ users: result.items, pagination: result.pagination });
}

async function getPublicProfile(req, res) {
  const profile = await publicProfileService.getPublicProfile(req.params.userId);
  res.json({ profile });
}

module.exports = {
  searchUsers,
  getPublicProfile,
};
