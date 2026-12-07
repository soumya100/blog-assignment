import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ArticleTextSize, { normalizeArticleTextSize, useArticleTextSize } from '../components/ArticleTextSize';

function Harness() {
  const [value, onChange] = useArticleTextSize();
  return <ArticleTextSize value={value} onChange={onChange} />;
}

describe('Article reading text size', () => {
  beforeEach(() => localStorage.removeItem('devlog_article_text_size'));
  test.each([[null,100],['',100],['invalid',100],[Infinity,100],[77,80],[170,150],['116',115]])('normalizes %s to %s', (input, expected) => {
    expect(normalizeArticleTextSize(input)).toBe(expected);
  });
  test('increases, decreases, resets and remembers the preference', () => {
    const { unmount } = render(<Harness />);
    const slider = screen.getByRole('slider', { name: 'Article text size' });
    expect(slider).toHaveValue('100');
    fireEvent.click(screen.getByRole('button', { name: 'Increase article text size' }));
    expect(slider).toHaveValue('105');
    fireEvent.change(slider, { target: { value: '130' } });
    expect(slider).toHaveAttribute('aria-valuetext', '130 percent');
    unmount();
    render(<Harness />);
    expect(screen.getByRole('slider')).toHaveValue('130');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease article text size' }));
    expect(screen.getByRole('slider')).toHaveValue('125');
    fireEvent.click(screen.getByRole('button', { name: 'Reset article text size to 100 percent' }));
    expect(screen.getByRole('slider')).toHaveValue('100');
  });
  test('disables controls at each bound', () => {
    render(<Harness />);
    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '80' } });
    expect(screen.getByRole('button', { name: 'Decrease article text size' })).toBeDisabled();
    fireEvent.change(slider, { target: { value: '150' } });
    expect(screen.getByRole('button', { name: 'Increase article text size' })).toBeDisabled();
  });
});
