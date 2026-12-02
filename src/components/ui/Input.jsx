import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import FormField from './FormField';
import { cn } from '../../utils/cn';

/** v75: every type="password" box gets an eye button: click to show the password, click again to hide it. */
const Input = forwardRef(function Input({ label, required, error, hint, className, inputClassName, id, aside, type, ...props }, ref) {
  const autoId = useId();
  const fieldId = id || autoId;
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  const control = (
    <input
      ref={ref}
      id={fieldId}
      type={isPassword && show ? 'text' : type}
      aria-invalid={!!error}
      aria-describedby={error ? `${fieldId}-error` : undefined}
      aria-required={required}
      className={cn('field-control', isPassword && 'pr-10', inputClassName)}
      {...props}
    />
  );
  return (
    <FormField label={label} htmlFor={fieldId} required={required} error={error} hint={hint} className={className} aside={aside}>
      {isPassword ? (
        <div className="relative">
          {control}
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-400 hover:text-ink-700" aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      ) : control}
    </FormField>
  );
});

export default Input;
