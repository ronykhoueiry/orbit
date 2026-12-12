import { useState } from 'react';
import { Plus, ListChecks, Trash2, X } from 'lucide-react';
import { all, insert, remove, update, useStore } from '../lib/store';
import { Check, Empty, Header } from '../components/ui';

export function Lists({ listId }: { listId?: string }) {
  useStore();
  const [name, setName] = useState('');
  const [item, setItem] = useState('');
  const list = listId && all('lists').find((l) => l.id === listId);
  if (list) {
    const items = all('list_items').filter((i) => i.list_id === list.id).sort((a, b) => Number(a.done) - Number(b.done));
    const add = async () => { if (!item.trim()) return; await insert('list_items', { list_id: list.id, text: item.trim(), done: false }); setItem(''); };
    return (
      <div className="screen">
        <Header title={list.name} back="#lists" right={<button className="icon-btn" aria-label="Delete list" onClick={async () => { for (const i of items) await remove('list_items', i.id); await remove('lists', list.id); location.hash = '#lists'; }}><Trash2 size={19} /></button>} />
        <div className="composer" style={{ position: 'static', marginBottom: 14 }}>
          <input placeholder="Add an item" value={item} onChange={(e) => setItem(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="round" aria-label="Add" onClick={add}><Plus size={20} /></button>
        </div>
        {items.length ? items.map((i) => (
          <div key={i.id} className={`row-item ${i.done ? 'done' : ''}`}>
            <Check on={i.done} onClick={() => update('list_items', i.id, { done: !i.done })} />
            <div className="main"><div className="t">{i.text}</div></div>
            <button className="icon-btn" aria-label="Remove" onClick={() => remove('list_items', i.id)}><X size={17} /></button>
          </div>
        )) : <div className="card"><Empty>Empty list.</Empty></div>}
      </div>
    );
  }
  const add = async () => { if (!name.trim()) return; const l = await insert('lists', { name: name.trim() }); setName(''); location.hash = '#lists/' + l.id; };
  return (
    <div className="screen">
      <Header title="Lists" back="#more" />
      <div className="composer" style={{ position: 'static', marginBottom: 14 }}>
        <input placeholder="New list" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="round" aria-label="Create list" onClick={add}><Plus size={20} /></button>
      </div>
      {all('lists').map((l) => {
        const items = all('list_items').filter((i) => i.list_id === l.id);
        return <a key={l.id} href={'#lists/' + l.id} className="row-item"><div className="dot green"><ListChecks size={17} /></div><div className="main"><div className="t">{l.name}</div><div className="s">{items.filter((i) => !i.done).length} to go</div></div></a>;
      })}
    </div>
  );
}
