const multer = require('multer');
const path = require('path');
const AppError = require('../utils/appError');
const config = require('../utils/config');
const {
  extensionForMime,
  getAvatarDir,
  getCoverDir,
  isAllowedImage,
} = require('../utils/uploads');

function imageFileFilter(req, file, cb) {
  if (!isAllowedImage(file.mimetype)) {
    return cb(new AppError('Only JPG, PNG, and WebP images are allowed', 400));
  }

  return cb(null, true);
}

function createImageStorage(destinationDir, buildFilename) {
  return multer.diskStorage({
    destination(req, file, cb) {
      cb(null, destinationDir());
    },
    filename(req, file, cb) {
      const extension = extensionForMime(file.mimetype) || path.extname(file.originalname).toLowerCase();
      cb(null, buildFilename(req, extension));
    },
  });
}

const avatarUpload = multer({
  storage: createImageStorage(
    getAvatarDir,
    (req, extension) => `user-${req.user.user_id}-${Date.now()}${extension}`,
  ),
  limits: { fileSize: config.avatarMaxBytes },
  fileFilter: imageFileFilter,
});

const coverUpload = multer({
  storage: createImageStorage(
    getCoverDir,
    (req, extension) => `project-${req.params.projectId}-${Date.now()}${extension}`,
  ),
  limits: { fileSize: config.coverMaxBytes },
  fileFilter: imageFileFilter,
});

function handleSingleUpload(uploadMiddleware) {
  return (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('Image file is too large', 400));
        }

        return next(new AppError(err.message, 400));
      }

      if (err) {
        return next(err);
      }

      if (!req.file) {
        return next(new AppError('Image file is required', 400));
      }

      return next();
    });
  };
}

module.exports = {
  uploadAvatar: handleSingleUpload(avatarUpload.single('image')),
  uploadCover: handleSingleUpload(coverUpload.single('image')),
};
