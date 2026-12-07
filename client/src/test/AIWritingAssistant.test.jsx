import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AIWritingAssistant from '../components/AIWritingAssistant';
import apiClient from '../api/client';

vi.mock('../api/client', () => ({ default: { post: vi.fn() } }));

describe('Shared AI writing assistant', () => {
  beforeEach(() => {
    apiClient.post.mockReset();
    apiClient.post.mockResolvedValue({ data: { output: '## Generated section' } });
  });

  test('generates from a brief when the new article is empty', async () => {
    const onChange = vi.fn();
    render(<AIWritingAssistant content="" onChange={onChange} />);
    const generate = screen.getByRole('button', { name: 'Generate suggestion' });
    expect(generate).toBeDisabled();
    fireEvent.change(screen.getByLabelText('What would you like to write about?'), { target: { value: 'Explain React rendering performance.' } });
    fireEvent.click(generate);
    await screen.findByDisplayValue('## Generated section');
    expect(apiClient.post).toHaveBeenCalledWith('/ai/assist', { action: 'generate', prompt: 'Explain React rendering performance.' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to article' }));
    expect(onChange).toHaveBeenCalledWith('## Generated section');
  });

  test('adds a suggestion without overwriting existing Markdown', async () => {
    const onChange = vi.fn();
    render(<AIWritingAssistant content="Existing article text." onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate suggestion' }));
    await screen.findByDisplayValue('## Generated section');
    fireEvent.click(screen.getByRole('button', { name: 'Add to article' }));
    expect(onChange).toHaveBeenCalledWith('Existing article text.\n\n## Generated section');
  });

  test('prevents replacement when the article changed after generation', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<AIWritingAssistant content="Original article text." onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate suggestion' }));
    await screen.findByDisplayValue('## Generated section');
    rerender(<AIWritingAssistant content="Collaborator updated the article." onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Replace article content' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to article' }));
    expect(onChange).toHaveBeenCalledWith('Collaborator updated the article.\n\n## Generated section');
  });

  test('reports failures and permits another attempt', async () => {
    apiClient.post.mockRejectedValueOnce(new Error('Provider unavailable'));
    const onChange = vi.fn();
    render(<AIWritingAssistant content="Existing article text." onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate suggestion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Provider unavailable');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Generate suggestion' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Generate suggestion' }));
    await screen.findByDisplayValue('## Generated section');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  test('title suggestions cannot accidentally be appended as article content', async () => {
    render(<AIWritingAssistant content="Existing article text." onChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Writing action'), { target: { value: 'titles' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate suggestion' }));
    await screen.findByDisplayValue('## Generated section');
    expect(screen.queryByRole('button', { name: 'Add to article' })).not.toBeInTheDocument();
  });
});
