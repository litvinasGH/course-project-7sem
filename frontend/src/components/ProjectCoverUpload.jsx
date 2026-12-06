import ProjectCover from './ProjectCover.jsx';
import ImageUpload from './ImageUpload.jsx';
import { useImageUpload } from '../hooks/useImageUpload';
import { COVER_MAX_BYTES } from '../utils/imageValidation';

export default function ProjectCoverUpload({
  project,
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
    currentUrl: project?.cover_image_url,
    maxBytes: COVER_MAX_BYTES,
    upload,
    onSuccess,
  });

  const previewProject = {
    ...project,
    cover_image_url: previewUrl,
  };

  return (
    <ImageUpload
      label={t('upload.coverLabel')}
      hint={t('upload.coverHint')}
      preview={<ProjectCover project={previewProject} compact />}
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
