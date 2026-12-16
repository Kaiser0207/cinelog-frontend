/**
 * Small capsule label or button in the mono face.
 *
 *   <Pill>打開盒子</Pill>                         solid ink
 *   <Pill variant="line">10 月 8 日</Pill>        outline in the current text colour
 *   <Pill as="button" dot onClick={…}>選單</Pill>  with the pink dot
 *
 * Solid colours can be re-pointed with --pill-bg / --pill-fg.
 */
export default function Pill({ as: Tag = 'span', variant = 'solid', dot = false, className = '', children, ...rest }) {
  const buttonProps = Tag === 'button' ? { type: 'button' } : {};
  return (
    <Tag className={`cr-pill ${className}`.trim()} data-variant={variant} {...buttonProps} {...rest}>
      {children}
      {dot ? <b className="cr-pill-dot" aria-hidden="true" /> : null}
    </Tag>
  );
}

/**
 * The wide call-to-action capsule: label on the left, arrow on the right.
 *
 *   <Cta as={Link} to="/diary">打開月曆</Cta>
 *   <Cta as="button" variant="ghost" onClick={…}>接著寫影評</Cta>
 *
 * Ground is --acc, text --accfg.
 */
export function Cta({ as: Tag = 'button', variant = 'solid', arrow = '→', className = '', children, ...rest }) {
  const buttonProps = Tag === 'button' ? { type: 'button' } : {};
  return (
    <Tag className={`cr-cta ${className}`.trim()} data-variant={variant} {...buttonProps} {...rest}>
      <span>{children}</span>
      {arrow ? <span aria-hidden="true">{arrow}</span> : null}
    </Tag>
  );
}
