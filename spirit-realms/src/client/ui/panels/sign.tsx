/** 木牌：阅读与题写 */
import { useState } from 'preact/hooks';
import type { App } from '../../app';
import { ItemIcon, Btn } from '../kit';
import { Ico } from '../icons';
export function SignPanel({ app, data, id, close }: { app: App; data?: { text: string; by?: string }; id?: number; close: () => void }) {
  const [text, set] = useState(data?.text ?? ''), [edit, setEdit] = useState(!data?.text), save = () => { app.send({ c: 'interact', id: id!, act: 'text', arg: text.trim() }); app.audio.ui('ok'); close(); };
  return <div class="sh-sign signb on"><h2><ItemIcon id="plank" size={56} />木牌</h2><button class="x" onClick={close} aria-label="关闭"><Ico id="close" /></button>{edit ? <textarea class="scroll" value={text} maxLength={120} placeholder="写点什么，路过的人都会看见" autofocus ref={e => e?.focus()} onInput={e => set((e.target as HTMLTextAreaElement).value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') close(); }} /> : <p class="scroll">{data!.text}</p>}
    <footer><span>{!edit && data?.by ? data.by + ' 题' : edit ? `${text.length}/120` : ''}</span>{edit ? <Btn kind="pri" onClick={save}>立牌</Btn> : <Btn kind="pri" onClick={() => setEdit(true)}>改写</Btn>}</footer></div>;
}
