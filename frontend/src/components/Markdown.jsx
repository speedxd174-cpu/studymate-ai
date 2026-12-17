// Displays the AI's Markdown text safely. react-markdown never runs HTML or
// scripts found in the text, so an answer cannot inject code into the page.

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const components = {
  // The answer card already has a title and section headings, so any extra
  // headings inside the text become small sub-headings.
  h1: ({ node, ...props }) => <h4 {...props} />,
  h2: ({ node, ...props }) => <h4 {...props} />,
  h3: ({ node, ...props }) => <h4 {...props} />,
  h4: ({ node, ...props }) => <h4 {...props} />,
  h5: ({ node, ...props }) => <h4 {...props} />,
  h6: ({ node, ...props }) => <h4 {...props} />,
  a: ({ node, children, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
  table: ({ node, ...props }) => (
    <div className="prose__table">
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
