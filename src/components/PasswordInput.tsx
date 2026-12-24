import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  wrapperClassName?: string;
}

/**
 * Reusable password input with an accessible show/hide eye toggle button.
 */
export const PasswordInput: React.FC<PasswordInputProps> = ({
  className = 'live-input',
  wrapperClassName = '',
  ...rest
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`password-input-wrap ${wrapperClassName}`.trim()}>
      <input
        {...rest}
        type={visible ? 'text' : 'password'}
        className={`${className} has-password-toggle`.trim()}
      />
      <button
        type="button"
        className="password-toggle-btn"
        onClick={() => setVisible((prev) => !prev)}
        title={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        aria-pressed={visible}
        tabIndex={-1}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
};
