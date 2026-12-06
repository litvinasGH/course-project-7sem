import { useEffect, useRef, useState } from 'react';
import { getApiError } from '../api/client';
import { useTranslation } from './useTranslation';
import { IMAGE_ACCEPT, validateImageFile } from '../utils/imageValidation';
import { mediaUrl } from '../utils/media';

export function useImageUpload({
  currentUrl,
  maxBytes,
  upload,
  onSuccess,
}) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState(() => mediaUrl(currentUrl));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setPreviewUrl(mediaUrl(currentUrl));
  }, [currentUrl]);

  useEffect(() => () => {
    if (previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [previewUrl]);

  function openPicker() {
    inputRef.current?.click();
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) {
      return;
    }

    setError('');

    const validationError = validateImageFile(file, maxBytes, t);

    if (validationError) {
      setError(validationError);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('image', file);
      const result = await upload(formData);
      onSuccess?.(result);
    } catch (err) {
      setError(getApiError(err, t));
      setPreviewUrl(mediaUrl(currentUrl));
    } finally {
      setUploading(false);
    }
  }

  return {
    inputRef,
    previewUrl,
    uploading,
    error,
    openPicker,
    handleFileChange,
    accept: IMAGE_ACCEPT,
    t,
  };
}
