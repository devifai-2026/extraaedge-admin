import { TextField, InputAdornment } from '@mui/material';
import { canTypePercent, percentError } from '../../lib/percent';

// Percentage input. Calls onChange with the typed text, never a rewritten
// value; out-of-range input shows an error instead of being changed.
export default function PercentField({ value, onChange, helperText, ...rest }) {
  const text = String(value ?? '');
  const error = percentError(text);
  return (
    <TextField
      size="small"
      {...rest}
      value={text}
      onChange={(e) => {
        const next = e.target.value.trim();
        if (canTypePercent(next)) onChange(next);
      }}
      error={Boolean(error)}
      helperText={error || helperText}
      slotProps={{
        htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
        input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
      }}
    />
  );
}
