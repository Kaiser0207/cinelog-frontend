import Liquid from '../shell/Liquid.jsx';

/**
 * Pill switch: a row of equal buttons with the selected one's ground sliding like liquid.
 *
 *   <Seg name="view" value={view} onChange={setView}
 *        options={[{ value: 'cal', label: '月曆' }, { value: 'gal', label: '畫廊' }]} />
 *
 * `name` is the accessible label of the group. size="sm" for the compact one in a page
 * header; `block` stretches it to the full width. Colours: the outline and idle text
 * are currentColor, the pill is --acc and the text on it --accfg.
 */
export default function Seg({ name, value, options, onChange, size, block = false, className = '', ...rest }) {
  const index = options.findIndex((option) => option.value === value);
  return (
    <div className={`cr-seg ${className}`.trim()} role="group" aria-label={name} data-size={size} data-block={block ? '' : undefined} {...rest}>
      <Liquid index={index} count={options.length} />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => { if (option.value !== value) onChange?.(option.value); }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
