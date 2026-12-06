const bcrypt = require('bcryptjs');

const jwt = require('jsonwebtoken');

const prisma = require('../db');

const config = require('../utils/config');

const AppError = require('../utils/appError');

const { formatUser } = require('../utils/formatters');

const { buildContactUpdateData } = require('../utils/contacts');

const { createEmailToken } = require('./emailTokenService');

const { sendVerificationEmail, sendPasswordResetEmail } = require('./emailNotificationService');

const logger = require('../utils/logger');



function isPasswordAccount(user) {

  return Boolean(user.password_hash);

}



function createToken(user) {

  return jwt.sign(

    {

      user_id: user.user_id,

      role: user.role,

    },

    config.jwtSecret,

    { expiresIn: config.jwtExpiresIn },

  );

}



function createAuthResponse(user) {

  return {

    user: formatUser(user),

    token: createToken(user),

  };

}



async function sendVerificationForUser(user) {

  const rawToken = await createEmailToken(

    user.user_id,

    'EMAIL_VERIFICATION',

    config.emailVerificationTtlHours,

  );



  await sendVerificationEmail(user, rawToken);

}



async function registerUser(data) {

  const password_hash = await bcrypt.hash(data.password, 10);



  let user;



  try {

    user = await prisma.user.create({

      data: {

        name: data.name,

        email: data.email,

        password_hash,

        role: 'CANDIDATE',

        email_verified: false,

        onboarding_completed: false,

      },

    });

  } catch (err) {

    if (err.code === 'P2002') {

      logger.warn('register_failed', {

        email: data.email,

        reason: 'email_already_registered',

      });



      throw new AppError('Email is already registered', 409);

    }



    throw err;

  }



  await sendVerificationForUser(user);



  logger.action('register_success', {

    user_id: user.user_id,

    role: user.role,

    email: user.email,

  });



  return {

    user: formatUser(user),

    verification_required: true,

    message: 'Registration successful. Please verify your email.',

  };

}



async function loginUser(data) {

  const user = await prisma.user.findUnique({

    where: { email: data.email },

  });



  if (!user) {

    logger.warn('login_failed', {

      email: data.email,

      reason: 'user_not_found',

    });



    throw new AppError('Invalid email or password', 401);

  }



  if (!user.password_hash) {

    logger.warn('login_failed', {

      email: data.email,

      user_id: user.user_id,

      reason: 'oauth_only_account',

    });



    throw new AppError('This account uses social sign-in', 401);

  }



  const isPasswordValid = await bcrypt.compare(data.password, user.password_hash);



  if (!isPasswordValid) {

    logger.warn('login_failed', {

      email: data.email,

      user_id: user.user_id,

      reason: 'invalid_password',

    });



    throw new AppError('Invalid email or password', 401);

  }



  if (!user.email_verified) {

    throw new AppError('Email address is not verified', 403);

  }



  logger.action('login_success', {

    user_id: user.user_id,

    role: user.role,

  });



  return createAuthResponse(user);

}



async function verifyEmail(rawToken) {

  const { consumeEmailToken } = require('./emailTokenService');

  const user = await consumeEmailToken(rawToken, 'EMAIL_VERIFICATION');



  if (!isPasswordAccount(user)) {

    throw new AppError('Email verification is not required for this account', 400);

  }



  const updatedUser = await prisma.user.update({

    where: { user_id: user.user_id },

    data: { email_verified: true },

  });



  logger.action('email_verified', { user_id: updatedUser.user_id });



  return createAuthResponse(updatedUser);

}



async function resendVerificationEmail(email) {

  const user = await prisma.user.findUnique({

    where: { email },

  });



  if (!user || !isPasswordAccount(user)) {

    return { message: 'If the account exists, a verification email was sent.' };

  }



  if (user.email_verified) {

    throw new AppError('Email is already verified', 400);

  }



  await sendVerificationForUser(user);



  return { message: 'If the account exists, a verification email was sent.' };

}



async function requestPasswordReset(email) {

  const user = await prisma.user.findUnique({

    where: { email },

  });



  if (!user || !isPasswordAccount(user)) {

    return { message: 'If the account exists, a reset email was sent.' };

  }



  const rawToken = await createEmailToken(

    user.user_id,

    'PASSWORD_RESET',

    config.passwordResetTtlHours,

  );



  await sendPasswordResetEmail(user, rawToken);



  return { message: 'If the account exists, a reset email was sent.' };

}



async function resetPassword(rawToken, newPassword) {

  const { consumeEmailToken } = require('./emailTokenService');

  const user = await consumeEmailToken(rawToken, 'PASSWORD_RESET');



  if (!isPasswordAccount(user)) {

    throw new AppError('Password reset is not available for this account', 400);

  }



  const password_hash = await bcrypt.hash(newPassword, 10);



  const updatedUser = await prisma.user.update({

    where: { user_id: user.user_id },

    data: {

      password_hash,

      email_verified: true,

    },

  });



  logger.action('password_reset_completed', { user_id: updatedUser.user_id });



  return { message: 'Password has been reset. You can sign in now.' };

}



function getCurrentUser(user) {

  return formatUser(user);

}



async function updateProfile(user, data) {

  if (data.role !== undefined && data.role !== null && data.role !== '') {

    throw new AppError('Role cannot be changed from profile settings', 403);

  }



  if (data.newPassword) {

    if (user.password_hash) {

      if (!data.currentPassword) {

        throw new AppError('Current password is required to set a new password', 400);

      }



      const isPasswordValid = await bcrypt.compare(data.currentPassword, user.password_hash);



      if (!isPasswordValid) {

        throw new AppError('Current password is incorrect', 400);

      }

    } else if (data.currentPassword) {

      throw new AppError('Current password is not required for social sign-in accounts', 400);

    }

  }



  const updateData = {

    name: data.name,

    email: data.email,

  };



  if (data.bio !== undefined) {

    updateData.bio = data.bio;

  }



  if (data.github_username !== undefined) {

    updateData.github_username = data.github_username;

  }



  Object.assign(updateData, buildContactUpdateData(data));



  if (data.newPassword) {

    updateData.password_hash = await bcrypt.hash(data.newPassword, 10);

  }



  if (data.email && data.email !== user.email && isPasswordAccount(user)) {

    updateData.email_verified = false;

  }



  try {

    const updatedUser = await prisma.user.update({

      where: { user_id: user.user_id },

      data: updateData,

    });



    if (data.email && data.email !== user.email && isPasswordAccount(updatedUser)) {

      await sendVerificationForUser(updatedUser);

    }



    logger.action('profile_updated', {

      user_id: updatedUser.user_id,

      password_changed: Boolean(data.newPassword),

    });



    return formatUser(updatedUser);

  } catch (err) {

    if (err.code === 'P2002') {

      throw new AppError('Email is already registered', 409);

    }



    throw err;

  }

}



async function completeOnboarding(user, data) {

  if (user.onboarding_completed) {

    throw new AppError('Onboarding is already completed', 400);

  }



  try {

    const updatedUser = await prisma.user.update({

      where: { user_id: user.user_id },

      data: {

        name: data.name,

        email: data.email,

        role: data.role,

        bio: data.bio,

        github_username: data.github_username,

        ...buildContactUpdateData(data),

        onboarding_completed: true,

      },

    });



    logger.action('onboarding_completed', {

      user_id: updatedUser.user_id,

      role: updatedUser.role,

    });



    return createAuthResponse(updatedUser);

  } catch (err) {

    if (err.code === 'P2002') {

      throw new AppError('Email is already registered', 409);

    }



    throw err;

  }

}



module.exports = {

  createAuthResponse,

  registerUser,

  loginUser,

  verifyEmail,

  resendVerificationEmail,

  requestPasswordReset,

  resetPassword,

  getCurrentUser,

  updateProfile,

  completeOnboarding,

  isPasswordAccount,

};


