const userService = require('../services/userService');
const publicProfileService = require('../services/publicProfileService');

async function searchUsers(req, res) {
  const users = await userService.searchUsers(req.query.q, {
    role: req.query.role,
    limit: req.query.limit,
    excludeUserId: req.user.user_id,
  });

  res.json({ users });
}

async function getPublicProfile(req, res) {
  const profile = await publicProfileService.getPublicProfile(req.params.userId);
  res.json({ profile });
}

module.exports = {
  searchUsers,
  getPublicProfile,
};
