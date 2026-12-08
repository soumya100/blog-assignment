import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MentionInput, { mentionAtCursor, insertMention } from '../components/MentionInput';
import { MentionText, UserAvatar, ProfileLink } from '../components/PublicIdentity';
import apiClient from '../api/client';

vi.mock('../api/client',()=>({default:{get:vi.fn()}}));
const author={_id:'u1',username:'Alice_dev'};
function Composer({initialUsers=[]}) {
  const [value,setValue]=useState('');
  return <MentionInput aria-label="Comment" value={value} onChange={setValue} initialUsers={initialUsers}/>;
}
describe('Discussion mentions and profile navigation',()=>{
  beforeEach(()=>{apiClient.get.mockReset();apiClient.get.mockResolvedValue({data:[author]});});
  test('typing @ shows a contextual user and Enter inserts a mention without submitting',()=>{
    const submit=vi.fn(event=>event.preventDefault());
    render(<form onSubmit={submit}><Composer initialUsers={[author]}/></form>);
    const field=screen.getByRole('textbox',{name:'Comment'});
    fireEvent.change(field,{target:{value:'Hello @'}});
    expect(screen.getByRole('option',{name:'@Alice_dev'})).toBeInTheDocument();
    fireEvent.keyDown(field,{key:'Enter'});
    expect(field).toHaveValue('Hello @Alice_dev ');
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
  test('debounced server suggestions support pointer selection',async()=>{
    render(<Composer/>);
    const field=screen.getByRole('textbox',{name:'Comment'});
    fireEvent.change(field,{target:{value:'@Al'}});
    const option=await screen.findByRole('option',{name:'@Alice_dev'});
    expect(apiClient.get).toHaveBeenCalledWith('/users/suggestions',expect.objectContaining({params:{q:'Al'}}));
    fireEvent.click(option);
    expect(field).toHaveValue('@Alice_dev ');
  });
  test('Escape closes suggestions without changing the comment',()=>{
    render(<Composer initialUsers={[author]}/>);
    const field=screen.getByRole('textbox',{name:'Comment'});
    fireEvent.change(field,{target:{value:'@'}});
    fireEvent.keyDown(field,{key:'Escape'});
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field).toHaveValue('@');
  });
  test('failed lookups retain manual typing',async()=>{
    apiClient.get.mockRejectedValueOnce(new Error('Offline'));
    render(<Composer/>);
    const field=screen.getByRole('textbox',{name:'Comment'});
    fireEvent.change(field,{target:{value:'@Al'}});
    expect(await screen.findByText(/Suggestions unavailable/)).toBeInTheDocument();
    expect(field).toHaveValue('@Al');
  });
  test('mention replacement preserves surrounding content and does not parse emails',()=>{
    const value='Hello @Al_old, welcome';
    const token=mentionAtCursor(value,9);
    expect(insertMention(value,token,'Alice_dev').text).toBe('Hello @Alice_dev , welcome');
    expect(mentionAtCursor('person@example',14)).toBeNull();
    expect(insertMention('x'.repeat(998)+' @',{start:999,end:1000},'Alice_dev')).toBeNull();
  });
  test('names, avatars and mentions link to public profiles and email text stays plain',()=>{
    render(<MemoryRouter><UserAvatar user={author}/><ProfileLink user={author}>Alice</ProfileLink><MentionText text="Hi @Alice_dev, email test@example_com"/></MemoryRouter>);
    for(const name of ['View profile of Alice_dev','Alice','@Alice_dev'])expect(screen.getByRole('link',{name})).toHaveAttribute('href','/users/Alice_dev');
    expect(screen.queryByRole('link',{name:'@example_com'})).not.toBeInTheDocument();
  });
});
