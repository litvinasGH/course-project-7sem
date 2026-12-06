import Field from './Field.jsx';

export default function ImageUpload({
  label,
  hint,
  preview,
  error,
  uploading,
  selectLabel,
  uploadingLabel,
  inputRef,
  accept,
  onOpenPicker,
  onFileChange,
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      <div className="image-upload">
        <div className="image-upload-preview">{preview}</div>
        <div className="image-upload-actions">
          <input
            ref={inputRef}
            className="image-upload-input"
            type="file"
            accept={accept}
            onChange={onFileChange}
            hidden
          />
          <button
            className="button secondary"
            type="button"
            onClick={onOpenPicker}
            disabled={uploading}
          >
            {uploading ? uploadingLabel : selectLabel}
          </button>
        </div>
      </div>
    </Field>
  );
}
