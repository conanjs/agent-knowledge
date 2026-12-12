// A consent checkbox bound with react-hook-form's useController, in two wirings.
// window.__cfg = { mode: 'onSubmit' | 'onBlur' | 'onChange' | 'onTouched' | 'all', wiring: 'spread' | 'trigger-on-change' | 'trigger-keep-blur' }
import React from 'react';
import { createRoot } from 'react-dom/client';
import { useForm, useController } from 'react-hook-form';

const cfg = window.__cfg;

function Consent({ control, trigger }) {
  const {
    field: { value, ...field },
    fieldState: { error },
  } = useController({ control, name: 'agree', rules: { validate: (v) => v === true || 'Please accept' } });

  const props =
    cfg.wiring === 'spread'
      ? { ...field, checked: value, onChange: (e) => field.onChange(e.target.checked) } // onBlur comes from the spread
      : cfg.wiring === 'trigger-keep-blur'
      ? {
          ...field, // onBlur kept
          checked: value,
          onChange: (e) => {
            field.onChange(e.target.checked);
            trigger('agree');
          },
        }
      : {
          name: field.name,
          ref: field.ref,
          checked: value,
          onChange: (e) => {
            field.onChange(e.target.checked);
            trigger('agree');
          },
        }; // no onBlur

  return (
    <div>
      <input id="agree" type="checkbox" {...props} />
      <label id="agree-label" htmlFor="agree">I agree</label>
      <p id="error">{error?.message ?? ''}</p>
    </div>
  );
}

function App() {
  const { control, trigger, handleSubmit } = useForm({ mode: cfg.mode, defaultValues: { agree: false } });
  return (
    <form onSubmit={handleSubmit(() => {})}>
      <Consent control={control} trigger={trigger} />
      <button id="submit" type="submit">Submit</button>
      <div id="outside" style={{ height: 60 }}>outside</div>
    </form>
  );
}

createRoot(document.getElementById('root')).render(<App />);
