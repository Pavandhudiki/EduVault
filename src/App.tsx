import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowDownToLine, Check, ChevronDown, UploadCloud, File as GenericFileIcon, FileArchive, FileAudio, FileImage, FileText, FileVideo, FolderOpen, GraduationCap, HardDrive, LayoutDashboard, Link2, Loader2, LockKeyhole, Plus, Search, Share2, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type VaultFile = { id: string; name: string; size: number; mime_type: string; created_at: string; blob: Blob };
type Notice = { kind: 'success' | 'error' | 'info'; text: string };
const DB_NAME = 'eduvault-browser-vault';
const STORE_NAME = 'files';
const MAX_FILE_SIZE = 50 * 1024 * 1024;

function openVault() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: 'id' }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open browser storage.'));
  });
}
async function listFiles(): Promise<VaultFile[]> {
  const db = await openVault();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => { db.close(); resolve((request.result as VaultFile[]).sort((a, b) => b.created_at.localeCompare(a.created_at))); };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
async function saveFile(file: VaultFile) {
  const db = await openVault();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite'); tx.objectStore(STORE_NAME).put(file);
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
async function removeFile(id: string) {
  const db = await openVault();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite'); tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB']; const power = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** power).toFixed(power === 0 ? 0 : 1)} ${units[power]}`;
}
function getFileKind(file: Pick<VaultFile, 'name' | 'mime_type'>) {
  const type = file.mime_type.toLowerCase(), ext = file.name.split('.').pop()?.toLowerCase();
  if (type.startsWith('image/')) return 'image'; if (type.startsWith('video/')) return 'video'; if (type.startsWith('audio/')) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext ?? '')) return 'archive';
  if (['pdf', 'doc', 'docx', 'txt', 'ppt', 'pptx', 'xls', 'xlsx', 'csv'].includes(ext ?? '') || type.includes('pdf') || type.startsWith('text/')) return 'document'; return 'other';
}
const fileIcon: Record<string, LucideIcon> = { image: FileImage, video: FileVideo, audio: FileAudio, archive: FileArchive, document: FileText, other: GenericFileIcon };

export default function App() {
  const [files, setFiles] = useState<VaultFile[]>([]), [loading, setLoading] = useState(true), [uploading, setUploading] = useState(false);
  const [query, setQuery] = useState(''), [filter, setFilter] = useState('all'), [notice, setNotice] = useState<Notice | null>(null), [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const loadFiles = useCallback(async () => {
    try { setFiles(await listFiles()); } catch (error) { setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Browser storage is unavailable.' }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadFiles(); }, [loadFiles]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(null), 6000); return () => window.clearTimeout(timer); }, [notice]);
  const filteredFiles = useMemo(() => files.filter(file => file.name.toLowerCase().includes(query.trim().toLowerCase()) && (filter === 'all' || getFileKind(file) === filter)), [files, query, filter]);
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);

  async function uploadFiles(selected: FileList | File[] | null) {
    if (!selected?.length) return; setUploading(true); let uploaded = 0;
    for (const file of Array.from(selected)) {
      if (file.size > MAX_FILE_SIZE) { setNotice({ kind: 'error', text: `${file.name} is larger than the 50 MB per-file limit.` }); continue; }
      try { await saveFile({ id: crypto.randomUUID(), name: file.name, size: file.size, mime_type: file.type || 'application/octet-stream', created_at: new Date().toISOString(), blob: file }); uploaded++; }
      catch { setNotice({ kind: 'error', text: `Could not save ${file.name}. Your browser may be low on storage.` }); }
    }
    await loadFiles(); setUploading(false);
    if (uploaded) setNotice({ kind: 'success', text: `${uploaded} file${uploaded === 1 ? '' : 's'} saved in this browser.` });
    if (inputRef.current) inputRef.current.value = '';
  }
  function downloadFile(file: VaultFile) {
    const url = URL.createObjectURL(file.blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function shareFile(file: VaultFile) {
    const shareFile = new File([file.blob], file.name, { type: file.mime_type });
    if (navigator.share && navigator.canShare?.({ files: [shareFile] })) {
      try { await navigator.share({ files: [shareFile], title: file.name }); } catch (error) { if (error instanceof Error && error.name !== 'AbortError') setNotice({ kind: 'error', text: 'Could not open your device share menu.' }); }
    } else { downloadFile(file); setNotice({ kind: 'info', text: 'File downloaded. Attach it to a message or upload it to your preferred sharing service.' }); }
  }
  async function deleteFile(file: VaultFile) {
    if (!window.confirm(`Delete “${file.name}” from this browser? This cannot be undone.`)) return;
    try { await removeFile(file.id); await loadFiles(); setNotice({ kind: 'success', text: 'File deleted from this browser.' }); }
    catch { setNotice({ kind: 'error', text: 'Could not delete this file from browser storage.' }); }
  }

  return <div className="vault-shell" onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }} onDrop={e => { e.preventDefault(); setDragging(false); void uploadFiles(e.dataTransfer.files); }}>
    {dragging && <div className="drop-overlay"><div><UploadCloud size={42}/><strong>Drop files to add them to your vault</strong><span>Files stay in this browser until you share them</span></div></div>}
    <aside className="sidebar"><a className="brand" href="#vault"><span className="brand-mark"><GraduationCap size={21}/></span><span>edu<span className="brand-accent">vault</span></span></a><div className="workspace-label">YOUR WORKSPACE</div><button className="nav-item selected"><LayoutDashboard size={18}/><span>My vault</span></button><button className="nav-item" onClick={() => { setFilter('all'); document.getElementById('files')?.scrollIntoView({ behavior: 'smooth' }); }}><FolderOpen size={18}/><span>All files</span><span className="nav-count">{files.length}</span></button><div className="side-divider"/><div className="workspace-label">STORAGE</div><div className="storage-card"><div className="storage-icon"><HardDrive size={17}/></div><div><strong>{formatBytes(totalSize)}</strong><small>used in this browser</small></div><div className="storage-track"><i style={{ width: `${Math.min(totalSize / MAX_FILE_SIZE * 100, 100)}%` }}/></div><small className="storage-hint">Up to 50 MB per file</small></div><div className="sidebar-bottom"><div className="privacy-card"><ShieldCheck size={17}/><div><strong>Stored on this device</strong><p>Files stay in this browser. Use Share to send a file with your device’s share menu.</p></div></div><div className="profile"><span className="avatar"><GraduationCap size={16}/></span><span className="profile-text"><strong>Local vault</strong><small>This browser only</small></span><LockKeyhole size={16}/></div></div></aside>
    <main className="main-content"><header className="topbar"><div className="breadcrumbs">EduVault <span>/</span> <strong>My vault</strong></div><div className="top-actions"><label className="search"><Search size={17}/><input aria-label="Search files" placeholder="Search your files..." value={query} onChange={e => setQuery(e.target.value)}/><kbd>⌕</kbd></label><span className="secure-pill"><HardDrive size={13}/> LOCAL VAULT</span></div></header>
      <div className="page-wrap"><section className="welcome-row"><div><div className="eyebrow"><span className="sun">✳</span> YOUR ACADEMIC FILE SPACE</div><h1>Your learning, all in one place.</h1><p className="welcome-sub">Keep study files together in this browser, ready to download or share from your device.</p></div><button className="primary-button" onClick={() => inputRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="spin" size={17}/> : <Plus size={18}/>} {uploading ? 'Saving…' : 'Add files'}</button><input ref={inputRef} type="file" multiple hidden onChange={e => void uploadFiles(e.target.files)}/></section>
        <section className="stats-grid"><div className="stat-card"><div className="stat-icon purple"><Archive size={19}/></div><div><span>Files in vault</span><strong>{files.length}</strong></div><div className="stat-note">Saved in this browser</div></div><div className="stat-card"><div className="stat-icon orange"><HardDrive size={19}/></div><div><span>Storage used</span><strong>{formatBytes(totalSize)}</strong></div><div className="stat-note">Across your files</div></div><div className="stat-card"><div className="stat-icon green"><Share2 size={19}/></div><div><span>Sharing</span><strong>Device share</strong></div><div className="stat-note">Send files from your device</div></div><div className="stat-card"><div className="stat-icon yellow"><ShieldCheck size={19}/></div><div><span>Storage</span><strong>Browser only</strong></div><div className="stat-note">Not synced to cloud</div></div></section>
        <section className="upload-banner"><div className="upload-symbol"><UploadCloud size={25}/></div><div className="upload-copy"><strong>Keep your study materials together</strong><span>Upload notes, assignments, presentations, and more. Drop them here or choose from your device.</span></div><button className="secondary-button" onClick={() => inputRef.current?.click()} disabled={uploading}><Upload size={15}/> Choose files</button></section>
        <section className="file-section" id="files"><div className="section-heading"><div><h2>All files <span className="heading-count">{files.length}</span></h2><p>Stored in this browser’s local vault.</p></div><label className="filter-select"><select aria-label="Filter files" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All file types</option><option value="document">Documents</option><option value="image">Images</option><option value="video">Videos</option><option value="audio">Audio</option><option value="archive">Archives</option><option value="other">Other</option></select><ChevronDown size={14}/></label></div>
          <div className="file-table"><div className="file-table-head"><span>Name</span><span>File size</span><span>Date added</span><span>Saved in</span><span/></div>
            {loading ? <div className="empty-state"><Loader2 className="spin" size={24}/><strong>Loading your files…</strong></div> : filteredFiles.length ? filteredFiles.map(file => { const Icon = fileIcon[getFileKind(file)]; return <article className="file-row" key={file.id}><div className="file-name"><span className={`file-type-icon ${getFileKind(file)}`}><Icon size={18}/></span><div><strong title={file.name}>{file.name}</strong><small>{file.mime_type || 'Unknown file type'}</small></div></div><span className="file-size">{formatBytes(file.size)}</span><span className="file-date">{new Date(file.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span><span className="access-label"><HardDrive size={12}/> This device</span><div className="file-actions"><button aria-label={`Download ${file.name}`} title="Download" onClick={() => downloadFile(file)}><ArrowDownToLine size={16}/></button><button aria-label={`Share ${file.name}`} title="Share file from this device" onClick={() => void shareFile(file)}><Link2 size={16}/></button><button aria-label={`Delete ${file.name}`} title="Delete" onClick={() => void deleteFile(file)}><Trash2 size={16}/></button></div></article>; }) : <div className="empty-state"><div className="empty-icon"><FolderOpen size={25}/></div><strong>{query || filter !== 'all' ? 'No matching files' : 'Your vault is ready for its first file'}</strong><span>{query || filter !== 'all' ? 'Try another search or file type.' : 'Add a file to keep your academic materials together.'}</span>{!query && filter === 'all' && <button className="primary-button" onClick={() => inputRef.current?.click()}><Plus size={16}/> Add your first file</button>}</div>}
          </div>
        </section>
        {files.length > 0 && <section className="recent-section"><div className="section-heading"><div><h2>Recently added</h2><p>Quick access to your latest files</p></div></div><div className="recent-grid">{files.slice(0, 4).map(file => { const Icon = fileIcon[getFileKind(file)]; return <article className="recent-card" key={file.id}><span className={`file-type-icon ${getFileKind(file)}`}><Icon size={18}/></span><div className="recent-copy"><strong title={file.name}>{file.name}</strong><small>{formatBytes(file.size)} · {new Date(file.created_at).toLocaleDateString()}</small></div><button aria-label={`Download ${file.name}`} onClick={() => downloadFile(file)}><ArrowDownToLine size={16}/></button></article>; })}</div></section>}
        <footer><span>EDUVAULT</span><span>Your study files, in one place <span className="footer-star">✦</span></span><small>STORED IN THIS BROWSER</small></footer>
      </div>
    </main>
    {notice && <div className={`toast ${notice.kind}`} role="status"><span>{notice.kind === 'success' ? <Check size={17}/> : notice.kind === 'error' ? <X size={17}/> : <Share2 size={17}/>}</span>{notice.text}<button aria-label="Dismiss notification" onClick={() => setNotice(null)}><X size={15}/></button></div>}
  </div>;
}

