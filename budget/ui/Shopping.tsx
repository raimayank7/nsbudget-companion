/* Shopping list (work list B8, 9 Dec 2026): what to buy, with a rough price, ticked off in the shop. The ticked items are added
   as one spend in a tap, so the list and the spending stay together. Kept on this device only (not in backups). */
import { Check, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDevice, setDevice } from '../core/db';
import { plainMoney, readMoney, showMoney } from '../core/money';
import type { Overview } from '../core/read';
import { Amount, Money, say, Text } from './kit';

type Item = { id: string; name: string; price: number; got: boolean };
const KEY = 'shopping-list';

/* saves run one after another and always write the newest list, so two quick ticks on a slow phone can never end with the older list saved */
let saving: Promise<void> = Promise.resolve();
let newest: Item[] = [];
function save(list: Item[]): void {
  newest = list;
  saving = saving.then(() => setDevice(KEY, newest.length ? newest : null)).catch(() => undefined);
}

export function ShoppingPage({ view }: { view: Overview }) {
  const { currency } = view.settings;
  const [items, setItems] = useState<Item[] | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  useEffect(() => { void getDevice<Item[]>(KEY).then((x) => setItems(x ?? [])).catch(() => setItems([])); }, []);
  const keep = (next: Item[]): void => { setItems(next); save(next); };
  if (!items) return null;
  const add = (): void => {
    const n = name.trim();
    if (!n) return;
    const p = price.trim() ? readMoney(price, currency, true) : 0;
    if (p === null) { say('Type the price as a number, such as 120.'); return; }
    keep([...items, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: n.slice(0, 60), price: p, got: false }]);
    setName('');
    setPrice('');
    document.querySelector<HTMLInputElement>('[name=shopname]')?.focus();
  };
  const got = items.filter((x) => x.got);
  const total = items.reduce((n, x) => n + x.price, 0);
  const gotTotal = got.reduce((n, x) => n + x.price, 0);
  const spendLink = `#/new?say=${encodeURIComponent(`spent ${plainMoney(gotTotal, currency)} on groceries`)}`;
  return (
    <div className="shopping-page">
      <h1 tabIndex={-1}>Shopping list</h1>
      <form className="shop-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Text label="Item" name="shopname" value={name} set={setName} placeholder="Such as Milk 2 litres" />
        <Money label="About how much (optional)" name="shopprice" currency={currency} value={price} set={setPrice} />
        <button type="submit" className="main"><Plus size={18} aria-hidden="true" /> Add to list</button>
      </form>
      {!items.length ? <p className="empty">Your list is empty. Add what you need to buy; tick each one in the shop.</p> : <>
        <ul className="plain shop-list">{items.map((x) => (
          <li key={x.id} className={x.got ? 'got' : ''} data-shop-item={x.name}>
            <label><input type="checkbox" checked={x.got} onChange={() => keep(items.map((y) => (y.id === x.id ? { ...y, got: !y.got } : y)))} /><span>{x.name}</span></label>
            {x.price ? <Amount n={x.price} currency={currency} /> : <span className="soft">–</span>}
            <button type="button" className="icon" aria-label={'Remove ' + x.name} onClick={() => keep(items.filter((y) => y.id !== x.id))}><Trash2 size={17} aria-hidden="true" /></button>
          </li>))}</ul>
        <dl className="flow"><div><dt>Whole list</dt><dd><Amount n={total} currency={currency} /></dd></div><div className="in"><dt><Check size={16} aria-hidden="true" /> Bought</dt><dd data-shop-got={gotTotal}><Amount n={gotTotal} currency={currency} /></dd></div></dl>
        <div className="row">
          {gotTotal ? <a className="button main" data-shop-spend href={spendLink} onClick={() => keep(items.filter((x) => !x.got))}><ShoppingCart size={18} aria-hidden="true" /> Add bought items as a spend ({showMoney(gotTotal, currency)})</a> : null}
          {got.length ? <button type="button" onClick={() => keep(items.filter((x) => !x.got))}>Clear bought items</button> : null}
        </div>
        <p className="help">The spend opens filled in: check the amount (prices here are rough), the category and the account, then save. Bought items leave the list. The list is kept on this device only.</p>
      </>}
    </div>
  );
}
