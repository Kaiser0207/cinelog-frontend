import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const PLUGINS = [remarkGfm];
// Links in a review lead off the site.
const COMPONENTS = {
  a: ({ node: _node, children, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer">{children}</a>,
  // The page has its own h1 and h2; headings inside the text start one level below.
  h1: ({ node: _node, children, ...props }) => <h3 {...props}>{children}</h3>,
  h2: ({ node: _node, children, ...props }) => <h3 {...props}>{children}</h3>,
  img: ({ node: _node, alt, ...props }) => <img {...props} alt={alt || ''} loading="lazy" decoding="async" />,
};

/**
 * The review text. `blocks` comes from reviewBlocks(): pieces of Markdown that stand on
 * their own. `shown` limits how many are rendered, so a long text can be laid out a
 * piece at a time; leave it out to render them all. Raw HTML in the text is not rendered.
 */
export default function ReviewText({ blocks, shown, lead = false }) {
  const list = shown == null ? blocks : blocks.slice(0, shown);
  return (
    <div className="rv-text" data-lead={lead ? '' : undefined}>
      {list.map((block, index) => (
        <ReactMarkdown key={index} remarkPlugins={PLUGINS} components={COMPONENTS}>{block}</ReactMarkdown>
      ))}
    </div>
  );
}
