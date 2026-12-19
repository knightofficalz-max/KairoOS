import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface Segment {
  type: 'text' | 'code';
  lang?: string;
  content: string;
}

function parseCodeSegments(raw: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: raw.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'code',
      lang: match[1] || 'code',
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', content: raw.slice(lastIndex) });
  }
  return segments;
}

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      style={{
        margin: '8px 0',
        borderRadius: 8,
        border: '1px solid var(--border)',
        background: 'var(--bg)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 10px',
          background: 'var(--elevated)',
          borderBottom: '1px solid var(--border)',
          fontSize: '0.76rem',
          color: 'var(--text-muted)',
        }}
      >
        <span className="mono">{lang}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopy} style={{ padding: '2px 8px' }}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        className="mono"
        style={{
          margin: 0,
          padding: 12,
          overflowX: 'auto',
          fontSize: '0.84rem',
          lineHeight: 1.5,
        }}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownMessage: React.FC<{ content: string }> = ({ content }) => {
  const segments = parseCodeSegments(content);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <CodeBlock key={idx} lang={seg.lang || 'code'} code={seg.content} />
        ) : (
          <div key={idx} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {seg.content}
          </div>
        ),
      )}
    </div>
  );
};
