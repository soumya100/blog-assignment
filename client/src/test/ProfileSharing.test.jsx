import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ShareMenu, { buildShareLinks } from '../components/ShareMenu';
import { safeProfileWebsite } from '../components/ProfileDetails';
import MyConnections from '../components/MyConnections';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../api/client';

vi.mock('../api/client',()=>({default:{get:vi.fn()}}));
describe('Public link sharing',()=>{
  const origin='https://example.test';
  test('encodes public article and profile links for supported destinations',()=>{
    const links=buildShareLinks('/posts/article-one','React & Node',origin);
    expect(links.url).toBe(origin+'/posts/article-one');
    expect(new URL(links.whatsapp).searchParams.get('text')).toBe('React & Node\n'+links.url);
    expect(new URL(links.facebook).searchParams.get('u')).toBe(links.url);
    expect(new URL(links.linkedin).searchParams.get('url')).toBe(links.url);
    expect(new URL(links.telegram).searchParams.get('url')).toBe(links.url);
    expect(links.sms).toContain('sms:?body=');
    expect(buildShareLinks('/users/Alice_dev','Alice',origin).url).toBe(origin+'/users/Alice_dev');
  });
  test.each(['/profile','/posts/new','/posts/a/edit','/posts/a?token=secret','//evil.test/posts/x'])('rejects nonpublic path %s',path=>expect(buildShareLinks(path,'Test',origin)).toBeNull());
  test('share picker presents destinations, closes on Escape and restores focus',()=>{
    render(<ShareMenu path="/posts/article-one" title="Test article"/>);
    const trigger=screen.getByRole('button',{name:'Share'});
    fireEvent.click(trigger);
    expect(screen.getByRole('link',{name:'WhatsApp'})).toHaveAttribute('href',expect.stringContaining('https://wa.me/'));
    expect(screen.getByRole('link',{name:'Facebook'})).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Instagram (copy link)'})).toBeInTheDocument();
    expect(screen.getByRole('link',{name:'SMS / Messages'})).toBeInTheDocument();
    fireEvent.keyDown(document,{key:'Escape'});
    expect(screen.queryByRole('link',{name:'WhatsApp'})).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
  test('validates external profile website links',()=>{
    expect(safeProfileWebsite('https://example.test')).toBe('https://example.test/');
    expect(safeProfileWebsite('javascript:alert(1)')).toBeNull();
    expect(safeProfileWebsite('https://user:password@example.test')).toBeNull();
  });
});
describe('My connections',()=>{
  test('shows followers and following independently and links to profiles',async()=>{
    apiClient.get.mockImplementation(async url=>({data:{people:[{_id:url.endsWith('followers')?'1':'2',username:url.endsWith('followers')?'alice_dev':'bob_dev'}],pagination:{total:1,totalPages:1,page:1}}}));
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
    render(<QueryClientProvider client={client}><MemoryRouter><MyConnections userId="owner"/></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByRole('link',{name:'alice_dev'})).toHaveAttribute('href','/users/alice_dev');
    fireEvent.click(screen.getByRole('button',{name:'Following (1)'}));
    expect(await screen.findByRole('link',{name:'bob_dev'})).toHaveAttribute('href','/users/bob_dev');
    expect(screen.queryByRole('link',{name:'alice_dev'})).not.toBeInTheDocument();
  });
});
