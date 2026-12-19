// Displays the AI's Markdown text safely. react-markdown never runs HTML or
// scripts found in the text, so a report cannot inject code into the page.

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// A link whose text is just a number is a citation, e.g. [2] -> source 2.
const isCitation = (children) => /^\d{1,2}$/.test(Array.isArray(children) ? children.join('') : String(children ?? ''));

const components = {
  // The report card already has a title and section headings, so any extra
  // headings inside the text become small sub-headings.
  h1: ({ node, ...props }) => <h4 {...props} />,
  h2: ({ node, ...props }) => <h4 {...props} />,
  h3: ({ node, ...props }) => <h4 {...props} />,
  h4: ({ node, ...props }) => <h4 {...props} />,
  h5: ({ node, ...props }) => <h4 {...props} />,
  h6: ({ node, ...props }) => <h4 {...props} />,
  a: ({ node, children, ...props }) =>
    isCitation(children) ? (
      <a {...props} className="cite" target="_blank" rel="noopener noreferrer nofollow" aria-label={`Source ${children}`}>
        {children}
      </a>
    ) : (
      <a {...props} target="_blank" rel="noopener noreferrer nofollow">
        {children}
      </a>
    ),
  // Reports are full of comparison tables; let wide ones scroll sideways.
  table: ({ node, ...props }) => (
    <div className="prose__table" tabIndex={0} role="group" aria-label="Table. Scroll sideways to see all columns.">
      <table {...props} />
    </div>
  ),
};

export default function Markdown({ children }) {
  if (!children) return null;
  return (
    <div className="prose">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
