import { useId, useRef, useState } from 'react';
import Notice from './Notice.jsx';

const validators = {
  name: (value) => {
    if (!value.trim()) return 'Enter a name.';
    return value.trim().length > 100 ? 'Use 100 characters or fewer.' : null;
  },
  url: (value) => {
    if (!value.trim()) return 'Enter the API URL.';
    return /^https?:\/\/\S+$/i.test(value.trim()) && URL.canParse(value.trim())
      ? null
      : 'Enter a full URL starting with http:// or https://.';
  },
  intervalMinutes: (value) =>
    /^\d+$/.test(value.trim()) && Number(value) >= 1 ? null : 'Enter a whole number, 1 or more.',
};

// Used for adding (with a URL field) and editing (without one).
// `onSubmit` receives the values and throws an ApiError if saving fails.
export default function MonitorForm({ initialValues, submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef(null);
  const fields = Object.keys(initialValues);

  function showErrors(nextErrors) {
    setErrors(nextErrors);
    const firstInvalid = fields.find((field) => nextErrors[field]);
    formRef.current.elements[firstInvalid]?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSaving) return;
    setFormError(null);

    const found = Object.fromEntries(fields.map((field) => [field, validators[field](values[field])]));
    showErrors(found);
    if (Object.values(found).some(Boolean)) return;

    setIsSaving(true);
    try {
      await onSubmit(toRequestBody(values));
    } catch (error) {
      setIsSaving(false);
      // Problems only the server can detect, such as a private address, go next to their field.
      if (fields.some((field) => error.details?.[field])) showErrors(error.details);
      else setFormError(error.message);
    }
  }

  const fieldProps = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => {
      setValues({ ...values, [name]: event.target.value });
      setErrors({ ...errors, [name]: null });
    },
    onBlur: () => {
      if (values[name]) setErrors({ ...errors, [name]: validators[name](values[name]) });
    },
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      {formError && <Notice kind="error">{formError}</Notice>}
      <Field label="Name" {...fieldProps('name')} />
      {'url' in initialValues && (
        <Field
          label="API URL"
          hint="A public endpoint that returns JSON to a GET request."
          type="url"
          {...fieldProps('url')}
        />
      )}
      <Field
        label="Check every (minutes)"
        inputMode="numeric"
        className="short-input"
        {...fieldProps('intervalMinutes')}
      />
      <div className="button-row">
        <button type="submit" className="primary" aria-disabled={isSaving}>
          {isSaving ? 'Saving…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function toRequestBody(values) {
  const body = { ...values, name: values.name.trim() };
  body.intervalMinutes = Number(values.intervalMinutes);
  if ('url' in values) body.url = values.url.trim();
  return body;
}

function Field({ label, hint, error, ...inputProps }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="muted">{hint}</p>}
      <input
        id={id}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={`${hint ? `${id}-hint ` : ''}${id}-error`}
        {...inputProps}
      />
      <p id={`${id}-error`} className="field-error">{error}</p>
    </div>
  );
}
