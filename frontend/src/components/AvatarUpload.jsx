import Avatar from './Avatar.jsx';
import ImageUpload from './ImageUpload.jsx';
import { useImageUpload } from '../hooks/useImageUpload';
import { AVATAR_MAX_BYTES } from '../utils/imageValidation';

export default function AvatarUpload({
  user,
  upload,
  onSuccess,
}) {
  const {
    inputRef,
    previewUrl,
    uploading,
    error,
    openPicker,
    handleFileChange,
    accept,
    t,
  } = useImageUpload({
    currentUrl: user?.avatar_url,
    maxBytes: AVATAR_MAX_BYTES,
    upload,
    onSuccess,
  });

  const preview = (
    <Avatar
      user={{ ...user, avatar_url: previewUrl }}
      name={user?.name}
      size="xl"
    />
  );

  return (
    <ImageUpload
      label={t('upload.avatarLabel')}
      hint={t('upload.avatarHint')}
      preview={preview}
      error={error}
      uploading={uploading}
      selectLabel={t('upload.selectImage')}
      uploadingLabel={t('upload.uploading')}
      inputRef={inputRef}
      accept={accept}
      onOpenPicker={openPicker}
      onFileChange={handleFileChange}
    />
  );
}
