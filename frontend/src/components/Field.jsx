export default function Field({ label, children, error, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && !error ? <span className="field-hint">{hint}</span> : null}
      {error ? <span className="field-error">{error}</span> : null}
    </label>
  );
}
