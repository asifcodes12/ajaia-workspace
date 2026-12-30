const I = {
  undo: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>,
  redo: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>,
  bullet: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg>,
  numbered: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></svg>,
  alignLeft: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h10M4 18h14"/></svg>,
  alignCenter: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M7 12h10M5 18h14"/></svg>,
  alignRight: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M10 12h10M6 18h14"/></svg>,
  quote: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 11H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3M20 11h-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3"/></svg>,
  divider: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 12h18"/></svg>,
  link: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>,
  image: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>,
  table: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>,
  highlight: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>,
};

import { useRef } from 'react';

export default function Toolbar({ editor, disabled, words, chars, onError }) {
  const fileRef = useRef(null);
  if (!editor) return <div className="toolbar" />;
  const btn = (label, title, active, fn) => (
    <button key={title} title={title} aria-label={title} disabled={disabled} className={active ? 'tool active' : 'tool'}
      onMouseDown={(e) => { e.preventDefault(); fn(); }}>{label}</button>
  );
  const c = () => editor.chain().focus();
  const addLink = () => {
    const url = window.prompt('Link URL', editor.getAttributes('link').href || 'https://');
    if (url === null) return;
    if (!url.trim()) return c().unsetLink().run();
    c().setLink({ href: url.trim() }).run();
  };
  const fail = (m) => (onError ? onError(m) : window.alert(m));
  const addImageUrl = () => {
    const url = window.prompt('Image URL (https://…)');
    if (!url) return;
    if (!/^https?:\/\//i.test(url.trim())) return fail('Please enter a valid http(s) image URL.');
    c().setImage({ src: url.trim(), alt: 'Image' }).run();
  };
  const addImageFile = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|gif|webp|svg\+xml)$/i.test(file.type))
      return fail('Only PNG, JPG, GIF, WebP or SVG images are supported.');
    if (file.size > 2 * 1024 * 1024) return fail('Image is too large (max 2 MB).');
    const reader = new FileReader();
    reader.onload = () => c().setImage({ src: reader.result, alt: file.name }).run();
    reader.onerror = () => fail('Could not read that image file.');
    reader.readAsDataURL(file);
  };
  const inTable = editor.isActive('table');
  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {btn(I.undo, 'Undo (Ctrl+Z)', false, () => c().undo().run())}
      {btn(I.redo, 'Redo (Ctrl+Y)', false, () => c().redo().run())}
      <span className="sep" />
      {btn('Normal text', 'Normal text', editor.isActive('paragraph'), () => c().setParagraph().run())}
      {btn('H1', 'Heading 1', editor.isActive('heading', { level: 1 }), () => c().toggleHeading({ level: 1 }).run())}
      {btn('H2', 'Heading 2', editor.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
      {btn('H3', 'Heading 3', editor.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run())}
      <span className="sep" />
      {btn(<span className="b">B</span>, 'Bold (Ctrl+B)', editor.isActive('bold'), () => c().toggleBold().run())}
      {btn(<span className="i">I</span>, 'Italic (Ctrl+I)', editor.isActive('italic'), () => c().toggleItalic().run())}
      {btn(<span className="u">U</span>, 'Underline (Ctrl+U)', editor.isActive('underline'), () => c().toggleUnderline().run())}
      {btn(<span className="s">S</span>, 'Strikethrough', editor.isActive('strike'), () => c().toggleStrike().run())}
      {btn(I.highlight, 'Highlight', editor.isActive('highlight'), () => c().toggleHighlight().run())}
      <span className="sep" />
      {btn(I.alignLeft, 'Align left', editor.isActive({ textAlign: 'left' }), () => c().setTextAlign('left').run())}
      {btn(I.alignCenter, 'Align center', editor.isActive({ textAlign: 'center' }), () => c().setTextAlign('center').run())}
      {btn(I.alignRight, 'Align right', editor.isActive({ textAlign: 'right' }), () => c().setTextAlign('right').run())}
      <span className="sep" />
      {btn(I.bullet, 'Bulleted list', editor.isActive('bulletList'), () => c().toggleBulletList().run())}
      {btn(I.numbered, 'Numbered list', editor.isActive('orderedList'), () => c().toggleOrderedList().run())}
      {btn(I.quote, 'Blockquote', editor.isActive('blockquote'), () => c().toggleBlockquote().run())}
      {btn(I.divider, 'Horizontal divider', false, () => c().setHorizontalRule().run())}
      {btn(I.link, 'Insert link', editor.isActive('link'), addLink)}
      <span className="sep" />
      {btn(I.image, 'Insert image from URL', false, addImageUrl)}
      {btn('Upload image', 'Upload image file (max 2 MB)', false, () => fileRef.current?.click())}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml"
        style={{ display: 'none' }} aria-label="Upload image file"
        onChange={(e) => { addImageFile(e.target.files?.[0]); e.target.value = ''; }} />
      <span className="sep" />
      {btn(I.table, 'Insert table (3 × 3)', inTable, () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
      {inTable && <>
        {btn('+ Row', 'Add row below', false, () => c().addRowAfter().run())}
        {btn('+ Col', 'Add column after', false, () => c().addColumnAfter().run())}
        {btn('− Row', 'Delete row', false, () => c().deleteRow().run())}
        {btn('− Col', 'Delete column', false, () => c().deleteColumn().run())}
        {btn('Delete table', 'Delete table', false, () => c().deleteTable().run())}
      </>}
      <span className="word-count">{words} {words === 1 ? 'word' : 'words'} · {chars} characters</span>
    </div>
  );
}
