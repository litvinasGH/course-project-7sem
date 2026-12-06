const prisma = require('../db');
const AppError = require('../utils/appError');
const { formatPublicProfile } = require('../utils/formatters');
const ratingService = require('./ratingService');

async function getPublicProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { user_id: Number(userId) },
  });

  if (!user || !user.onboarding_completed) {
    throw new AppError('User not found', 404);
  }

  const rating = await ratingService.calculateUserRating(user);

  return formatPublicProfile(user, rating);
}

module.exports = {
  getPublicProfile,
};
