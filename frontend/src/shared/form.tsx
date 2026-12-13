import type { ReactNode } from 'react';
import { useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ErrorState, type Option } from './ui';
type InputValue = string | number | undefined;
type Values = Record<string, InputValue>;
export interface Field {
  key: string;
  label: string;
  type?: 'number' | 'textarea' | 'date' | 'password' | 'email';
  options?: Option[];
  required?: boolean;
  min?: number;
  max?: number;
}
const schemaFor = (f: Field) => {
  const base =
    f.type === 'number'
      ? z
          .number()
          .min(f.min ?? 0)
          .max(f.max ?? 1e12)
      : f.type === 'email'
        ? z.string().email('Email không hợp lệ')
        : z
            .string()
            .trim()
            .max(f.max ?? (f.type === 'textarea' ? 4000 : 180));
  if (f.required && f.type !== 'number') return (base as z.ZodString).min(f.min ?? 1, 'Trường bắt buộc');
  if (f.required) return base;
  const optionalValue =
    f.type !== 'number' && f.min !== undefined
      ? (base as z.ZodString).min(f.min, `Nhập ít nhất ${f.min} ký tự`)
      : base;
  return z.preprocess((v) => (v === '' ? undefined : v), optionalValue.optional());
};
export function Form({
  fields,
  values = {},
  onSubmit,
  busy,
  error,
  submit = 'Lưu',
  beforeFields,
  children,
  onChange,
}: {
  fields: Field[];
  values?: Record<string, unknown>;
  onSubmit: (data: Values) => void | Promise<void>;
  busy?: boolean;
  error?: unknown;
  submit?: string;
  beforeFields?: ReactNode;
  children?: ReactNode;
  onChange?: (data: Values) => void;
}) {
  const schema = z.object(Object.fromEntries(fields.map((f) => [f.key, schemaFor(f)])));
  const {
    register,
    handleSubmit,
    formState: { errors },
    getValues,
  } = useForm<Values>({
    resolver: zodResolver(schema) as ReturnType<typeof zodResolver<Values>>,
    defaultValues: Object.fromEntries(
      fields.map((f) => [
        f.key,
        typeof values[f.key] === 'number' || typeof values[f.key] === 'string'
          ? (values[f.key] as InputValue)
          : undefined,
      ]),
    ),
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate onChange={() => onChange?.(getValues())}>
      {beforeFields}
      <div className="form-grid">
        {fields.map((f) => {
          const name = f.key as Path<Values>;
          const control = register(name, {
            setValueAs:
              f.type === 'number' ? (v) => (v === '' || v === undefined ? undefined : Number(v)) : undefined,
          });
          const invalid = Boolean(errors[name]);
          return (
            <label key={f.key}>
              <span>
                {f.label}
                {f.required && <small> *</small>}
              </span>
              {f.options ? (
                <select {...control} aria-invalid={invalid} aria-required={f.required}>
                  <option value="">Chọn…</option>
                  {f.options.map((o) => (
                    <option value={o.value} key={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea {...control} rows={3} aria-invalid={invalid} aria-required={f.required} />
              ) : (
                <input
                  {...control}
                  aria-invalid={invalid}
                  aria-required={f.required}
                  type={f.type ?? 'text'}
                  min={f.min}
                  max={f.max}
                  step={f.type === 'number' ? 'any' : undefined}
                  autoComplete={f.type === 'password' ? 'new-password' : undefined}
                />
              )}
              {errors[name]?.message && <small className="field-error">{errors[name]?.message}</small>}
            </label>
          );
        })}
      </div>
      {children}
      {error !== undefined && <ErrorState error={error} />}
      <div className="actions form-footer">
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Đang lưu…' : submit}
        </button>
      </div>
    </form>
  );
}
