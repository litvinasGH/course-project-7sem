const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const AppError = require('../utils/appError');
const config = require('../utils/config');
const {
  detectImageType,
  getAvatarDir,
  getCoverDir,
  getTempDir,
  isAllowedImage,
  safeUnlink,
} = require('../utils/uploads');

function imageFileFilter(req, file, cb) {
  if (!isAllowedImage(file.mimetype)) {
    return cb(new AppError('Only JPG, PNG, and WebP images are allowed', 400));
  }

  return cb(null, true);
}

const tempStorage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, getTempDir());
  },
  filename(req, file, cb) {
    cb(null, `upload-${Date.now()}-${crypto.randomBytes(12).toString('hex')}.tmp`);
  },
});

function createUploader(maxBytes) {
  return multer({
    storage: tempStorage,
    limits: { fileSize: maxBytes, files: 1 },
    fileFilter: imageFileFilter,
  });
}

const avatarUpload = createUploader(config.avatarMaxBytes);
const coverUpload = createUploader(config.coverMaxBytes);

function sanitizeSegment(value) {
  return String(value || '').replace(/[^A-Za-z0-9_-]/g, '');
}

function finalizeUploadedImage(file, targetDir, filename) {
  const detected = detectImageType(file.path);

  if (!detected) {
    safeUnlink(file.path);
    throw new AppError('Only JPG, PNG, and WebP images are allowed', 400);
  }

  const resolvedName = filename(detected.extension);
  const finalPath = path.join(targetDir, resolvedName);

  try {
    fs.renameSync(file.path, finalPath);
  } catch (err) {
    if (err.code === 'EXDEV') {
      try {
        fs.copyFileSync(file.path, finalPath);
        fs.unlinkSync(file.path);
      } catch (copyError) {
        safeUnlink(file.path);
        safeUnlink(finalPath);
        throw copyError;
      }
    } else {
      safeUnlink(file.path);
      throw err;
    }
  }

  file.filename = resolvedName;
  file.path = finalPath;
  file.destination = targetDir;
  file.mimetype = detected.mime;
  file.detected_extension = detected.extension;

  return file;
}

function handleSingleUpload(uploadMiddleware, options) {
  return (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (req.file?.path) {
          safeUnlink(req.file.path);
        }

        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('Image file is too large', 400));
        }

        return next(new AppError(err.message, 400));
      }

      if (err) {
        if (req.file?.path) {
          safeUnlink(req.file.path);
        }

        return next(err);
      }

      if (!req.file?.path) {
        return next(new AppError('Image file is required', 400));
      }

      try {
        const finalFile = finalizeUploadedImage(
          req.file,
          options.getTargetDir(),
          (extension) => options.buildFilename(req, extension),
        );
        req.file = finalFile;
        return next();
      } catch (finalizeError) {
        if (req.file?.path) {
          safeUnlink(req.file.path);
        }

        return next(finalizeError);
      }
    });
  };
}

module.exports = {
  uploadAvatar: handleSingleUpload(avatarUpload.single('image'), {
    getTargetDir: getAvatarDir,
    buildFilename: (req, extension) => (
      `user-${sanitizeSegment(req.user?.user_id) || 'avatar'}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`
    ),
  }),
  uploadCover: handleSingleUpload(coverUpload.single('image'), {
    getTargetDir: getCoverDir,
    buildFilename: (req, extension) => (
      `project-${sanitizeSegment(req.params?.projectId) || 'cover'}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${extension}`
    ),
  }),
};
