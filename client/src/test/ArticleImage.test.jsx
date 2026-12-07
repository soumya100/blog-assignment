import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ArticleImage, { normalizeArticleImageUrl } from '../components/ArticleImage';
import MarkdownContent from '../components/MarkdownContent';
import MarkdownEditor from '../components/MarkdownEditor';

describe('Article image URL rendering', () => {
  test('preserves a linked cover image and recovers when the URL changes', () => {
    const { rerender } = render(<ArticleImage src="https://example.invalid/diagram.png" alt="Diagram" className="article-cover" />);
    const image = screen.getByRole('img', { name: 'Diagram' });
    expect(image).toHaveClass('article-cover');
    expect(image).toHaveAttribute('src', 'https://example.invalid/diagram.png');
    fireEvent.error(image);
    expect(screen.getByRole('status')).toHaveTextContent('Image unavailable');
    rerender(<ArticleImage src="https://example.invalid/new.png" alt="Diagram" className="article-cover" />);
    expect(screen.getByRole('img', { name: 'Diagram' })).toHaveAttribute('src', 'https://example.invalid/new.png');
  });

  test.each(['javascript:alert(1)', 'data:image/png;base64,abc', 'https://user:pass@example.invalid/secret', 'not a URL'])('rejects unsafe or invalid image URLs: %s', (url) => {
    expect(normalizeArticleImageUrl(url)).toBeNull();
  });

  test('renders a Markdown image through the shared image component', () => {
    render(<MarkdownContent content="![Architecture](https://example.invalid/diagram.png?width=1200&height=800)" />);
    expect(screen.getByRole('img', { name: 'Architecture' })).toHaveClass('article-inline-image');
  });

  test('inserts an image URL as Markdown, encoding parentheses without creating an ordinary link', () => {
    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Insert image URL' }));
    fireEvent.change(screen.getByLabelText('Direct image URL'), { target: { value: 'https://example.invalid/diagram(1).png' } });
    fireEvent.click(screen.getByRole('button', { name: 'Insert image', exact: true }));
    expect(onChange).toHaveBeenCalledWith('![Image](https://example.invalid/diagram%281%29.png)');
  });
});
