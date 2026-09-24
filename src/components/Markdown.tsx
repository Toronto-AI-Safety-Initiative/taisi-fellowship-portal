import ReactMarkdown from "react-markdown";

// Rich text from Airtable arrives as Markdown. Raw HTML is not rendered.
export default function Markdown({ children, small }: { children: string; small?: boolean }) {
  return (
    <div className={small ? "prose prose-sm" : "prose"}>
      <ReactMarkdown
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
