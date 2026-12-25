export function WorkspaceSkeleton(){
 return <div className="workspace-skeleton" role="status" aria-label="Loading workspace" aria-busy="true">
  <span className="sr-only">Loading workspace…</span>
  <div className="skeleton-cards">{Array.from({length:4},(_,i)=><div key={i}><i/><i/><i/></div>)}</div>
  <div className="skeleton-panel"><i/><i/><i/><i/></div>
 </div>
}
